import { isOwnTeam, isPrOwner, type IsoTime, type Pr, type PrKey, type Viewer } from '@postpile/core';
import type { GitHubReader } from '@postpile/github';
import type { Store } from '@postpile/store';

const META_PREFIX = 'branch_rules:';

/** Branch rules change rarely; one read per repo and branch a day is plenty. */
export const BRANCH_RULES_REFRESH_MS = 24 * 60 * 60 * 1000;

/**
 * One branch's rules as last read. requiresCodeOwnerReview null: not known
 * (the token cannot see the repo), which never counts as required.
 */
interface StoredBranchRules {
  fetchedAt: IsoTime;
  etag: string | null;
  requiresCodeOwnerReview: boolean | null;
}

/** One base branch to read. */
interface BranchTarget {
  repo: string;
  branch: string;
}

function metaKey(repo: string, branch: string): string {
  return `${META_PREFIX}${repo.toLowerCase()}:${branch}`;
}

function loadStored(store: Store, repo: string, branch: string): StoredBranchRules | null {
  const raw = store.meta.get(metaKey(repo, branch));
  return raw ? (JSON.parse(raw) as StoredBranchRules) : null;
}

/** Whether the branch requires code owner review, as stored, no GitHub call. Null when not known. */
export function loadRequiresCodeOwnerReview(store: Store, repo: string, branch: string): boolean | null {
  return loadStored(store, repo, branch)?.requiresCodeOwnerReview ?? null;
}

/**
 * The PRs with `baseRequiresCodeOwnerReview` filled in from the stored
 * branch rules, for the PRs with a pending CODEOWNERS request. The others,
 * and PRs whose branch is not known, come back as they were. PRs are never
 * mutated (the store hands out shared parsed PRs): a marked PR is a copy.
 */
export function withBranchRules(store: Store, prs: Map<PrKey, Pr>): Map<PrKey, Pr> {
  const result = new Map<PrKey, Pr>();
  for (const [key, pr] of prs) {
    if (pr.state !== 'OPEN' || (pr.codeOwnerReviewers ?? []).length === 0) {
      result.set(key, pr);
      continue;
    }
    const required = loadRequiresCodeOwnerReview(store, pr.ref.repo, pr.baseRef);
    result.set(key, required === null ? pr : { ...pr, baseRequiresCodeOwnerReview: required });
  }
  return result;
}

/**
 * Each base branch's rules (DESIGN.md "Picked, pulled in or routed"), kept
 * in meta per repo and branch. Read only for the base branches of open PRs
 * where CODEOWNERS asked one of the viewer's teams, or asked anyone on the
 * viewer's own PR, at most once a day each, with the previous ETag.
 */
export class BranchRulesKeeper {
  constructor(
    private readonly store: Store,
    private readonly reader: GitHubReader,
    private readonly now: () => Date,
  ) {}

  private isDue(target: BranchTarget): boolean {
    const stored = loadStored(this.store, target.repo, target.branch);
    return !stored || this.now().getTime() - new Date(stored.fetchedAt).getTime() >= BRANCH_RULES_REFRESH_MS;
  }

  /**
   * The base branches, each once, of open PRs with a CODEOWNERS request
   * that matters to the viewer: one naming one of their teams (the chip
   * and rank), or any on their own PR (the footer names the code owner,
   * usually another team).
   */
  private targets(viewer: Viewer): BranchTarget[] {
    const byKey = new Map<string, BranchTarget>();
    for (const row of this.store.prs.listOpenCodeOwnerRequests()) {
      const forViewerTeam = row.codeOwnerReviewers.some((name) => isOwnTeam(name, viewer.teams));
      if (!forViewerTeam && !isPrOwner(row, viewer.login)) {
        continue;
      }
      byKey.set(metaKey(row.repo, row.baseRef), { repo: row.repo.toLowerCase(), branch: row.baseRef });
    }
    return [...byKey.values()];
  }

  /**
   * Reads the due branches' rules and stores what came back; a repo the
   * token cannot see is stored as not known, so it waits a day like the
   * rest. Throws on a failed request: the branches read before it are kept
   * and the next sync tries the rest. Answers how many branches it read.
   */
  async refresh(viewer: Viewer): Promise<number> {
    const due = this.targets(viewer).filter((target) => this.isDue(target));
    for (const target of due) {
      const previous = loadStored(this.store, target.repo, target.branch);
      const answer = await this.reader.branchRules(target.repo, target.branch, previous?.etag ?? null);
      const fetchedAt = this.now().toISOString();
      const stored: StoredBranchRules = answer.notModified
        ? { fetchedAt, etag: previous?.etag ?? null, requiresCodeOwnerReview: previous?.requiresCodeOwnerReview ?? null }
        : { fetchedAt, etag: answer.etag, requiresCodeOwnerReview: answer.requiresCodeOwnerReview };
      this.store.meta.set(metaKey(target.repo, target.branch), JSON.stringify(stored));
    }
    return due.length;
  }
}
