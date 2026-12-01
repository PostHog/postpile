// Review requests as they concern the viewer: who a request asks (by its
// target, never by who clicked it), and what the pending request means now:
// personal, for their home team on a teammate's PR (counts like personal),
// routed (a home team on someone else's PR, or any routing team), or already
// taken. Rules only. Loudness, pings, whose turn, for whom, tiers and the
// done rule all read the same answers. A bot-made request counts like a
// human one everywhere.
import { isBot } from './bots.ts';
import { isCarrierReview } from './carrier-reviews.ts';
import { isOwnTeam, isViewerSubject, sameLogin } from './mentions.ts';
import { isPrOwner, prOwners } from './pr-owners.ts';
import { isHomeTeam, isRoutingTeam } from './team-roles.ts';
import type { EventKind, IsoTime, Pr, PrEvent, Review, TimelineItem, UserPrState, Viewer } from './types.ts';

/**
 * Who a review request event (or its removal) names: the login or
 * "org/team-slug" of the timeline item it was derived from. Null for other
 * events, and for one whose item is not in the snapshot. Stored events only
 * exist for items of the latest snapshot (a store drops the rest), so the
 * lookup finds every derived request.
 */
export function reviewRequestTarget(event: Pick<PrEvent, 'kind' | 'sourceId'>, pr: Pr): string | null {
  if (event.kind !== 'review_requested' && event.kind !== 'review_request_removed') {
    return null;
  }
  return pr.timeline.find((item) => item.id === event.sourceId)?.subject ?? null;
}

/**
 * A review request for one of the viewer's teams on a PR the viewer owns:
 * an assigner bot or CODEOWNERS asking the author's own team. Nothing for
 * the viewer to review: quiet by loudness (2026-11-04), and bot noise for
 * the quiet reads when a bot made it (2026-11-30). `target` is what the
 * request names (`reviewRequestTarget`).
 */
export function isTeamRequestOnOwnPr(kind: EventKind, target: string | null, pr: Pr, viewer: Viewer): boolean {
  if (kind !== 'review_requested' || !isViewerSubject(target, viewer) || !isPrOwner(pr, viewer.login)) {
    return false;
  }
  return !sameLogin(target ?? '', viewer.login);
}

/** The review requests in the timeline that name the viewer or one of their teams, oldest first. */
export function requestsOfViewer(pr: Pr, viewer: Viewer): TimelineItem[] {
  return pr.timeline
    .filter((item) => item.kind === 'review_requested' && isViewerSubject(item.subject, viewer))
    .sort((a, b) => (a.at < b.at ? -1 : 1));
}

/**
 * A review was asked of the viewer or one of their teams at some point:
 * pending now, or requested in the timeline (answered or removed since
 * included).
 */
export function viewerAskedToReview(pr: Pr, viewer: Viewer): boolean {
  const pending = [...pr.reviewerUsers, ...pr.reviewerTeams].some((subject) => isViewerSubject(subject, viewer));
  return pending || requestsOfViewer(pr, viewer).length > 0;
}

/**
 * you: the viewer is a requested reviewer.
 * team_for_you: one of the viewer's home teams is requested on a PR a
 * teammate wrote, and no other teammate approved or requested changes yet.
 * Counts like a personal request (2026-09-28).
 * team: routed. A home team is requested on a PR by someone outside the
 * team and no teammate reviewed yet, or a routing team is requested (on
 * anyone's PR) and nobody but the author reviewed the head (2026-09-30).
 * team_taken: someone already picked the team request up.
 * null: no pending request for the viewer or their teams.
 */
export type ReviewRequest = 'you' | 'team_for_you' | 'team' | 'team_taken' | null;

/** An approve, request-changes or dismissed review: a verdict. A plain comment review is none. */
export function isVerdict(review: Review): boolean {
  return review.state === 'APPROVED' || review.state === 'CHANGES_REQUESTED' || review.state === 'DISMISSED';
}

/** The newest verdict review by `login`, or null. */
export function newestVerdictBy(reviews: Review[], login: string): Review | null {
  let newest: Review | null = null;
  for (const review of reviews) {
    if (isVerdict(review) && sameLogin(review.author, login) && (newest === null || review.submittedAt > newest.submittedAt)) {
      newest = review;
    }
  }
  return newest;
}

/**
 * The viewer's newest verdict on someone else's PR asks for changes: their
 * own open loop, drafts included. The viewer cannot review their own PR.
 * The tier "Changes you requested" and whose move "Re-review" read it.
 */
export function viewerRequestedChanges(pr: Pr, viewer: Viewer): boolean {
  if (isPrOwner(pr, viewer.login)) {
    return false;
  }
  return newestVerdictBy(pr.reviews, viewer.login)?.state === 'CHANGES_REQUESTED';
}

/**
 * Where the viewer's review stands, apart from an approval (`viewerApproval`)
 * and a team request (`PaneOffers.removeTeams`): the detail pane's review
 * row label reads it. In order: their newest verdict asks for changes, a
 * review is requested from them, it is their own PR; else null.
 */
export type ViewerReviewStand = 'changes_requested' | 'requested' | 'own_pr' | null;

export function viewerReviewStand(pr: Pr, viewer: Viewer | null): ViewerReviewStand {
  if (!viewer) {
    return null;
  }
  if (viewerRequestedChanges(pr, viewer)) {
    return 'changes_requested';
  }
  if (pr.reviewerUsers.some((user) => sameLogin(user, viewer.login))) {
    return 'requested';
  }
  return isPrOwner(pr, viewer.login) ? 'own_pr' : null;
}

/** When the viewer approved and on which commit (null when unknown). */
export interface ViewerApproval {
  at: IsoTime;
  commitOid: string | null;
}

/**
 * The viewer's standing approval, on any commit: from the app (the stored
 * approval) or on github.com (their newest verdict review is an approval).
 * Approvals do not follow the head: a push after approval does not undo it
 * (decided 2026-09-28). Null when they have not approved.
 *
 * The stored approval only bridges the gap until GitHub shows the viewer's
 * review on the approved commit. From then on GitHub's newest verdict
 * decides, so a later change request or a dismissal (which keeps the
 * original submittedAt) wins over the local timestamp.
 */
export function viewerApproval(pr: Pr, userState: UserPrState | null, viewerLogin?: string): ViewerApproval | null {
  const newest = viewerLogin === undefined ? null : newestVerdictBy(pr.reviews, viewerLogin);
  const approvedInApp = userState?.approvedAt ?? null;
  const approvedCommit = userState?.approvedCommitOid ?? null;
  const onGitHub =
    viewerLogin !== undefined &&
    approvedCommit !== null &&
    pr.reviews.some((review) => isVerdict(review) && sameLogin(review.author, viewerLogin) && review.commitOid === approvedCommit);
  if (approvedInApp !== null && !onGitHub && (!newest || approvedInApp >= newest.submittedAt)) {
    return { at: approvedInApp, commitOid: approvedCommit };
  }
  return newest?.state === 'APPROVED' ? { at: newest.submittedAt, commitOid: newest.commitOid } : null;
}

/** The viewer approved the PR, on any commit (see `viewerApproval`). */
export function isApprovedByViewer(pr: Pr, userState: UserPrState | null, viewerLogin?: string): boolean {
  return viewerApproval(pr, userState, viewerLogin) !== null;
}

/** The login is on one of the viewer's home teams (never true before the member list is fetched). */
export function isTeammate(login: string, viewer: Viewer): boolean {
  return (viewer.teamMembers ?? []).some((member) => sameLogin(member, login));
}

/** A teammate owns the PR (`prOwners`): wrote it, or a bot opened it and assigned them. */
export function ownedByTeammate(pr: Pr, viewer: Viewer): boolean {
  return prOwners(pr).some((owner) => isTeammate(owner, viewer));
}

/**
 * Humans other than the owners and the viewer who submitted a review and
 * are on one of the viewer's home teams. Until the member list has been
 * fetched (`teamMembers` missing) any other reviewer counts. The empty
 * review carrying a thread reply (`isCarrierReview`) is no review.
 */
function teammateReviews(pr: Pr, viewer: Viewer, since: IsoTime | null = null): Review[] {
  const members = viewer.teamMembers;
  return pr.reviews.filter((review) => {
    if (since !== null && review.submittedAt <= since) {
      return false;
    }
    if (review.state === 'PENDING' || sameLogin(review.author, viewer.login) || isPrOwner(pr, review.author) || isBot(review.author)) {
      return false;
    }
    if (isCarrierReview(review, pr)) {
      return false;
    }
    return members === undefined || members.some((member) => sameLogin(member, review.author));
  });
}

/** Each review author once, in review order. */
function uniqueAuthors(reviews: Review[]): string[] {
  const logins: string[] = [];
  for (const review of reviews) {
    if (!logins.some((login) => sameLogin(login, review.author))) {
      logins.push(review.author);
    }
  }
  return logins;
}

/**
 * Teammates who picked up a home team's request. On a teammate's PR only
 * an approval or a change request counts; a comment alone does not cover
 * it. On anyone else's PR any review counts.
 */
function homeTeamTakenBy(pr: Pr, viewer: Viewer, since: IsoTime | null = null): string[] {
  const byTeammate = ownedByTeammate(pr, viewer);
  const covering = teammateReviews(pr, viewer, since).filter(
    (review) => !byTeammate || review.state === 'APPROVED' || review.state === 'CHANGES_REQUESTED',
  );
  return uniqueAuthors(covering);
}

/**
 * Who reviewed the head, other than the viewer, the author, the owners
 * (`prOwners`) and bots. A
 * routing team's members are not known, so anyone's review of the head
 * takes its request (2026-09-30). A carrier review (`isCarrierReview`)
 * reviews nothing.
 */
function headReviewers(pr: Pr, viewer: Viewer, since: IsoTime | null = null): string[] {
  const reviews = pr.reviews.filter(
    (review) =>
      (since === null || review.submittedAt > since) &&
      review.state !== 'PENDING' &&
      review.state !== 'DISMISSED' &&
      review.commitOid === pr.headOid &&
      !sameLogin(review.author, viewer.login) &&
      !sameLogin(review.author, pr.author) &&
      !isPrOwner(pr, review.author) &&
      !isBot(review.author) &&
      !isCarrierReview(review, pr),
  );
  return uniqueAuthors(reviews);
}

function homeTeamPending(pr: Pr, viewer: Viewer): boolean {
  return pr.reviewerTeams.some((team) => isHomeTeam(team, viewer));
}

function routingTeamPending(pr: Pr, viewer: Viewer): boolean {
  return pr.reviewerTeams.some((team) => isRoutingTeam(team, viewer));
}

/** A pending home team request: for you on a teammate's PR, routed on anyone else's, or taken. */
function homeTeamRequest(pr: Pr, viewer: Viewer): ReviewRequest {
  if (!homeTeamPending(pr, viewer)) {
    return null;
  }
  if (homeTeamTakenBy(pr, viewer).length > 0) {
    return 'team_taken';
  }
  return ownedByTeammate(pr, viewer) ? 'team_for_you' : 'team';
}

/** A pending routing team request: routed on anyone's PR, even a teammate's, until someone reviewed the head. */
function routingTeamRequest(pr: Pr, viewer: Viewer): ReviewRequest {
  if (!routingTeamPending(pr, viewer)) {
    return null;
  }
  return headReviewers(pr, viewer).length > 0 ? 'team_taken' : 'team';
}

/** Team requests from most to least owed. */
const TEAM_REQUEST_ORDER: ReviewRequest[] = ['team_for_you', 'team', 'team_taken'];

/** The routing team request is owed more than the home team one (a tie goes to the home team). */
function routingOwedMore(home: ReviewRequest, routing: ReviewRequest): boolean {
  if (routing === null) {
    return false;
  }
  return home === null || TEAM_REQUEST_ORDER.indexOf(routing) < TEAM_REQUEST_ORDER.indexOf(home);
}

/**
 * Who picked up the team request, each once, in review order: teammates
 * for a home team (see `homeTeamTakenBy`), anyone who reviewed the head for
 * a routing team. With `since` only reviews submitted after that time
 * count: a team asked again after a teammate's review is open again.
 */
export function teamRequestTakenBy(pr: Pr, viewer: Viewer, since: IsoTime | null = null): string[] {
  const home = homeTeamPending(pr, viewer) ? homeTeamTakenBy(pr, viewer, since) : [];
  const routing = routingTeamPending(pr, viewer) ? headReviewers(pr, viewer, since) : [];
  const logins = [...home];
  for (const login of routing) {
    if (!logins.some((known) => sameLogin(known, login))) {
      logins.push(login);
    }
  }
  return logins;
}

/** The pending review request that concerns the viewer, see `ReviewRequest`. */
export function reviewRequest(pr: Pr, viewer: Viewer): ReviewRequest {
  if (pr.reviewerUsers.some((login) => sameLogin(login, viewer.login))) {
    return 'you';
  }
  const home = homeTeamRequest(pr, viewer);
  const routing = routingTeamRequest(pr, viewer);
  return routingOwedMore(home, routing) ? routing : home;
}

/**
 * Who chose the viewer for their pending review request (2026-10-29,
 * DESIGN.md "Picked, pulled in or routed"). A person choosing you is a
 * direct ask; tooling routing a request to you is not.
 * picked: a personal request the PR's owner (`prOwners`: the human author,
 * or the assignee of a bot's PR) made by hand, not as code owner.
 * pulled_in: a personal request a person other than the owner made.
 * code_owner: a routed team request GitHub needs answered before the PR
 * can merge (`isHardCodeOwnerRequest`, 2026-12-01). Ranks after personal
 * asks, ahead of the other routed requests.
 * routed: everything else: a team request, a request a bot or automation
 * made (an agent that opens PRs picks their reviewers too), a CODEOWNERS
 * request, one the viewer made themselves, and anything not known (no
 * request event, or a PR stored before `codeOwnerReviewers`).
 */
export type ReviewAsk = 'picked' | 'pulled_in' | 'code_owner' | 'routed';

/**
 * Which of the viewer's teams the pending team request is for ("acme/team-devex"),
 * the one `reviewRequest` answered for: a home team unless only the routing
 * request is owed more. Null without a pending request for their teams.
 */
export function requestedTeam(pr: Pr, viewer: Viewer): string | null {
  if (routingOwedMore(homeTeamRequest(pr, viewer), routingTeamRequest(pr, viewer))) {
    return pr.reviewerTeams.find((team) => isRoutingTeam(team, viewer)) ?? null;
  }
  return pr.reviewerTeams.find((team) => isHomeTeam(team, viewer)) ?? null;
}

/**
 * A hard code owner request (2026-12-01, DESIGN.md "Picked, pulled in or
 * routed"): the viewer's routed team request (`reviewRequest` team) was
 * made as code owner for the team it is answered for (`requestedTeam`, the
 * team the chip names), and the base branch requires
 * code owner review. GitHub then blocks the merge until that team
 * approves. A ruleset's required reviewers are marked as code owner too.
 * Not known (no code owner data, branch rules not read) is never hard.
 */
export function isHardCodeOwnerRequest(pr: Pr, viewer: Viewer): boolean {
  if (pr.baseRequiresCodeOwnerReview !== true || reviewRequest(pr, viewer) !== 'team') {
    return false;
  }
  // The team the request is answered for, which the chip names too: a home
  // team asked next to a routing code owner team is not hard itself.
  const team = requestedTeam(pr, viewer);
  return team !== null && (pr.codeOwnerReviewers ?? []).some((name) => sameLogin(name, team));
}

/** The newest review request event naming the viewer in person, or null. */
function newestPersonalRequest(pr: Pr, viewer: Viewer): TimelineItem | null {
  const personal = requestsOfViewer(pr, viewer).filter((item) => item.subject !== null && sameLogin(item.subject, viewer.login));
  return personal[personal.length - 1] ?? null;
}

/**
 * The PR's pending reviewers, users before teams as GitHub lists them,
 * with a hard code owner first (2026-12-01): a pending reviewer, any user
 * or team, that CODEOWNERS or a ruleset's required reviewers asked, on a
 * base branch that requires code owner review. `firstIsHard` says the first
 * one is such a reviewer. The viewer's own PR names it first ("Waiting on
 * team-security (CODEOWNERS)"), and so does a stack layer it holds.
 */
export function pendingReviewersHardFirst(pr: Pr): { reviewers: string[]; firstIsHard: boolean } {
  const reviewers = [...pr.reviewerUsers, ...pr.reviewerTeams];
  if (pr.baseRequiresCodeOwnerReview !== true) {
    return { reviewers, firstIsHard: false };
  }
  const codeOwners = pr.codeOwnerReviewers ?? [];
  const hard = reviewers.find((reviewer) => codeOwners.some((name) => sameLogin(name, reviewer)));
  if (hard === undefined) {
    return { reviewers, firstIsHard: false };
  }
  return { reviewers: [hard, ...reviewers.filter((reviewer) => reviewer !== hard)], firstIsHard: true };
}

/** The viewer's pending request, as `ReviewAsk` says; null without a pending request for them or their teams. */
export function reviewAsk(pr: Pr, viewer: Viewer): ReviewAsk | null {
  const request = reviewRequest(pr, viewer);
  if (request === null) {
    return null;
  }
  if (request !== 'you') {
    return isHardCodeOwnerRequest(pr, viewer) ? 'code_owner' : 'routed';
  }
  const codeOwners = pr.codeOwnerReviewers;
  if (codeOwners === undefined || codeOwners.some((name) => sameLogin(name, viewer.login))) {
    return 'routed';
  }
  const actor = newestPersonalRequest(pr, viewer)?.actor;
  if (actor === undefined || isBot(actor) || sameLogin(actor, viewer.login)) {
    return 'routed';
  }
  return isPrOwner(pr, actor) ? 'picked' : 'pulled_in';
}

/** Who made the viewer's pending personal request when a person chose them (`reviewAsk` picked or pulled in), else null. */
export function reviewChooser(pr: Pr, viewer: Viewer): string | null {
  const ask = reviewAsk(pr, viewer);
  if (ask !== 'picked' && ask !== 'pulled_in') {
    return null;
  }
  return newestPersonalRequest(pr, viewer)?.actor ?? null;
}

/**
 * The viewer's teams with a pending review request on the open PR, as
 * GitHub lists them ("acme/team-devex"). The detail pane offers "Remove
 * <team>" for each (2026-09-29).
 */
export function ownTeamRequests(pr: Pr, viewer: Viewer): string[] {
  if (pr.state !== 'OPEN') {
    return [];
  }
  return pr.reviewerTeams.filter((team) => isOwnTeam(team, viewer.teams));
}

/** "acme/team-devex" -> "team-devex": the slug GitHub's review request API takes. */
export function teamSlug(team: string): string {
  return team.split('/').pop() ?? team;
}

/** A personal request, or a team request that counts like one. */
export function isPersonalRequest(request: ReviewRequest): boolean {
  return request === 'you' || request === 'team_for_you';
}

/**
 * The viewer's newest review of the current head, or null. A pending review
 * is their unsent draft, and a dismissed one no longer counts as a review:
 * the request it answered is open again. The empty review GitHub wraps a
 * thread reply in (`isCarrierReview`) is no review either: a "fixed" to a
 * review bot never reviews the PR (2026-10-06).
 */
export function viewerHeadReview(pr: Pr, viewer: Viewer): Review | null {
  let newest: Review | null = null;
  for (const review of pr.reviews) {
    const skipped = review.state === 'PENDING' || review.state === 'DISMISSED' || review.commitOid !== pr.headOid || isCarrierReview(review, pr);
    if (!sameLogin(review.author, viewer.login) || skipped) {
      continue;
    }
    if (newest === null || review.submittedAt >= newest.submittedAt) {
      newest = review;
    }
  }
  return newest;
}

/**
 * The viewer reviewed the current head (`viewerHeadReview`, a dismissed
 * review does not count), or approved on any commit (an approval does not
 * follow the head). Tiers, Look closer pings and whose turn read the same
 * head review, so "To review" and "Review" agree (2026-09-29).
 */
export function reviewedHead(pr: Pr, viewer: Viewer, userState: UserPrState | null = null): boolean {
  return viewerHeadReview(pr, viewer) !== null || isApprovedByViewer(pr, userState, viewer.login);
}

/**
 * Every reviewer whose standing review asks for changes (a later verdict by
 * them clears it), in the order they first gave a verdict. Empty when none.
 */
export function changesRequestedByAll(pr: Pr): string[] {
  const latest = new Map<string, Review>();
  for (const review of [...pr.reviews].sort((a, b) => (a.submittedAt < b.submittedAt ? -1 : 1))) {
    if (isVerdict(review)) {
      latest.set(review.author.toLowerCase(), review);
    }
  }
  return [...latest.values()].filter((review) => review.state === 'CHANGES_REQUESTED').map((review) => review.author);
}

/** The first reviewer whose standing review asks for changes (`changesRequestedByAll`), or null. */
export function changesRequestedBy(pr: Pr): string | null {
  return changesRequestedByAll(pr)[0] ?? null;
}

/** Why a routed team request asks nothing of the viewer for now. */
export type TeamRequestHold = { kind: 'changes'; by: string } | { kind: 'not_yours' };

/**
 * A routed team request (`team`: the viewer's team asked on an outsider's
 * PR) waits while someone else's changes request stands, since the author
 * moves first, or when the agent's glance says the PR is not the viewer's
 * (2026-09-29: "Not yours" next to "Your move: Review for team-devex").
 * Personal requests and requests on a teammate's PR never wait.
 */
export function teamRequestHold(pr: Pr, viewer: Viewer, notYours: boolean): TeamRequestHold | null {
  if (reviewRequest(pr, viewer) !== 'team') {
    return null;
  }
  if (notYours) {
    return { kind: 'not_yours' };
  }
  const by = changesRequestedByAll(pr).find((login) => !sameLogin(login, viewer.login));
  return by !== undefined ? { kind: 'changes', by } : null;
}

/**
 * A review is still asked of the viewer and they have not given one: an
 * open, non-draft PR by someone else with a personal request, a team
 * request on a teammate's PR, or a routed team request nobody on the team
 * picked up yet, and the head not reviewed. A team request a teammate
 * already took asks nothing more of the viewer.
 */
export function reviewPending(pr: Pr, viewer: Viewer, userState: UserPrState | null = null, notYours = false): boolean {
  if (pr.state !== 'OPEN' || pr.isDraft || isPrOwner(pr, viewer.login)) {
    return false;
  }
  const request = reviewRequest(pr, viewer);
  if (request === null || request === 'team_taken' || teamRequestHold(pr, viewer, notYours) !== null) {
    return false;
  }
  return !reviewedHead(pr, viewer, userState);
}
