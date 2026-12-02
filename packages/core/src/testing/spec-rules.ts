// The rules restated from the spec (DESIGN "Whose turn", "Rules layer: one
// home per fact", "Handled quietly", "Live poll and Mac pings", "Look closer
// pings", "Reading a PR is one planner"), over the raw snapshot and the
// board's events. The event invariant checks the events themselves against
// the snapshot (spec-events.ts), so these read an event's kind, actor, time
// and loudness, never a rule's answer about it. Each function says what the
// app should do; the invariants compare the app's answer with it. Type
// imports only from the rule modules.
import type { ForWhom } from '../for-whom.ts';
import type { LookCloserPing } from '../glance-pings.ts';
import { sameLogin } from '../mentions.ts';
import type { PingRuleClass } from '../pings.ts';
import type { PrTier } from '../pr-tier.ts';
import type { JudgedReadCheck, OpenedReadCheck, QuietReadCheck, RequestGoneReadCheck, TouchedReadCheck } from '../quiet-reads.ts';
import type { ReadCause, ReadScope } from '../read-plan.ts';
// The oracles read the raw snapshot, every stored body (`FullPr`); the rules under test read the board shape.
import type { EventKind, IsoTime, Loudness, NotificationReason, NotificationThread, FullPr as Pr, PrEvent, PrKey, Snooze, UserPrState, Verdict, Viewer } from '../types.ts';
import type { WhyCode } from '../why-here.ts';
import type { YourMove } from '../whose-turn.ts';
import { answersChanges, editAsks, SPEC_ADDRESSED_KINDS, SPEC_PERSONAL_ASK_KINDS, SPEC_PUSH_KINDS } from './spec-events.ts';
import {
  askedToReReview,
  asksViewer,
  changesAnswer,
  inGitHubQueue,
  isAutomationLogin,
  isBotThreadAnswer,
  isHomeTeam,
  isOwner,
  isRoutedTeam,
  isRoutingTeam,
  isViewerLogin,
  isViewerRequestEvent,
  isViewerTeam,
  latestViewerRequestAt,
  mentionsOnlyRoutingTeams,
  namedOwner,
  newestTouch,
  pendingRequest,
  pendingRequestTeam,
  READING_TOUCHES,
  requestSubjectOf,
  reviewStillOwed,
  routedRequestWaits,
  specMergeQueue,
  specSnapshotAt,
  specUserStateAt,
  standingChangesBy,
  teammateOwns,
  teamTakers,
  threadsViewerOpened,
  threadsWaitingOnViewer,
  viewerApproved,
  viewerAskedForChanges,
  viewerHeadReview,
  viewerOwns,
  viewerReviewedHead,
  viewerTeamsMentioned,
  type SpecRequest,
  type SpecTouchKind,
} from './spec-facts.ts';

// ---------------------------------------------------------------------------
// Events as the rules read them
// ---------------------------------------------------------------------------

export function effectiveLoudnessOf(event: PrEvent): Loudness {
  return event.override ? event.override.loudness : event.ruleLoudness;
}

/**
 * Automation made it (a bot account or no actor), unless it is a review
 * request for the viewer or their team: a request counts by whom it asks.
 * The app's own Look closer event has no actor, so it is automation.
 */
export function isAutomationEvent(pr: Pr, viewer: Viewer | null, event: PrEvent): boolean {
  const madeByAutomation = event.isBot || event.actor === '';
  const asksTheViewer = event.kind === 'review_requested' && viewer !== null && asksViewer(viewer, requestSubjectOf(pr, event));
  return madeByAutomation && !asksTheViewer;
}

/** A bot (or no actor) asked one of the viewer's teams to review the viewer's own PR. */
function isBotTeamRequestOnOwnPr(pr: Pr, viewer: Viewer, event: PrEvent): boolean {
  const madeByAutomation = event.isBot || event.actor === '';
  return madeByAutomation && event.kind === 'review_requested' && viewerOwns(pr, viewer) && isViewerTeam(viewer, requestSubjectOf(pr, event));
}

/**
 * Automation as the quiet reads count it (DESIGN "Handled quietly" › Own
 * PRs: only people keep them unread, 2026-11-30): `isAutomationEvent`, and
 * also a bot asking one of the viewer's teams on the viewer's own PR. Since
 * 2026-12-02 a push counts too ("Pushes count like bots"): the pushes that
 * matter keep the thread unread by loudness and whose turn.
 */
export function isQuietReadAutomation(pr: Pr, viewer: Viewer, event: PrEvent): boolean {
  return SPEC_PUSH_KINDS.includes(event.kind) || isAutomationEvent(pr, viewer, event) || isBotTeamRequestOnOwnPr(pr, viewer, event);
}

/** The ask an event makes: a person's edit that now mentions the viewer asks like a mention, one naming a home team like a team mention. */
export function askKindOfEvent(pr: Pr, viewer: Viewer, event: PrEvent): EventKind {
  const edit = editAsks(pr, viewer, event);
  if (edit === 'you') {
    return 'mention';
  }
  return edit === 'team' ? 'team_mention' : event.kind;
}

/** A person's event of `kinds` for the viewer (by the ask it makes), still loud, and no touch of theirs since; a team mention asks only until seen. */
function isOpenAsk(pr: Pr, viewer: Viewer, event: PrEvent, kinds: readonly EventKind[]): boolean {
  const kind = askKindOfEvent(pr, viewer, event);
  if (!kinds.includes(kind) || event.isBot || event.actor === '' || isViewerLogin(viewer, event.actor)) {
    return false;
  }
  if (kind === 'team_mention' && event.seenAt !== null) {
    return false;
  }
  const touch = newestTouch(pr, viewer);
  return effectiveLoudnessOf(event) === 'loud' && (touch === null || touch.at <= event.at);
}

/** The newest open ask (the first of two at one instant), or null. */
export function openAsk(pr: Pr, events: PrEvent[], viewer: Viewer, kinds: readonly EventKind[]): PrEvent | null {
  let newest: PrEvent | null = null;
  for (const event of events) {
    if (isOpenAsk(pr, viewer, event, kinds) && (newest === null || event.at > newest.at)) {
      newest = event;
    }
  }
  return newest;
}

// ---------------------------------------------------------------------------
// Whose turn
// ---------------------------------------------------------------------------

/**
 * A move and the footer's words for it (a single-PR tile: no " on #n");
 * `lead` only for "Waiting on" and "Blocked:". `on` names the stack layer
 * that holds a merge back; absent, the move is about the PR itself.
 */
export type ExpectedTurn =
  | { kind: 'you'; move: YourMove; what: string; on?: PrKey }
  | { kind: 'them'; who: string | null; what: string; lead?: string; on?: PrKey }
  | { kind: 'none'; what: '' };

const NONE: ExpectedTurn = { kind: 'none', what: '' };

function you(move: YourMove, what: string): ExpectedTurn {
  return { kind: 'you', move, what };
}

function them(who: string, what: string): ExpectedTurn {
  return { kind: 'them', who, what };
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export interface TurnInput {
  pr: Pr;
  events: PrEvent[];
  viewer: Viewer;
  userState: UserPrState | null;
  notYours: boolean;
  /** The layers below the PR in its tile's stack, bottom first; absent outside a stack. */
  layersBelow?: Pr[];
}

/** How an ask reads alone ("Answer ada's question") and after "Review, ada ..." when a review is owed too. */
const ASK_WORDS: Partial<Record<EventKind, { alone: (actor: string) => string; withReview: string }>> = {
  question_to_user: { alone: (actor) => `Answer ${actor}'s question`, withReview: 'asked you something' },
  mention: { alone: (actor) => `${actor} mentioned you`, withReview: 'mentioned you' },
  reply_to_user: { alone: (actor) => `${actor} replied to you`, withReview: 'replied to you' },
  team_mention: { alone: (actor) => `${actor} mentioned your team`, withReview: 'mentioned your team' },
};

/** Drafts: only a personal ask is a move; on the viewer's own draft also comments and changes to address. */
function draftTurn(input: TurnInput): ExpectedTurn {
  const { pr, viewer } = input;
  const ask = openAsk(pr, input.events, viewer, SPEC_PERSONAL_ASK_KINDS);
  if (ask) {
    return you('reply', `${ASK_WORDS[askKindOfEvent(pr, viewer, ask)]!.alone(ask.actor)} on draft`);
  }
  if (!viewerOwns(pr, viewer)) {
    return NONE;
  }
  const threads = threadsWaitingOnViewer(pr, viewer);
  if (threads.length > 0) {
    return you('address_changes', `Address ${plural(threads.length, 'comment')} on your draft`);
  }
  const standing = standingChangesBy(pr);
  return standing.length > 0 ? you('address_changes', `Address ${standing[0]}'s changes on your draft`) : NONE;
}

/** "Answer 2 threads", naming the one person the threads wait on when there is one. */
function answerThreads(threads: string[]): string {
  const people = new Set(threads.map((login) => login.toLowerCase()));
  return `Answer ${plural(threads.length, 'thread')}${people.size === 1 ? ` from ${threads[0]}` : ''}`;
}

/**
 * The merge queue decides first on any open PR: failed in Trunk's queue is
 * the author's to re-submit, with the reason (the viewer's move on their own
 * PR, never on someone else's); in either queue: waiting on the queue, no
 * person named. Null when the PR is in no queue.
 */
function queueTurn(input: TurnInput): ExpectedTurn | null {
  const { pr, viewer } = input;
  const queue = specMergeQueue(pr);
  if (queue?.state === 'failed') {
    const because = queue.reason === null ? '' : `: ${queue.reason}`;
    return viewerOwns(pr, viewer) ? you('merge', `Re-submit to the merge queue${because}`) : them(namedOwner(pr), `to re-submit to the merge queue${because}`);
  }
  if (queue !== null || inGitHubQueue(pr)) {
    return { kind: 'them', who: null, what: 'Waiting on the merge queue' };
  }
  return null;
}

/**
 * What holds one stack layer back from merging (DESIGN "Stacks land
 * together"), as the move that lands the stack: nothing once merged or
 * closed or in a merge queue; a draft to mark ready; a failed queue run to
 * re-submit; a change request to address, or to re-review once its
 * reviewer was asked again; without an approval the first pending reviewer
 * ("and N more"), else an approval nobody was asked for. The viewer's own
 * part is their move, anyone else's reads "Blocked: <who> ...".
 */
function layerHoldTurn(pr: Pr, viewer: Viewer): ExpectedTurn | null {
  if (pr.state !== 'OPEN') {
    return null;
  }
  const number = `#${pr.ref.number}`;
  const owner = namedOwner(pr);
  const blocked = (who: string, what: string): ExpectedTurn => ({ kind: 'them', who, what, lead: 'Blocked:', on: pr.key });
  const yours = (move: YourMove, what: string): ExpectedTurn => ({ kind: 'you', move, what, on: pr.key });
  if (pr.isDraft) {
    return isViewerLogin(viewer, owner) ? yours('merge', `Mark ${number} ready for review`) : blocked(owner, `to mark ${number} ready for review`);
  }
  const queue = specMergeQueue(pr);
  if (queue?.state === 'failed') {
    return isViewerLogin(viewer, owner) ? yours('merge', `Re-submit ${number} to the merge queue`) : blocked(owner, `to re-submit ${number} to the merge queue`);
  }
  if (queue !== null || inGitHubQueue(pr)) {
    return null;
  }
  const standing = standingChangesBy(pr);
  if (standing.length > 0) {
    const waiting = standing.find((reviewer) => !askedToReReview(pr, reviewer));
    if (waiting === undefined) {
      return isViewerLogin(viewer, standing[0]!) ? yours('re_review', `Re-review ${number}`) : blocked(standing[0]!, `to re-review ${number}`);
    }
    return isViewerLogin(viewer, owner) ? yours('address_changes', `Address ${waiting}'s changes on ${number}`) : blocked(owner, `to address ${waiting}'s changes on ${number}`);
  }
  if (pr.reviewDecision === 'APPROVED') {
    return null;
  }
  const reviewers = [...pr.reviewerUsers, ...pr.reviewerTeams];
  if (reviewers.length > 0) {
    const more = reviewers.length > 1 ? `and ${reviewers.length - 1} more ` : '';
    return isViewerLogin(viewer, reviewers[0]!) ? yours('review', `Review ${number}`) : blocked(reviewers[0]!, `${more}to review ${number}`);
  }
  if (pr.reviewDecision === 'REVIEW_REQUIRED' || pr.reviewDecision === 'CHANGES_REQUESTED') {
    return { kind: 'them', who: null, what: `Blocked: ${number} needs an approving review`, on: pr.key };
  }
  return null;
}

/** The lowest of these stack layers (bottom first) that holds a merge back, as the move; null when all of them can land. */
export function expectedStackHold(layers: Pr[], viewer: Viewer): ExpectedTurn | null {
  for (const layer of layers) {
    const hold = layerHoldTurn(layer, viewer);
    if (hold) {
      return hold;
    }
  }
  return null;
}

/**
 * The viewer's own open PR, after the merge queue: threads to answer, then changes to address
 * (their reviewers' move once every one was asked again after a push),
 * then waiting on the pending reviewers, then merging an approved PR.
 */
function ownPrTurn(input: TurnInput): ExpectedTurn {
  const { pr, viewer } = input;
  const threads = threadsWaitingOnViewer(pr, viewer);
  if (threads.length > 0) {
    return you('address_changes', answerThreads(threads));
  }
  const standing = standingChangesBy(pr);
  const waiting = standing.find((reviewer) => !askedToReReview(pr, reviewer));
  if (standing.length > 0) {
    return waiting === undefined ? them(standing[0]!, 'to re-review') : you('address_changes', `Address ${waiting}'s changes`);
  }
  const reviewers = [...pr.reviewerUsers, ...pr.reviewerTeams];
  if (reviewers.length > 0) {
    return { kind: 'them', who: reviewers[0]!, what: reviewers.length > 1 ? `and ${reviewers.length - 1} more` : '', lead: 'Waiting on' };
  }
  if (pr.reviewDecision !== 'APPROVED') {
    return NONE;
  }
  // A layer lands on top of the layers below it: one held back holds this merge too.
  return expectedStackHold(input.layersBelow ?? [], viewer) ?? you('merge', 'Merge, it is approved');
}

/** Where the changes requests (other than `except`'s) leave the owner: re-review once every reviewer was asked again, else whose to address first. */
function standingTurn(pr: Pr, except: string | null): ExpectedTurn | null {
  const standing = standingChangesBy(pr).filter((login) => except === null || !sameLogin(login, except));
  if (standing.length === 0) {
    return null;
  }
  const waiting = standing.find((reviewer) => !askedToReReview(pr, reviewer));
  return waiting === undefined ? them(standing[0]!, 'to re-review') : them(namedOwner(pr), `to address ${waiting}'s changes`);
}

/**
 * A person chose the viewer for their pending personal request (DESIGN
 * "Picked, pulled in or routed"): the newest request naming the viewer was
 * made by a human other than the viewer, CODEOWNERS did not make it, and
 * the snapshot says so. "lyra picked you to review" from the owner, "ada
 * pulled you in to review" from anyone else; null when routed.
 */
function chosenWords(pr: Pr, viewer: Viewer): string | null {
  const codeOwners = pr.codeOwnerReviewers;
  if (codeOwners === undefined || codeOwners.some((name) => sameLogin(name, viewer.login))) {
    return null;
  }
  const requests = pr.timeline.filter((item) => item.kind === 'review_requested' && item.subject !== null && sameLogin(item.subject, viewer.login));
  const by = requests.toSorted((a, b) => a.at.localeCompare(b.at)).at(-1)?.actor;
  if (by === undefined || isAutomationLogin(by) || sameLogin(by, viewer.login)) {
    return null;
  }
  return isOwner(pr, by) ? `${by} picked you to review` : `${by} pulled you in to review`;
}

/**
 * "Review, ada asked" (the newest person who asked the viewer or their
 * team), "Review for team-platform" (the team whose request decides, home
 * or routing), or with the owner for a teammate's PR.
 */
function reviewWords(pr: Pr, viewer: Viewer, request: SpecRequest, verb: 'Review' | 'Re-review'): string {
  const team = pendingRequestTeam(pr, viewer)?.split('/').pop();
  if (request === 'team') {
    return `${verb} for ${team}`;
  }
  if (request === 'team_for_you') {
    return `${verb} for ${team}: ${namedOwner(pr)}'s PR`;
  }
  const requests = pr.timeline.filter((item) => item.kind === 'review_requested' && asksViewer(viewer, item.subject) && !isAutomationLogin(item.actor));
  const by = requests.toSorted((a, b) => a.at.localeCompare(b.at)).at(-1)?.actor;
  return by !== undefined && !sameLogin(by, viewer.login) ? `${verb}, ${by} asked` : verb;
}

/**
 * The author's merge on someone else's PR, unless someone else holds a
 * stack layer below it back (2026-10-11: "Blocked:" on every stack). The
 * viewer's own part shows on that layer's row instead.
 */
function authorToMerge(input: TurnInput): ExpectedTurn {
  const hold = expectedStackHold(input.layersBelow ?? [], input.viewer);
  return hold?.kind === 'them' ? hold : them(namedOwner(input.pr), 'to merge');
}

/**
 * Someone else's open PR. An approval stands on any commit. A review is the
 * viewer's move only with a real request (personal, their team on a
 * teammate's PR, or routed and not waiting) and no review of the head; while
 * their changes request stands it is a re-review (2026-09-30), and so is a
 * personal request after a review of the head (asked again without a push).
 */
function othersPrTurn(input: TurnInput): ExpectedTurn {
  const { pr, viewer } = input;
  if (viewerApproved(pr, viewer, input.userState)) {
    return authorToMerge(input);
  }
  const headReview = viewerHeadReview(pr, viewer);
  const waits = headReview === null ? routedRequestWaits(pr, viewer, input.notYours) : null;
  if (waits === 'not_yours') {
    return NONE;
  }
  if (waits === 'changes') {
    return standingTurn(pr, viewer.login)!;
  }
  const request = pendingRequest(pr, viewer);
  if (headReview === null && (request === 'you' || request === 'team_for_you' || request === 'team')) {
    if (viewerAskedForChanges(pr, viewer)) {
      return you('re_review', reviewWords(pr, viewer, request, 'Re-review'));
    }
    const chosen = request === 'you' ? chosenWords(pr, viewer) : null;
    return you('review', chosen ?? reviewWords(pr, viewer, request, 'Review'));
  }
  if (headReview !== null && request === 'you' && viewerAskedForChanges(pr, viewer)) {
    // Re-requested without a push: a review takes the reviewer off the list, so only the author put them back.
    return you('re_review', reviewWords(pr, viewer, request, 'Re-review'));
  }
  if (headReview !== null) {
    const opened = threadsViewerOpened(pr, viewer);
    if (headReview.state === 'APPROVED') {
      return authorToMerge(input);
    }
    if (opened > 0) {
      return them(namedOwner(pr), `to address ${plural(opened, 'thread')}`);
    }
    return them(namedOwner(pr), headReview.state === 'CHANGES_REQUESTED' ? 'to address your changes' : 'to reply');
  }
  if (request === 'team_taken') {
    if (pr.reviewDecision === 'APPROVED') {
      return authorToMerge(input);
    }
    const standing = standingChangesBy(pr);
    if (standing.length > 0 && standing.every((reviewer) => askedToReReview(pr, reviewer))) {
      return them(standing[0]!, 'to re-review');
    }
    return them(teamTakers(pr, viewer)[0]!, 'is reviewing');
  }
  return NONE;
}

/** The newest open personal ask on a merged PR, if it came after the merge (2026-10-26). Null on open and closed PRs. */
export function mergedPrAsk(pr: Pr, events: PrEvent[], viewer: Viewer): PrEvent | null {
  if (pr.state !== 'MERGED' || pr.mergedAt === null) {
    return null;
  }
  const ask = openAsk(pr, events, viewer, SPEC_PERSONAL_ASK_KINDS);
  return ask !== null && ask.at > pr.mergedAt ? ask : null;
}

/**
 * Whose move on one PR and its words: nobody's once closed, or merged
 * unless a person asked the viewer after the merge (then a reply); on
 * an open PR the author's answer to the viewer's changes request is a
 * re-review (their thread reply included), any other open ask is a reply
 * ("Review, ada asked you something" when a personal review is owed too),
 * and then the rules for own and others' PRs.
 */
export function expectedTurn(input: TurnInput): ExpectedTurn {
  const { pr, viewer } = input;
  if (pr.state !== 'OPEN') {
    const ask = mergedPrAsk(pr, input.events, viewer);
    return ask === null ? NONE : you('reply', ASK_WORDS[askKindOfEvent(pr, viewer, ask)]!.alone(ask.actor));
  }
  if (pr.isDraft) {
    return draftTurn(input);
  }
  const ask = openAsk(pr, input.events, viewer, SPEC_ADDRESSED_KINDS);
  const answer = changesAnswer(pr, viewer);
  if (answer !== null && (ask === null || isOwner(pr, ask.actor))) {
    const owner = namedOwner(pr);
    return you('re_review', answer.pushed ? `${owner} addressed your changes: re-review` : `${owner} replied to your review`);
  }
  if (ask !== null) {
    const own = viewerOwns(pr, viewer);
    const request = pendingRequest(pr, viewer);
    const reviewToo = !own && (request === 'you' || request === 'team_for_you') && !viewerReviewedHead(pr, viewer, input.userState);
    const words = ASK_WORDS[askKindOfEvent(pr, viewer, ask)]!;
    return you('reply', reviewToo ? `Review, ${ask.actor} ${words.withReview}` : words.alone(ask.actor));
  }
  return queueTurn(input) ?? (viewerOwns(pr, viewer) ? ownPrTurn(input) : othersPrTurn(input));
}

// ---------------------------------------------------------------------------
// Tier and done
// ---------------------------------------------------------------------------

/**
 * The PR's queue: an unanswered personal ask (not an owner's reply once
 * they answered your changes), your changes request, your PR, a personal
 * request or an open routed one (on a teammate's PR only a routing team's
 * can be), a teammate's PR, a taken request, a team mention, the rest.
 * Your PR and a teammate's go by owners (DESIGN "PR ownership"), and only
 * home teams have teammates (DESIGN "Team roles").
 * Only open PRs have a queue, and merged ones with a person's ask after the
 * merge (Needs reply). Drafts and reviewed heads never sit in To review.
 */
export function expectedTier(input: TurnInput & { reason: NotificationReason | null }): PrTier {
  const { pr, viewer } = input;
  if (pr.state !== 'OPEN') {
    return mergedPrAsk(pr, input.events, viewer) === null ? 'rest' : 'needs_reply';
  }
  const ask = openAsk(pr, input.events, viewer, SPEC_PERSONAL_ASK_KINDS);
  if (ask !== null && !(changesAnswer(pr, viewer) !== null && isOwner(pr, ask.actor))) {
    return 'needs_reply';
  }
  if (viewerAskedForChanges(pr, viewer)) {
    return 'changes_requested';
  }
  if (viewerOwns(pr, viewer)) {
    return 'mine';
  }
  const request = pr.isDraft || viewerReviewedHead(pr, viewer, input.userState) ? null : pendingRequest(pr, viewer);
  if (request === 'you' || request === 'team_for_you' || request === 'team') {
    return 'to_review';
  }
  if (teammateOwns(pr, viewer)) {
    return 'team';
  }
  if (request !== null) {
    return 'to_review';
  }
  const teamMentioned = input.reason === 'team_mention' || input.events.some((event) => event.kind === 'team_mention');
  return teamMentioned ? 'team_mentioned' : 'rest';
}

/** A merge without the viewer's review they have not seen; muted counts as seen. */
export function isUnseenMergeWithoutViewer(event: PrEvent): boolean {
  return event.kind === 'merged_without_review' && event.seenAt === null && effectiveLoudnessOf(event) !== 'muted';
}

/** A read of the viewer's (GitHub's read time, PostPile's Mark read) at or after `from` and at or before `to`. */
function readBetween(reads: (IsoTime | null)[], from: IsoTime, to: IsoTime): boolean {
  return reads.some((read) => read !== null && read >= from && read <= to);
}

/** Someone else's event that is not automation. */
function isPeoplesEvent(pr: Pr, viewer: Viewer, event: PrEvent): boolean {
  return !isViewerLogin(viewer, event.actor) && !isAutomationEvent(pr, viewer, event);
}

/** Every person's event before `actedAt` has a read of the viewer's between it and the action (DESIGN "You already dealt with it" › Read before acting). */
export function sawPeopleBefore(input: { pr: Pr; events: PrEvent[]; viewer: Viewer }, actedAt: IsoTime, reads: (IsoTime | null)[]): boolean {
  return input.events.filter((event) => event.at < actedAt && isPeoplesEvent(input.pr, input.viewer, event)).every((event) => readBetween(reads, event.at, actedAt));
}

const HANDLING_TOUCHES: readonly SpecTouchKind[] = ['changes_request', 'approval', 'review', 'comment', 'push'];

/**
 * Handled without a click (2026-09-30): the viewer's newest own activity (a
 * review, a comment, a push to their own PR, marking it ready) comes after
 * every person's event, and a read of theirs (GitHub's read time, the
 * stored Mark read) lies between each person's event and that activity.
 */
export function expectedActedAfterSeeing(input: { pr: Pr; events: PrEvent[]; viewer: Viewer; lastReadAt: IsoTime | null; handledAt: IsoTime | null }): boolean {
  const { pr, viewer } = input;
  const touch = newestTouch(pr, viewer, HANDLING_TOUCHES);
  const readied = pr.timeline.filter((item) => item.kind === 'ready_for_review' && isViewerLogin(viewer, item.actor)).map((item) => item.at);
  const actedAt = [touch?.at ?? null, ...readied].filter((time): time is IsoTime => time !== null).toSorted().at(-1);
  if (actedAt === undefined) {
    return false;
  }
  if (input.events.some((event) => isPeoplesEvent(pr, viewer, event) && event.at >= actedAt)) {
    return false;
  }
  return sawPeopleBefore(input, actedAt, [input.lastReadAt, input.handledAt]);
}

/**
 * Nothing asked (2026-09-28): a merged or closed PR once its merge without
 * the viewer's review is seen (or the glance says not theirs) and no
 * person's ask after the merge waits (`mergedPrAsk`); an open PR
 * only when approved by the viewer, or handled (marked read, or acted on
 * after reading everything a person said: `expectedActedAfterSeeing`) with
 * no review still owed, and in both cases not the viewer's move. Without a
 * viewer, approved in the app or marked read is enough.
 */
export function expectedNothingAsked(input: Omit<TurnInput, 'viewer'> & { viewer: Viewer | null; lastReadAt: IsoTime | null }): boolean {
  const { pr, viewer, userState } = input;
  if (pr.state !== 'OPEN') {
    if (viewer !== null && mergedPrAsk(pr, input.events, viewer) !== null) {
      return false;
    }
    return input.notYours || !input.events.some(isUnseenMergeWithoutViewer);
  }
  const notYourMove = () => viewer === null || expectedTurn({ ...input, viewer }).kind !== 'you';
  if (viewerApproved(pr, viewer, userState)) {
    return notYourMove();
  }
  const handledAt = userState?.handledAt ?? null;
  if (viewer === null) {
    return handledAt !== null;
  }
  if (handledAt === null && !expectedActedAfterSeeing({ pr, events: input.events, viewer, lastReadAt: input.lastReadAt, handledAt })) {
    return false;
  }
  return !reviewStillOwed(pr, viewer, userState, input.notYours) && notYourMove();
}

/**
 * Held open by the viewer's change request (2026-10-12): an open PR whose
 * viewer's newest verdict asks for changes and that they have not approved
 * since. Whatever the glance says.
 */
export function expectedChangeRequestHold(input: { pr: Pr; viewer: Viewer | null; userState: UserPrState | null }): boolean {
  const { pr, viewer } = input;
  return viewer !== null && pr.state === 'OPEN' && viewerAskedForChanges(pr, viewer) && !viewerApproved(pr, viewer, input.userState);
}

/** Done: nothing asked (`expectedNothingAsked`) and not held open by the viewer's change request. */
export function expectedDone(input: Omit<TurnInput, 'viewer'> & { viewer: Viewer | null; lastReadAt: IsoTime | null }): boolean {
  return !expectedChangeRequestHold(input) && expectedNothingAsked(input);
}

// ---------------------------------------------------------------------------
// For whom
// ---------------------------------------------------------------------------

/**
 * Which of the viewer's teams a team chip names, home teams first at each
 * step: the team whose pending request decides, a team asked in the
 * timeline, a team mentioned, else their first team. Null without teams.
 */
function chipTeam(pr: Pr, viewer: Viewer): string | null {
  const homeFirst = [...viewer.teams.filter((team) => isHomeTeam(viewer, team)), ...viewer.teams.filter((team) => isRoutingTeam(viewer, team))];
  const pending = pendingRequestTeam(pr, viewer);
  if (pending !== null) {
    return pending;
  }
  const asked = pr.timeline.flatMap((item) => (item.kind === 'review_requested' && item.subject !== null ? [item.subject] : []));
  const timelineTeam = homeFirst.find((team) => asked.some((subject) => sameLogin(subject, team)));
  if (timelineTeam !== undefined) {
    return timelineTeam;
  }
  const mentioned = [pr.body, ...pr.comments.map((comment) => comment.body)].flatMap((body) => viewerTeamsMentioned(body, viewer));
  const mentionedTeam = homeFirst.find((team) => mentioned.some((subject) => sameLogin(subject, team)));
  return mentionedTeam ?? homeFirst[0] ?? null;
}

/**
 * A routed team request GitHub needs answered to merge (DESIGN "Picked,
 * pulled in or routed", 2026-12-01): the base branch requires code owner
 * review and the team the request is for (the chip's) was asked as code owner.
 */
function hardCodeOwnerAsk(pr: Pr, viewer: Viewer): boolean {
  if (pr.baseRequiresCodeOwnerReview !== true || pendingRequest(pr, viewer) !== 'team') {
    return false;
  }
  const team = pendingRequestTeam(pr, viewer);
  return team !== null && (pr.codeOwnerReviewers ?? []).some((name) => sameLogin(name, team));
}

/**
 * The for-whom chip of one PR (DESIGN "Tile faces", "Team roles"): "Your
 * PR" on one the viewer owns or was notified about as its author; "For
 * you" when the owner answered their changes, a home team request on a
 * teammate's PR is theirs, or the code aims at them (RV, @, AS); a team
 * chip for RT and @T, sea for a home team and neutral for a routing team;
 * else none.
 */
export function expectedForWhom(why: WhyCode, pr: Pr, viewer: Viewer): ForWhom {
  if (why === 'AU' || viewerOwns(pr, viewer)) {
    return { kind: 'own' };
  }
  if (changesAnswer(pr, viewer) !== null || pendingRequest(pr, viewer) === 'team_for_you') {
    return { kind: 'you' };
  }
  if (why === 'RV' || why === '@' || why === 'AS') {
    return { kind: 'you' };
  }
  if (why !== 'RT' && why !== '@T') {
    return { kind: 'none' };
  }
  const team = chipTeam(pr, viewer);
  if (team === null) {
    return { kind: 'team', team: 'your team' };
  }
  const slug = team.split('/').pop()!;
  const kind = isRoutingTeam(viewer, team) ? 'routing' : 'team';
  return hardCodeOwnerAsk(pr, viewer) ? { kind, team: slug, codeOwners: true } : { kind, team: slug };
}

/** The tile's chip: the most aimed of its PRs' chips (you, a home team, a routing team, own), a CODEOWNERS one first on a tie, else the first. */
export function expectedTileForWhom(chips: ForWhom[]): ForWhom {
  const order: ForWhom['kind'][] = ['you', 'team', 'routing', 'own'];
  for (const kind of order) {
    const ofKind = chips.filter((candidate) => candidate.kind === kind);
    const chip = ofKind.find((candidate) => 'codeOwners' in candidate && candidate.codeOwners === true) ?? ofKind[0];
    if (chip) {
      return chip;
    }
  }
  return { kind: 'none' };
}

// ---------------------------------------------------------------------------
// Snoozes
// ---------------------------------------------------------------------------

/** Kinds that end a "someone replies" snooze: any person's comment or review, except an answer to a bot in its thread. */
const REPLY_KINDS: readonly EventKind[] = [...SPEC_ADDRESSED_KINDS, 'comment', 'review_approved', 'review_changes_requested', 'review_commented'];

/** Made loud by an override, the agent's or the user's. The app's Look closer event is never raised. */
function isRaisedToLoud(event: PrEvent): boolean {
  return event.override?.loudness === 'loud' && event.kind !== 'look_closer';
}

/**
 * Someone asked the viewer in person (2026-10-05, what ends a mute): a
 * mention, question or reply to them, a comment edited to mention them, or a
 * review request naming them. Never automation, never the viewer.
 */
function asksViewerInPerson(pr: Pr, viewer: Viewer, event: PrEvent): boolean {
  if (isAutomationEvent(pr, viewer, event) || isViewerLogin(viewer, event.actor)) {
    return false;
  }
  if (SPEC_PERSONAL_ASK_KINDS.includes(event.kind) || editAsks(pr, viewer, event) === 'you') {
    return true;
  }
  const subject = event.kind === 'review_requested' ? requestSubjectOf(pr, event) : null;
  return subject !== null && sameLogin(subject, viewer.login);
}

/**
 * broken: unseen loud news after the start, from a person, or automation
 * the agent raised to loud (2026-09-30; the app's Look closer event never).
 * A mute never breaks: only its own condition ends it.
 * over: the PR merged or closed (every kind, 2026-09-30), or the condition
 * met. active otherwise.
 */
export function expectedSnoozePhase(input: { pr: Pr; events: PrEvent[]; viewer: Viewer; snooze: Snooze; now: IsoTime }): 'active' | 'broken' | 'over' {
  const { pr, events, viewer, snooze } = input;
  const after = events.filter((event) => event.at > snooze.since);
  const wakes = (event: PrEvent) =>
    event.seenAt === null && effectiveLoudnessOf(event) === 'loud' && (!isAutomationEvent(pr, viewer, event) || isRaisedToLoud(event));
  if (snooze.condition.kind !== 'muted' && after.some(wakes)) {
    return 'broken';
  }
  if (pr.state !== 'OPEN') {
    return 'over';
  }
  const condition = snooze.condition;
  switch (condition.kind) {
    case 'someone_replies':
      // Bot talk answers nobody (2026-10-06): chatter is the event's data, eventsMatchTheSnapshot checks it.
      return after.some((event) => REPLY_KINDS.includes(event.kind) && !event.chatter && !isBotThreadAnswer(pr, event) && !isAutomationEvent(pr, viewer, event) && !isViewerLogin(viewer, event.actor))
        ? 'over'
        : 'active';
    case 'new_push':
      return after.some((event) => SPEC_PUSH_KINDS.includes(event.kind)) ? 'over' : 'active';
    case 'until_time':
      return input.now >= condition.until ? 'over' : 'active';
    case 'muted':
      return after.some((event) => asksViewerInPerson(pr, viewer, event)) ? 'over' : 'active';
  }
}

// ---------------------------------------------------------------------------
// Pings
// ---------------------------------------------------------------------------

/**
 * Loud and about the viewer in person: on an open draft only a personal ask
 * (a comment edited to mention them too); else any ask (an edit that now
 * mentions them or a home team too), and on an open PR a review request, a push after their
 * approval, the author's answer to their changes, or a changes request on
 * their own PR.
 */
export function isAimedAtViewer(pr: Pr, viewer: Viewer, event: PrEvent): boolean {
  if (effectiveLoudnessOf(event) !== 'loud') {
    return false;
  }
  const edit = editAsks(pr, viewer, event);
  if (pr.isDraft && pr.state === 'OPEN') {
    return SPEC_PERSONAL_ASK_KINDS.includes(event.kind) || edit === 'you';
  }
  if (SPEC_ADDRESSED_KINDS.includes(event.kind) || edit !== null) {
    return true;
  }
  if (pr.state !== 'OPEN') {
    return false;
  }
  if (answersChanges(pr, viewer, event)) {
    return true;
  }
  if (event.kind === 'review_requested' || event.kind === 'commits_after_approval') {
    return true;
  }
  return event.kind === 'review_changes_requested' && viewerOwns(pr, viewer);
}

/** A request for one of the viewer's teams (not the viewer) that is routed: a routing team's, or a home team's on a PR from outside the team. */
export function isRoutedRequest(pr: Pr, viewer: Viewer, event: PrEvent): boolean {
  if (event.kind !== 'review_requested') {
    return false;
  }
  const subject = requestSubjectOf(pr, event);
  return subject !== null && !sameLogin(subject, viewer.login) && isRoutedTeam(pr, viewer, subject);
}

export interface ExpectedPing {
  class: PingRuleClass;
  eventId: string | null;
  /** The table row's own reason, else the event's (override first). */
  reason: string;
}

/**
 * The ping class of a PR's new events, most aimed first (DESIGN "Live poll
 * and Mac pings"): nothing new, a quiet repo, a snoozed tile, only
 * automation at its rule's loudness, aimed at the viewer (routed team requests wait for Look
 * closer), loud, quiet, muted. Within a class the newest event.
 */
export function expectedPing(input: { pr: Pr; events: PrEvent[]; viewer: Viewer; quietRepo: boolean; snoozed: boolean }): ExpectedPing {
  const { pr, viewer } = input;
  const newestFirst = input.events.toSorted((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  const about = (pingClass: PingRuleClass, event: PrEvent, reason?: string): ExpectedPing => ({
    class: pingClass,
    eventId: event.id,
    reason: reason ?? event.override?.reason ?? event.ruleReason,
  });
  const newest = newestFirst[0];
  if (newest === undefined) {
    return { class: 'quiet', eventId: null, reason: 'no new events' };
  }
  if (input.quietRepo) {
    return about('quiet_repo', newest, 'quiet repo (let it go stale)');
  }
  if (input.snoozed) {
    return about('snoozed', newest, 'tile snoozed');
  }
  // Automation raised to loud counts like a person's loud event (2026-09-30).
  if (newestFirst.every((event) => isAutomationEvent(pr, viewer, event) && !isRaisedToLoud(event))) {
    return about('bot', newest);
  }
  const aimed = newestFirst.filter((event) => isAimedAtViewer(pr, viewer, event));
  const addressed = aimed.find((event) => !isRoutedRequest(pr, viewer, event));
  if (addressed) {
    return about('addressed', addressed);
  }
  if (aimed[0]) {
    return about('routed', aimed[0], 'review routed to your team: pings when the glance says Look closer');
  }
  const loud = newestFirst.find((event) => effectiveLoudnessOf(event) === 'loud');
  if (loud) {
    return about('not_addressed', loud);
  }
  const quiet = newestFirst.find((event) => effectiveLoudnessOf(event) === 'quiet');
  return quiet ? about('quiet', quiet) : about('muted', newest);
}

/** "acme/app#12" -> "app#12". */
function shortKey(key: PrKey): string {
  return key.slice(key.indexOf('/') + 1);
}

const HEADLINES: Partial<Record<EventKind, string>> = {
  mention: 'mentioned you',
  team_mention: 'mentioned your team',
  question_to_user: 'asked you something',
  reply_to_user: 'replied to you',
  review_changes_requested: 'requested changes',
  comment_edited: 'edited a comment',
};

/** What the ping says about an event when the agent does not write it: who did what, then the PR. */
function pingHeadline(pr: Pr, event: PrEvent): string {
  const who = `@${event.actor}`;
  if (event.ruleReason === 'addressed your changes') {
    return `${who} addressed your changes`;
  }
  if (event.kind === 'review_requested') {
    // A bot's request says what it asks, not which bot clicked it.
    const subject = requestSubjectOf(pr, event);
    if (!event.isBot) {
      return `${who} asked for your review`;
    }
    return subject !== null && subject.includes('/') ? `Review requested for ${subject.split('/').pop()}` : 'Review requested from you';
  }
  if (event.kind === 'commits_after_approval') {
    return 'New commits after your approval';
  }
  const headline = HEADLINES[event.kind];
  return headline ? `${who} ${headline}` : `${who}: ${event.kind.replaceAll('_', ' ')}`;
}

/** The ping's fallback text: headline and PR, then the PR title and the event's line (both short on these boards). */
export function expectedPingText(pr: Pr, event: PrEvent): { title: string; body: string } {
  return { title: `${pingHeadline(pr, event)} · ${shortKey(pr.key)}`, body: `${pr.title}\n${event.summary}` };
}

// ---------------------------------------------------------------------------
// Look closer pings
// ---------------------------------------------------------------------------

/** "acme/team-platform" -> "team-platform". */
function slug(team: string): string {
  return team.split('/').pop()!.toLowerCase();
}

/**
 * A routed team request pings once when the glance says Look closer: an
 * open non-draft PR with a routed request pending (a routing team's on
 * anyone else's PR, a home team's on a PR from outside the team), the head not reviewed, no snooze, and not for the same request
 * again (the newest timeline request for that team, else `pending:<team>`).
 */
export function expectedLookCloser(input: {
  pr: Pr;
  viewer: Viewer;
  verdict: Verdict | null;
  userState: UserPrState | null;
  snoozed: boolean;
  pingedRequestId: string | null;
}): LookCloserPing {
  const { pr, viewer } = input;
  if (input.verdict !== 'LOOK_CLOSER') {
    return { kind: 'skip', why: 'not_look_closer' };
  }
  const team = pr.state === 'OPEN' && !pr.isDraft ? pr.reviewerTeams.find((subject) => isRoutedTeam(pr, viewer, subject)) : undefined;
  if (team === undefined) {
    return { kind: 'skip', why: 'no_routed_request' };
  }
  if (viewerReviewedHead(pr, viewer, input.userState)) {
    return { kind: 'skip', why: 'reviewed' };
  }
  if (input.snoozed) {
    return { kind: 'skip', why: 'snoozed' };
  }
  const requests = pr.timeline.filter((item) => item.kind === 'review_requested' && item.subject !== null && slug(item.subject) === slug(team));
  const requestId = requests.toSorted((a, b) => a.at.localeCompare(b.at)).at(-1)?.id ?? `pending:${team}`;
  if (input.pingedRequestId === requestId) {
    return { kind: 'skip', why: 'already_pinged' };
  }
  return { kind: 'ping', team, requestId };
}

/** The Look closer ping's text: team and PR, then the PR title and the first sentence of the glance's for-you line. */
export function expectedLookCloserText(pr: Pr, team: string, firstSentence: string): { title: string; body: string } {
  return { title: `Look closer: review for ${slug(team)} · ${shortKey(pr.key)}`, body: `${pr.title}\n${firstSentence}` };
}

// ---------------------------------------------------------------------------
// Quiet reads
// ---------------------------------------------------------------------------

/**
 * A snapshot cut off at the query's caps still holds everything since
 * `since` (null: from the start) when it carries the raw cap evidence and
 * every list that hit its cap was paged to its end, or keeps the newest N
 * (reviews, comments, commits, timeline) with its oldest item at or before
 * `since`. A review thread list or a thread's comments at their cap vouch
 * only when paged to the end (a reply there can come at any time); no
 * evidence never vouches.
 */
export function cutSnapshotHoldsSince(pr: Pr, since: IsoTime | null): boolean {
  if (pr.capHits === undefined) {
    return false;
  }
  const newestN = ['reviews', 'comments', 'commits', 'timeline'];
  return pr.capHits.every((hit) => hit.complete === true || (since !== null && newestN.includes(hit.list) && hit.oldestAt !== null && hit.oldestAt <= since));
}

/** The snapshot vouches for the thread: fetched at or after the thread's last update, and complete, or cut off only before `since`. */
export function snapshotIsFresh(thread: NotificationThread, prFetchedAt: IsoTime | null, truncated: boolean, pr: Pr | null = null, since: IsoTime | null = null): boolean {
  if (truncated && !(pr !== null && cutSnapshotHoldsSince(pr, since))) {
    return false;
  }
  return prFetchedAt !== null && prFetchedAt >= thread.updatedAt;
}

export interface QuietReadSpecInput {
  thread: NotificationThread;
  pr: Pr;
  events: PrEvent[];
  viewer: Viewer;
  userState: UserPrState | null;
  /** The PR's glance says NOT_YOURS. */
  notYours: boolean;
  prFetchedAt: IsoTime | null;
}

/**
 * The viewer's move now, one that asks something (not merging their
 * approved PR), and it was not at `since`: no move then, or
 * another kind of move, on the snapshot as it stood then
 * (`specSnapshotAt`, the events up to then). A move that stood before does
 * not keep a thread unread (2026-09-30).
 */
export function expectedNewMove(input: Pick<QuietReadSpecInput, 'pr' | 'events' | 'viewer' | 'userState' | 'notYours'>, since: IsoTime): boolean {
  const now = expectedTurn({ pr: input.pr, events: input.events, viewer: input.viewer, userState: input.userState, notYours: input.notYours });
  if (now.kind !== 'you' || now.move === 'merge') {
    return false;
  }
  const then = expectedTurn({
    pr: specSnapshotAt(input.pr, since),
    events: input.events.filter((event) => event.at <= since),
    viewer: input.viewer,
    userState: specUserStateAt(input.userState, since),
    notYours: input.notYours,
  });
  return then.kind !== 'you' || then.move !== now.move;
}

/**
 * `expectedNewMove` for the quiet reads: on the viewer's own PR a bot's
 * changes request is left out, so a move only bots made keeps nothing
 * unread (2026-11-30). A deleted account ('') counts as a person.
 */
export function expectedNewMoveFromPeople(input: Pick<QuietReadSpecInput, 'pr' | 'events' | 'viewer' | 'userState' | 'notYours'>, since: IsoTime): boolean {
  if (!viewerOwns(input.pr, input.viewer)) {
    return expectedNewMove(input, since);
  }
  const reviews = input.pr.reviews.filter((review) => !(review.state === 'CHANGES_REQUESTED' && review.author !== '' && isAutomationLogin(review.author)));
  return expectedNewMove({ ...input, pr: { ...input.pr, reviews } }, since);
}

function othersEvents(input: Pick<QuietReadSpecInput, 'events' | 'viewer'>): PrEvent[] {
  return input.events.filter((event) => !isViewerLogin(input.viewer, event.actor));
}

/** Loud as the agent or user left it, and not seen. */
function isUnseenLoudEvent(event: PrEvent): boolean {
  return event.seenAt === null && effectiveLoudnessOf(event) === 'loud';
}

/** Who acted, in order of first appearance, "GitHub" for actor-less events. */
function actorNames(events: PrEvent[]): string[] {
  return [...new Set(events.map((event) => (event.actor === '' ? 'GitHub' : event.actor)))];
}

/**
 * "Handled quietly", bots only (DESIGN): a thread the viewer had read that
 * turned unread only because of automation, on a fresh complete snapshot,
 * no unseen merge without their
 * review, no unseen loud news on the PR, no move of theirs new since the
 * read. A thread never read counts only on the viewer's own PR, from its
 * start: the whole snapshot must vouch, and a move is new when it was not
 * there when the PR was opened (2026-11-30). Whether the tile
 * is unread never matters: its thread is unread, so it always is. Liveness
 * too: all of that holds, so it marks.
 */
export function expectedQuietRead(input: QuietReadSpecInput): QuietReadCheck {
  const { thread, pr, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  const readAt = thread.lastReadAt;
  if (readAt === null && !viewerOwns(pr, viewer)) {
    return { kind: 'skip', why: 'never_read' };
  }
  if (!snapshotIsFresh(thread, input.prFetchedAt, pr.truncated === true, pr, readAt)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  const since = othersEvents(input).filter((event) => readAt === null || event.at > readAt);
  if (since.length === 0 || !since.every((event) => isQuietReadAutomation(pr, viewer, event))) {
    return { kind: 'skip', why: 'human_activity' };
  }
  if (input.events.some(isUnseenMergeWithoutViewer)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (input.events.some(isUnseenLoudEvent)) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  if (expectedNewMoveFromPeople(input, readAt ?? pr.createdAt)) {
    return { kind: 'skip', why: 'your_move' };
  }
  return { kind: 'mark', bots: actorNames(since), neverRead: readAt === null };
}

const TOUCH_REASONS: Partial<Record<SpecTouchKind, 'approved' | 'changes_requested' | 'reviewed' | 'replied'>> = {
  approval: 'approved',
  changes_request: 'changes_requested',
  review: 'reviewed',
  comment: 'replied',
};

/**
 * "You already dealt with it": the viewer reviewed or commented after every
 * unread event, having read every person's event before it (a read between
 * the event and the touch, 2026-09-30) (bots after it are fine), on a
 * fresh complete snapshot, no unseen merge without their review after the
 * touch, no unseen loud news on the PR.
 */
export function expectedTouchedRead(input: QuietReadSpecInput): TouchedReadCheck {
  const { thread, pr, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  const touch = newestTouch(pr, viewer, READING_TOUCHES);
  if (!snapshotIsFresh(thread, input.prFetchedAt, pr.truncated === true, pr, touch?.at ?? null)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  if (touch === null) {
    return { kind: 'skip', why: 'no_touch' };
  }
  const readAt = thread.lastReadAt;
  const unread = othersEvents(input).filter((event) => readAt === null || event.at > readAt);
  if (unread.length === 0) {
    return { kind: 'skip', why: 'nothing_known' };
  }
  if (!sawPeopleBefore(input, touch.at, [readAt, input.userState?.handledAt ?? null])) {
    return { kind: 'skip', why: 'acted_without_seeing' };
  }
  const late = unread.filter((event) => event.at > touch.at);
  if (!late.every((event) => isQuietReadAutomation(pr, viewer, event))) {
    return { kind: 'skip', why: 'activity_after' };
  }
  if (input.events.some((event) => isUnseenMergeWithoutViewer(event) && event.at > touch.at)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (input.events.some(isUnseenLoudEvent)) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  return { kind: 'mark', reason: TOUCH_REASONS[touch.kind]! };
}

/**
 * An ask of the viewer (DESIGN "GitHub unread is PostPile unread": never
 * clearable by itself): a mention, team mention (of a home team), question
 * or reply to them, a person's comment edit that now mentions them or a
 * home team, a review request naming them or their team (whoever
 * made it, except a bot asking their team on their own PR, 2026-11-30), a
 * merge without their review they have not seen. Whatever the agent made
 * of it.
 */
export function isAskEvent(pr: Pr, viewer: Viewer, event: PrEvent): boolean {
  if (event.kind === 'team_mention') {
    // A mention of only routing teams is FYI (DESIGN "Team roles").
    const body = pr.comments.find((comment) => comment.id === event.sourceId)?.body ?? '';
    return !mentionsOnlyRoutingTeams(body, viewer);
  }
  if (SPEC_ADDRESSED_KINDS.includes(event.kind)) {
    return true;
  }
  if (event.kind === 'comment_edited') {
    return editAsks(pr, viewer, event) !== null;
  }
  if (event.kind === 'review_requested') {
    return asksViewer(viewer, requestSubjectOf(pr, event)) && !isBotTeamRequestOnOwnPr(pr, viewer, event);
  }
  return isUnseenMergeWithoutViewer(event);
}

/** The newer of GitHub's read time and the viewer's last review or comment; null when neither exists. */
export function lastLooked(thread: NotificationThread, pr: Pr, viewer: Viewer): IsoTime | null {
  const touch = newestTouch(pr, viewer, READING_TOUCHES);
  const times = [thread.lastReadAt, touch?.at ?? null].filter((time): time is IsoTime => time !== null);
  return times.toSorted().at(-1) ?? null;
}

/**
 * A person's activity that needs nothing from the viewer: the agent (or the
 * user) left it below loud, or it is bot talk nobody judged (2026-10-06: a
 * "fixed" to a bot, "@codex review", an empty reply review). Chatter is the
 * event's data here; eventsMatchTheSnapshot checks it against the recipe.
 */
function needsNothingFromViewer(event: PrEvent): boolean {
  if (event.override !== null) {
    return event.override.loudness !== 'loud';
  }
  return event.chatter;
}

/**
 * "GitHub unread is PostPile unread" (2026-09-30): everything by someone
 * else since the viewer last looked is automation, bot talk or a person's
 * activity the events agent (or the user) left below loud, with no ask among it and
 * no loud news; at least one person, else the bot-only and acted-after
 * rules decide. Plus the safety checks: fresh complete snapshot, no unseen merge without their
 * review, no move of theirs new since they last looked. Liveness too: all of that holds, so it marks.
 */
export function expectedJudgedRead(input: QuietReadSpecInput): JudgedReadCheck {
  const { thread, pr, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  const since = lastLooked(thread, pr, viewer);
  if (!snapshotIsFresh(thread, input.prFetchedAt, pr.truncated === true, pr, since)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  if (since === null) {
    return { kind: 'skip', why: 'never_looked' };
  }
  const after = othersEvents(input).filter((event) => event.at > since);
  if (after.length === 0) {
    return { kind: 'skip', why: 'nothing_known' };
  }
  if (after.some((event) => isAskEvent(pr, viewer, event))) {
    return { kind: 'skip', why: 'asks_you' };
  }
  if (input.events.some(isUnseenLoudEvent) || after.some((event) => effectiveLoudnessOf(event) === 'loud')) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  const people = after.filter((event) => !isQuietReadAutomation(pr, viewer, event));
  if (people.length === 0) {
    return { kind: 'skip', why: 'no_people' };
  }
  if (!people.every(needsNothingFromViewer)) {
    return { kind: 'skip', why: 'not_judged' };
  }
  if (input.events.some(isUnseenMergeWithoutViewer)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (expectedNewMoveFromPeople(input, since)) {
    return { kind: 'skip', why: 'your_move' };
  }
  return { kind: 'mark', actors: actorNames(after) };
}

/**
 * "Handled quietly" › Review requests that no longer stand (2026-10-02): a
 * thread GitHub has unread, never read, there for a review request, whose
 * request no longer stands: nothing pending for the viewer or any of their
 * teams, or only a team request someone took. Since the newest request of
 * the viewer or their team: something by someone else, every person's
 * activity left below loud by the agent, nothing loud; no ask of theirs
 * besides the requests since then or unseen; no unseen loud news besides
 * the requests; plus the safety checks: fresh complete snapshot, no
 * unseen merge without their review, no move of theirs new since the
 * request. Liveness too: all of that holds, so it marks.
 */
export function expectedRequestGoneRead(input: QuietReadSpecInput): RequestGoneReadCheck {
  const { thread, pr, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  if (thread.lastReadAt !== null) {
    return { kind: 'skip', why: 'was_read' };
  }
  if (thread.reason !== 'review_requested') {
    return { kind: 'skip', why: 'not_requested' };
  }
  const requestAt = latestViewerRequestAt(pr, viewer, input.events);
  if (!snapshotIsFresh(thread, input.prFetchedAt, pr.truncated === true, pr, requestAt)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  if (requestAt === null) {
    return { kind: 'skip', why: 'no_request' };
  }
  const pending = pendingRequest(pr, viewer);
  const takenSinceRequest = pending === 'team_taken' && teamTakers(pr, viewer, requestAt).length > 0;
  if (pending !== null && !takenSinceRequest) {
    return { kind: 'skip', why: 'request_stands' };
  }
  const others = othersEvents(input);
  const after = others.filter((event) => event.at > requestAt);
  if (after.length === 0) {
    return { kind: 'skip', why: 'nothing_known' };
  }
  const isRequest = (event: PrEvent) => isViewerRequestEvent(pr, viewer, event);
  if (others.some((event) => !isRequest(event) && (event.at > requestAt || event.seenAt === null) && isAskEvent(pr, viewer, event))) {
    return { kind: 'skip', why: 'asks_you' };
  }
  const unseenLoud = input.events.some((event) => isUnseenLoudEvent(event) && !isRequest(event));
  if (unseenLoud || after.some((event) => effectiveLoudnessOf(event) === 'loud')) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  const people = after.filter((event) => !isQuietReadAutomation(pr, viewer, event));
  if (!people.every(needsNothingFromViewer)) {
    return { kind: 'skip', why: 'not_judged' };
  }
  if (input.events.some(isUnseenMergeWithoutViewer)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (expectedNewMoveFromPeople(input, requestAt)) {
    return { kind: 'skip', why: 'your_move' };
  }
  return { kind: 'mark', actors: actorNames(after) };
}

/**
 * Opening a PR in PostPile reads it only where that hides nothing: it has
 * a thread and a tile, no tile holding it is snoozed, a mark-read leaves
 * nothing asked of the viewer (done, or held open by their change
 * request); an unread thread also needs a snapshot fetched at or after its
 * last update that our caps cut nothing from since the read.
 */
export function expectedOpenedRead(input: { thread: NotificationThread | null; prFetchedAt: IsoTime | null; pr: Pr | null; tilesSnoozed: boolean[]; nothingAskedAfterRead: boolean }): OpenedReadCheck {
  if (input.thread === null) {
    return { kind: 'skip', why: 'no_thread' };
  }
  if (input.tilesSnoozed.length === 0) {
    return { kind: 'skip', why: 'no_tile' };
  }
  if (input.tilesSnoozed.some((snoozed) => snoozed)) {
    return { kind: 'skip', why: 'snoozed' };
  }
  if (!input.nothingAskedAfterRead) {
    return { kind: 'skip', why: 'asks_you' };
  }
  if (!input.thread.unread) {
    return { kind: 'handle' };
  }
  // Cut by GitHub's count alone (no cap hit), the detail pane missed nothing; cut by our caps, only when what fell off is older than the read.
  const cutByCaps = input.pr?.truncated === true && input.pr.capHits?.length !== 0;
  return snapshotIsFresh(input.thread, input.prFetchedAt, cutByCaps, input.pr, input.thread.lastReadAt) ? { kind: 'mark' } : { kind: 'skip', why: 'stale_snapshot' };
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export interface ExpectedReadPlan {
  seenAt: IsoTime;
  handledAt: IsoTime;
  handleKeys: PrKey[];
  eventIds: string[];
  handledKeys: PrKey[];
}

/**
 * One read (DESIGN "Reading a PR is one planner"): every unseen event of the
 * scope turns seen, up to the cause's cutoff (GitHub's read time, the click
 * of a pending read); the button, opening and a completed pending read
 * handle the scope's tracked PRs (an earlier handled time stays); GitHub's
 * and quiet reads stamp their own read time.
 */
export function expectedReadPlan(input: { scope: ReadScope; cause: ReadCause; events: ReadonlyMap<PrKey, PrEvent[]>; userStates: ReadonlyMap<PrKey, UserPrState>; at: IsoTime }): ExpectedReadPlan {
  const { cause } = input;
  let cutoff: IsoTime | null = null;
  if (cause.kind === 'pending_completion') {
    cutoff = cause.clickedAt;
  }
  if (cause.kind === 'read_on_github' || cause.kind === 'quiet') {
    cutoff = cause.readAt;
  }
  const handles = cause.kind === 'button' || cause.kind === 'opened' || cause.kind === 'pending_completion';
  const eventIds = input.scope.prKeys.flatMap((key) =>
    (input.events.get(key) ?? []).filter((event) => event.seenAt === null && (cutoff === null || event.at <= cutoff)).map((event) => event.id),
  );
  const handleKeys = handles ? input.scope.handleKeys.filter((key) => input.scope.prKeys.includes(key)) : [];
  const stampsReadTime = cause.kind === 'read_on_github' || cause.kind === 'quiet';
  return {
    seenAt: stampsReadTime ? cutoff! : input.at,
    handledAt: input.at,
    handleKeys,
    eventIds,
    handledKeys: handleKeys.filter((key) => !input.userStates.get(key)?.handledAt),
  };
}
