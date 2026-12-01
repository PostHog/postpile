import {
  prKey,
  type ActivityPr,
  type IsoTime,
  type NotificationThread,
  type FullPr,
  type PrKey,
  type PrRef,
  type ReviewedPr,
  type ScoutCandidate,
  type Viewer,
  type ViewerTeamSize,
} from '@postpile/core';
import { GitHubHttp, graphqlFailure, type FetchFn, type GraphQLResult } from './http.ts';
import { isoTime, toBranchPr, toPr } from './normalize.ts';
import { fillCappedLists } from './cap-fill.ts';
import { readBranchRules } from './branch-rules.ts';
import { readPrDiff, type PrDiffRead } from './pr-diff.ts';
import { buildCodeOwnersQuery, CODE_OWNERS_BATCH_SIZE, codeOwnersFiles, type CodeOwnersFile, type RawCodeOwnersResponse } from './code-owners.ts';
import { buildFoundQuery, foundRefs, type FoundRef, type RawFoundResponse } from './found.ts';
import { getThread, listNotifications, listThreadsSince } from './notifications.ts';
import { activityPrs, buildActivityQuery, probeNotifications, readRepoFile, type RawActivityResponse } from './setup-reads.ts';
import { listScoutPrs, scoutFiles, scoutPrNodeId, scoutPrsByNumber, scoutFolders, type ScoutFilesRead, type ScoutFolderRead, type ScoutListPage } from './scouts.ts';
import { listTeamMembers } from './teams.ts';
import {
  REVIEWED_PRS_QUERY,
  reviewedPrs,
  reviewedSearch,
  teamSizes,
  VIEWER_TEAM_SIZES_QUERY,
  type RawReviewedPage,
  type RawTeamSizes,
} from './team-role-reads.ts';
import { batchAlias, branchAlias, buildBranchQuery, buildBranchShapeQuery, buildPrBatchQuery, buildUpdatedAtQuery, VIEWER_LOGIN_QUERY, VIEWER_TEAMS_QUERY } from './queries.ts';
import type { RawBatchResponse, RawBranchResponse, RawBranchShapeResponse, RawUpdatedAtResponse, RawViewerTeams } from './raw.ts';
import {
  BRANCH_BATCH_SIZE,
  PR_BATCH_SIZE,
  UPDATED_AT_BATCH_SIZE,
  type BranchLookup,
  type BranchPr,
  type BranchRulesResult,
  type CapFill,
  type GitHubReader,
  type NotificationConditions,
  type NotificationsResult,
  type PartialPrs,
  type TeamMembersResult,
  type ThreadsSinceResult,
} from './reader.ts';
import type { TokenSource } from './token.ts';

// GitHub's secondary rate limiter cares about burst concurrency more than
// total volume. 6 parallel batches worked well in ghatchup.
const MAX_PARALLEL_BATCHES = 6;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/** Runs fn over every batch, at most MAX_PARALLEL_BATCHES at a time. Results keep the batch order. */
async function inParallel<T, R>(batches: T[], fn: (batch: T) => Promise<R>): Promise<R[]> {
  const results = Array.from<R>({ length: batches.length });
  let next = 0;
  // A tiny worker pool: each worker takes the next batch until none are left.
  const worker = async (): Promise<void> => {
    while (next < batches.length) {
      const index = next++;
      results[index] = await fn(batches[index]!);
    }
  };
  const workers = Math.min(MAX_PARALLEL_BATCHES, batches.length);
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

/** Real reader over REST (notifications) and GraphQL (viewer, PRs). */
export class GitHubClient implements GitHubReader {
  private readonly http: GitHubHttp;

  constructor(tokens: TokenSource, fetchFn?: FetchFn) {
    this.http = new GitHubHttp(tokens, fetchFn);
  }

  async viewer(): Promise<Viewer> {
    const who = await this.http.graphql<{ viewer: { login: string; databaseId: number | null } }>(VIEWER_LOGIN_QUERY);
    if (!who.data) {
      throw graphqlFailure('viewer query', who.errors);
    }
    const login = who.data.viewer.login;
    const databaseId = who.data.viewer.databaseId;
    return { login, teams: await this.viewerTeams(login), ...(typeof databaseId === 'number' ? { databaseId } : {}) };
  }

  /**
   * Orgs behind SAML SSO answer with an error for their slice but the rest
   * still resolves, so partial data is used as is. A token without read:org
   * gets no teams at all rather than a failed sync.
   */
  private async viewerTeams(login: string): Promise<string[]> {
    const result = await this.http.graphql<RawViewerTeams>(VIEWER_TEAMS_QUERY, { login });
    const teams: string[] = [];
    for (const org of result.data?.viewer.organizations.nodes ?? []) {
      if (!org) {
        continue;
      }
      for (const team of org.teams.nodes) {
        teams.push(`${org.login}/${team.slug}`);
      }
    }
    return teams;
  }

  teamMembers(team: string, etag: string | null): Promise<TeamMembersResult> {
    return listTeamMembers(this.http, team, etag);
  }

  listNotifications(conditions: NotificationConditions): Promise<NotificationsResult> {
    return listNotifications(this.http, conditions);
  }

  listThreadsSince(since: IsoTime, etag: string | null): Promise<ThreadsSinceResult> {
    return listThreadsSince(this.http, since, etag);
  }

  getThread(threadId: string): Promise<NotificationThread | null> {
    return getThread(this.http, threadId);
  }

  /** A repo the token cannot see nulls its alias next to an error; the rest still counts. */
  private async updatedAtBatch(batch: PrRef[]): Promise<[PrKey, IsoTime][]> {
    const response = await this.http.graphql<RawUpdatedAtResponse>(buildUpdatedAtQuery(batch));
    if (!response.data) {
      throw graphqlFailure('updatedAt query', response.errors);
    }
    const found: [PrKey, IsoTime][] = [];
    batch.forEach((ref, index) => {
      const updatedAt = response.data?.[batchAlias(index)]?.pullRequest?.updatedAt;
      if (updatedAt) {
        found.push([prKey(ref), isoTime(updatedAt)]);
      }
    });
    return found;
  }

  async prUpdatedAts(refs: PrRef[]): Promise<Map<PrKey, IsoTime>> {
    const batches = await inParallel(chunk(refs, UPDATED_AT_BATCH_SIZE), (batch) => this.updatedAtBatch(batch));
    return new Map(batches.flat());
  }

  async fetchPrs(refs: PrRef[]): Promise<Map<PrKey, FullPr>> {
    const batches = await inParallel(chunk(refs, PR_BATCH_SIZE), (batch) => this.fetchBatch(batch));
    return new Map(batches.flat().map((pr) => [pr.key, pr]));
  }

  async fetchPrsPartial(refs: PrRef[], onBatch: (prs: number) => void = () => {}): Promise<PartialPrs> {
    const errors: string[] = [];
    const fetchOrNote = async (batch: PrRef[]): Promise<FullPr[]> => {
      const prs = await this.fetchBatch(batch).catch((error: unknown) => {
        const first = batch[0] ? `${batch[0].repo}#${batch[0].number}` : '?';
        errors.push(`${batch.length} PRs from ${first}: ${error instanceof Error ? error.message : String(error)}`);
        return [];
      });
      onBatch(prs.length);
      return prs;
    };
    const batches = await inParallel(chunk(refs, PR_BATCH_SIZE), fetchOrNote);
    return { prs: new Map(batches.flat().map((pr) => [pr.key, pr])), errors };
  }

  fillCappedLists(pr: FullPr, since: IsoTime | null, maxPages: number): Promise<CapFill> {
    return fillCappedLists(this.http, pr, since, maxPages);
  }

  /**
   * One aliased branch query. A repo the token cannot see answers nothing
   * for its lookups; forks are left out (their branch names say nothing
   * about this repo's stacks).
   */
  private async findBranchBatch(batch: BranchLookup[]): Promise<BranchPr[][]> {
    const response = await this.http.graphql<RawBranchResponse>(buildBranchQuery(batch));
    if (!response.data) {
      throw graphqlFailure('branch query', response.errors);
    }
    return batch.map((lookup, index) => {
      const repo = response.data?.[branchAlias(index)];
      if (!repo || (lookup.side === 'head' && repo.defaultBranchRef?.name === lookup.branch)) {
        return [];
      }
      return repo.pullRequests.nodes
        .filter((node) => node !== null && !node.isCrossRepository)
        .map((node) => toBranchPr(lookup.repo, node!));
    });
  }

  /** One aliased query; an alias the token cannot answer is null next to an error, the rest still counts. */
  async findPrs(teams: string[], mergedSince: string): Promise<FoundRef[]> {
    const query = buildFoundQuery(teams, mergedSince);
    const response = await this.http.graphql<RawFoundResponse>(query.query);
    if (!response.data) {
      throw graphqlFailure('found PRs query', response.errors);
    }
    return foundRefs(query, response.data);
  }

  async findPrsByBranch(lookups: BranchLookup[]): Promise<BranchPr[][]> {
    const batches = await inParallel(chunk(lookups, BRANCH_BATCH_SIZE), (batch) => this.findBranchBatch(batch));
    return batches.flat();
  }

  /** One aliased query; a PR the token cannot see answers null. Fork PRs count, flagged. */
  private async branchShapeBatch(batch: PrRef[]): Promise<(BranchPr | null)[]> {
    const response = await this.http.graphql<RawBranchShapeResponse>(buildBranchShapeQuery(batch));
    if (!response.data) {
      throw graphqlFailure('branch shape query', response.errors);
    }
    return batch.map((ref, index) => {
      const raw = response.data?.[batchAlias(index)]?.pullRequest;
      return raw ? { ...toBranchPr(ref.repo, raw), isCrossRepository: raw.isCrossRepository } : null;
    });
  }

  async findPrsByNumber(refs: PrRef[]): Promise<(BranchPr | null)[]> {
    const batches = await inParallel(chunk(refs, BRANCH_BATCH_SIZE), (batch) => this.branchShapeBatch(batch));
    return batches.flat();
  }

  /**
   * One aliased query. A repo the token cannot see nulls its own alias and
   * comes back as an error next to the data; the other PRs still count.
   * No data at all (auth, bad query) fails the whole call.
   */
  private async fetchBatch(batch: PrRef[]): Promise<FullPr[]> {
    const response = await this.http.graphql<RawBatchResponse>(buildPrBatchQuery(batch));
    if (!response.data) {
      throw graphqlFailure('PR batch query', response.errors);
    }
    const prs: FullPr[] = [];
    batch.forEach((ref, index) => {
      const raw = response.data?.[batchAlias(index)]?.pullRequest;
      if (raw) {
        prs.push(toPr(ref, raw));
      }
    });
    return prs;
  }

  /** An alias the token cannot answer is null next to an error; the others still count. */
  async recentActivity(since: string): Promise<ActivityPr[]> {
    const response = await this.http.graphql<RawActivityResponse>(buildActivityQuery(since));
    if (!response.data) {
      throw graphqlFailure('activity query', response.errors);
    }
    return activityPrs(response.data);
  }

  readPrDiff(ref: PrRef): Promise<PrDiffRead> {
    return readPrDiff(this.http, ref);
  }

  readRepoFile(repo: string, path: string): Promise<string | null> {
    return readRepoFile(this.http, repo, path);
  }

  probeNotifications(): Promise<string | null> {
    return probeNotifications(this.http);
  }

  listScoutPrs(repo: string, after: string | null): Promise<ScoutListPage> {
    return listScoutPrs(this.http, repo, after);
  }

  scoutPrsByNumber(refs: PrRef[]): Promise<Map<PrKey, ScoutCandidate>> {
    return scoutPrsByNumber(this.http, refs);
  }

  scoutPrNodeId(ref: PrRef): Promise<string | null> {
    return scoutPrNodeId(this.http, ref);
  }

  scoutFiles(refs: PrRef[]): Promise<Map<PrKey, ScoutFilesRead>> {
    return scoutFiles(this.http, refs);
  }

  scoutFolders(repo: string, reads: ScoutFolderRead[]): Promise<Map<string, string[]>> {
    return scoutFolders(this.http, repo, reads);
  }

  /** A repo the token cannot see nulls its alias next to an error; the others still count. */
  async codeOwnersFiles(repos: string[]): Promise<Map<string, CodeOwnersFile | null>> {
    const result = new Map<string, CodeOwnersFile | null>();
    for (const batch of chunk(repos, CODE_OWNERS_BATCH_SIZE)) {
      const response = await this.http.graphql<RawCodeOwnersResponse>(buildCodeOwnersQuery(batch));
      if (!response.data) {
        throw graphqlFailure('CODEOWNERS query', response.errors);
      }
      for (const [repo, file] of codeOwnersFiles(batch, response.data)) {
        result.set(repo, file);
      }
    }
    return result;
  }

  branchRules(repo: string, branch: string, etag: string | null): Promise<BranchRulesResult> {
    return readBranchRules(this.http, repo, branch, etag);
  }

  /** Partial data (an org behind SAML) is used as is, like the viewer's teams. */
  async teamSizes(login: string): Promise<ViewerTeamSize[]> {
    const response = await this.http.graphql<RawTeamSizes>(VIEWER_TEAM_SIZES_QUERY, { login });
    if (!response.data && response.errors.length > 0) {
      throw graphqlFailure('team sizes query', response.errors);
    }
    return teamSizes(response.data);
  }

  async reviewedPrRequests(login: string, orgs: string[], since: string, cap: number): Promise<ReviewedPr[]> {
    const search = reviewedSearch(login, orgs, since);
    const prs: ReviewedPr[] = [];
    let after: string | null = null;
    while (prs.length < cap) {
      const response: GraphQLResult<RawReviewedPage> = await this.http.graphql<RawReviewedPage>(REVIEWED_PRS_QUERY, { search, after });
      if (!response.data) {
        throw graphqlFailure('reviewed PRs query', response.errors);
      }
      prs.push(...reviewedPrs(response.data));
      const { hasNextPage, endCursor } = response.data.search.pageInfo;
      if (!hasNextPage || endCursor === null) {
        break;
      }
      after = endCursor;
    }
    return prs.slice(0, cap);
  }
}
