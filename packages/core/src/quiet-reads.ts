// "Handled quietly": a PR thread the user had read that turned unread again
// only because of bots (merge queue, review bots, deploys) or, since
// 2026-12-02, someone else's pushes (`isQuietForReads`). PostPile marks
// it read on GitHub by itself when nothing is asked of the user. A second
// reason: the user acted on the PR after every unread event ("You already
// dealt with it"); a third: everything since they last looked is automation
// or a person's activity the events agent judged as not needing them ("GitHub
// unread is PostPile unread"); a fourth, opening the PR in PostPile, is
// decided by the engine from the tile; a fifth: a review request the user
// never opened that no longer stands, with nothing since that needs them; a
// sixth: a merged PR whose glance after the merge found nothing to follow
// up; a seventh: a PR closed without merging (both 2026-12-02).
// Notifications that are not PRs (releases, issues) are marked read too.
// Rules only, no IO. DESIGN.md "Handled quietly", "You already dealt with
// it" and "GitHub unread is PostPile unread" have the reasons behind each
// rule.
//
// On the viewer's own PR only people keep a thread unread (2026-11-30): a
// never-read own PR clears when only bots acted on it, a bot's request for
// one of the viewer's teams is bot activity, and a bot's changes request is
// no new move of theirs. DESIGN.md "Handled quietly" › Own PRs: only people
// keep them unread.
//
// A thread unread on GitHub keeps its tile unread until one of these clears
// it, so none of them may look at whether the tile is unread (it always is).
// The safety check that stands in for that is `unseen_loud`: no unseen loud
// event on the PR.

import { isAutomation, isMadeByAutomation } from './bots.ts';
import type { NotificationLanding } from './debug-views.ts';
import { editMentionOf, isRoutingTeamMention } from './events.ts';
import { ADDRESSED_KINDS, PERSONAL_ASK_KINDS, PUSH_KINDS } from './kinds.ts';
import { isOwnEvent, lastTouch, READING_TOUCH_KINDS, type TouchKind } from './last-touch.ts';
import { effectiveLoudness, isUnseenLoud, isUnseenMergeWithoutReview } from './loudness.ts';
import { isViewerSubject } from './mentions.ts';
import { eventsAsOf, prAsOf, userStateAsOf } from './pr-as-of.ts';
import { isBotAuthor, isPrOwner } from './pr-owners.ts';
import { isTeamRequestOnOwnPr, reviewRequest, reviewRequestTarget, teamRequestTakenBy } from './review-request.ts';
import { sawEverythingBefore } from './saw-before-acting.ts';
import { snapshotCoversSince } from './snapshot-coverage.ts';
import type { EventKind, Glance, IsoTime, NotificationThread, Pr, PrEvent, PrKey, Review, UserPrState, Viewer } from './types.ts';
import { askAfterMerge, prWhoseTurn, unansweredAsk } from './whose-turn.ts';

/** How far back the "Handled quietly" view looks. */
export const HANDLED_QUIETLY_DAYS = 7;

/** Threads one run marks read at most; the rest wait for the next run. */
export const QUIET_READS_PER_RUN = 50;

/** Name shown for activity without an actor (GitHub itself; CI results had none until 0.21.0). */
export const NO_ACTOR_NAME = 'GitHub';

/**
 * Automation by the shared rule (`isAutomation`): a bot-made review request
 * that asks the viewer or their team is a person's ask, not bot activity.
 * Except on the viewer's own PR: a bot asking one of their teams there
 * (`isTeamRequestOnOwnPr`, an assigner bot when the PR goes ready) asks
 * nothing of them, so it is bot activity like loudness already says
 * (2026-11-30). A person's request stays a person's activity.
 */
function isAutomationOn(event: PrEvent, pr: Pr, viewer: Viewer): boolean {
  const target = reviewRequestTarget(event, pr);
  if (isMadeByAutomation(event) && isTeamRequestOnOwnPr(event.kind, target, pr, viewer)) {
    return true;
  }
  return isAutomation(event, target, viewer);
}

/**
 * What the quiet reads count like automation (2026-12-02): automation
 * (`isAutomationOn`), and a push by someone else (`PUSH_KINDS`). A push
 * never keeps a thread unread on its own. The pushes that matter come
 * through other checks: the author's first push after the viewer's changes
 * request is loud by rule (`unseen_loud`) and makes a new move ("addressed
 * your changes: re-review", `your_move`), and an approval GitHub dismissed
 * comes back as a review request (an ask). Callers leave the viewer's own
 * events out first. Owner: "I'm honestly not sure about pushes ever
 * qualifying." DESIGN.md "Handled quietly" › Pushes count like bots.
 */
export function isQuietForReads(event: PrEvent, pr: Pr, viewer: Viewer): boolean {
  return PUSH_KINDS.includes(event.kind) || isAutomationOn(event, pr, viewer);
}

/** The events by someone else after `since` (null: every event on the PR). The viewer's own events are left out. */
function othersSince(events: PrEvent[], since: IsoTime | null, viewer: Viewer): PrEvent[] {
  return events.filter((event) => (since === null || event.at > since) && !isOwnEvent(event, viewer));
}

/**
 * The events by someone else after the thread's last read (null: never read,
 * every event on the PR), when every one of them is automation. The viewer's
 * own events (a review from the CLI) are not someone else's activity and are
 * left out. Null when a person took part, or when nothing by someone else
 * after the read is known (the thread turned unread for a reason the app
 * cannot see). A clicked Mark read's retry reads it this way: a push after
 * the click still keeps that thread unread.
 */
export function botOnlySinceRead(pr: Pr, events: PrEvent[], lastReadAt: IsoTime | null, viewer: Viewer): PrEvent[] | null {
  const since = othersSince(events, lastReadAt, viewer);
  if (since.length === 0 || !since.every((event) => isAutomationOn(event, pr, viewer))) {
    return null;
  }
  return since;
}

/** `botOnlySinceRead` for the quiet reads: pushes by someone else count like bots (`isQuietForReads`, 2026-12-02). */
export function botsOrPushesSinceRead(pr: Pr, events: PrEvent[], lastReadAt: IsoTime | null, viewer: Viewer): PrEvent[] | null {
  const since = othersSince(events, lastReadAt, viewer);
  if (since.length === 0 || !since.every((event) => isQuietForReads(event, pr, viewer))) {
    return null;
  }
  return since;
}

/** The bots behind the events, in order of first appearance, "GitHub" for actor-less ones. */
export function botNames(events: PrEvent[]): string[] {
  return [...new Set(events.map((event) => (event.actor === '' ? NO_ACTOR_NAME : event.actor)))];
}

/**
 * Why a thread is left alone:
 * - not_unread: GitHub has it read already
 * - never_read: the user never read it (no last_read_at) and does not own the PR, so it is not "back"
 *   because of bots; a never-read own PR is read from its start (2026-11-30)
 * - stale_snapshot: the stored PR snapshot is older than the thread's last update (a PR the
 *   sync left out at its cap, or whose fetch failed), or the query's caps cut it inside the
 *   unread interval (`snapshotCoversSince`), so a person's comment may be missing
 * - human_activity: a person did something besides pushing since the last read, or nothing known happened
 * - unseen_merge: a merge without the user's review they have not seen: only the merged rule (`mergedReadCheck`) clears one
 * - unseen_loud: the PR has unseen loud news (an automation event the agent raised, the app's Look closer)
 * - your_move: whose turn is the user's, and it was not before their last read (`isNewYourMove`)
 */
export type QuietSkip = 'not_unread' | 'never_read' | 'stale_snapshot' | 'human_activity' | 'unseen_merge' | 'unseen_loud' | 'your_move';

/** `neverRead`: the thread was never read, so the rule looked at everything on the user's own PR. */
export type QuietReadCheck = { kind: 'mark'; bots: string[]; neverRead: boolean } | { kind: 'skip'; why: QuietSkip };

export interface QuietReadInput {
  thread: NotificationThread;
  pr: Pr;
  events: PrEvent[];
  userState: UserPrState | null;
  viewer: Viewer;
  /** The PR's glance says NOT_YOURS; whose turn reads it the same way the tile does. */
  notYours: boolean;
  /** When the stored PR snapshot was fetched; null when unknown. */
  prFetchedAt: IsoTime | null;
}

/**
 * The stored events can only vouch for the unread interval from `since`
 * when the snapshot was fetched at or after the thread's last update, and
 * reaches back to `since` past the query's caps. A sync refreshes every
 * thread but may leave a PR out (its cap, a failed fetch): then the thread
 * can be fresher than the snapshot, and a person's comment missing from it.
 * A snapshot cut off at the caps covers only as far back as each capped
 * list reaches, or where paging completed the list (`snapshotCoversSince`;
 * since 2026-09-30, paging since 2026-10-02); before, it never did, and
 * threads on bot-heavy PRs could never clear.
 */
export function prCoversThread(input: Pick<QuietReadInput, 'thread' | 'pr' | 'prFetchedAt'>, since: IsoTime | null): boolean {
  if (!snapshotCoversSince(input.pr, since)) {
    return false;
  }
  return input.prFetchedAt !== null && input.prFetchedAt >= input.thread.updatedAt;
}

/**
 * Whose turn is the user's with a move that asks something of them (reply,
 * review, re-review, address changes; merging their approved PR asks
 * nothing), and it was not at `since` (the rule's boundary: the last read,
 * or the last look), worked out on the PR as it stood then (`prAsOf`). A
 * move someone made after it (a re-review request, a changes request)
 * keeps the thread unread; one that stood before it does not (2026-09-30).
 */
export function isNewYourMove(input: Pick<QuietReadInput, 'pr' | 'events' | 'userState' | 'viewer' | 'notYours'>, since: IsoTime): boolean {
  const { pr, events, viewer, notYours } = input;
  const now = prWhoseTurn({ pr, events, userState: input.userState, viewer, notYours });
  if (now.kind !== 'you' || now.move === 'merge') {
    return false;
  }
  const before = prWhoseTurn({ pr: prAsOf(pr, since), events: eventsAsOf(events, since), userState: userStateAsOf(input.userState, since), viewer, notYours });
  return before.kind !== 'you' || before.move !== now.move;
}

/** A bot's changes request (`isBotAuthor`: a deleted account stays a person). */
function isBotChangesRequest(review: Review): boolean {
  return review.state === 'CHANGES_REQUESTED' && isBotAuthor(review.author);
}

/**
 * `isNewYourMove` for the quiet reads: on the viewer's own PR a bot's
 * changes request (a security or review bot) is bot noise, so "address
 * changes" made only by bots does not keep the thread unread (2026-11-30).
 * Whose turn on the tile still shows it; only the read is left to the bots
 * rule. A person's changes request still blocks.
 */
export function isNewMoveFromPeople(input: Pick<QuietReadInput, 'pr' | 'events' | 'userState' | 'viewer' | 'notYours'>, since: IsoTime): boolean {
  const { pr, viewer } = input;
  if (!isPrOwner(pr, viewer.login)) {
    return isNewYourMove(input, since);
  }
  const withoutBotChanges = { ...pr, reviews: pr.reviews.filter((review) => !isBotChangesRequest(review)) };
  return isNewYourMove({ ...input, pr: withoutBotChanges }, since);
}

/**
 * Whether PostPile may mark this PR thread read on GitHub by itself, and if
 * not, the first reason why not. A never-read thread on the user's own PR
 * is read from the PR's start (2026-11-30): they wrote it, so with only
 * bots on it there is no read boundary to guess. The snapshot then has to
 * cover the whole PR (`snapshotCoversSince` from null), and a move counts
 * as new when it was not there when the PR was opened.
 */
export function quietReadCheck(input: QuietReadInput): QuietReadCheck {
  const { thread, pr, events, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  const since = thread.lastReadAt;
  if (since === null && !isPrOwner(pr, viewer.login)) {
    return { kind: 'skip', why: 'never_read' };
  }
  if (!prCoversThread(input, since)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  const botEvents = botsOrPushesSinceRead(pr, events, since, viewer);
  if (botEvents === null) {
    return { kind: 'skip', why: 'human_activity' };
  }
  if (events.some(isUnseenMergeWithoutReview)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (events.some(isUnseenLoud)) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  if (isNewMoveFromPeople(input, since ?? pr.createdAt)) {
    return { kind: 'skip', why: 'your_move' };
  }
  return { kind: 'mark', bots: botNames(botEvents), neverRead: since === null };
}

/**
 * Why PostPile marked a thread read by itself:
 * - bots: only bots and other people's pushes since the user's last read (pushes since 2026-12-02), or on their own PR they never read
 * - approved, changes_requested, reviewed, replied: the user acted on the PR after every unread event
 * - judged: since the user last looked only automation and people's activity the events agent judged as not needing them
 * - request_gone: a never-opened review request that no longer stands, and since it only automation and judged activity
 * - opened: the user opened the PR in PostPile while nothing was asked of them
 * - merged_safe: merged, and the glance after the merge found nothing to follow up
 * - closed: closed without merging
 */
export type QuietReason = 'bots' | TouchReason | 'judged' | 'request_gone' | 'opened' | 'merged_safe' | 'closed';

/** The "you acted after it" reasons, by the user's newest review or comment. */
export type TouchReason = 'approved' | 'changes_requested' | 'reviewed' | 'replied';

/**
 * Why a thread is left alone by the "you acted after it" reason:
 * - not_unread: GitHub has it read already
 * - stale_snapshot: the stored PR snapshot is older than the thread's last update, or cut off at the query's caps
 * - no_touch: the user never reviewed or commented on the PR (a push, merge or close does not count here)
 * - nothing_known: no event by someone else since the last read, so the thread is unread for a reason the app cannot see
 * - acted_without_seeing: a person's event before the touch that no read of the user's covers (`sawBeforeActing`):
 *   acting alone does not say they saw it (2026-09-30)
 * - activity_after: a person did something after the user's touch
 * - unseen_merge: a merge without the user's review came after their touch
 * - unseen_loud: the PR has unseen loud news
 */
export type TouchedSkip = 'not_unread' | 'stale_snapshot' | 'no_touch' | 'nothing_known' | 'acted_without_seeing' | 'activity_after' | 'unseen_merge' | 'unseen_loud';

export type TouchedReadCheck = { kind: 'mark'; reason: TouchReason } | { kind: 'skip'; why: TouchedSkip };

export type TouchedReadInput = Pick<QuietReadInput, 'thread' | 'pr' | 'events' | 'userState' | 'viewer' | 'prFetchedAt'>;

/** The reason a reading touch gives; READING_TOUCH_KINDS only, so anything else is a comment. */
function touchReason(kind: TouchKind): TouchReason {
  switch (kind) {
    case 'approval':
      return 'approved';
    case 'changes_request':
      return 'changes_requested';
    case 'review':
      return 'reviewed';
    default:
      return 'replied';
  }
}

/**
 * Whether PostPile may mark this PR thread read on GitHub because the user
 * reviewed or commented after every unread event (DESIGN.md "You already
 * dealt with it"). Unread means after `last_read_at`, or everything when the
 * thread was never read. Bots after the touch are fine as in the bot-only
 * rule (a bot's review on their own open PR included, 2026-10-01). Whose turn is not checked: the
 * mark-read changes nothing PostPile shows (the events before the touch are
 * seen already), so a move that is still theirs stays on the tile.
 */
export function touchedReadCheck(input: TouchedReadInput): TouchedReadCheck {
  const { thread, pr, events, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  const touch = lastTouch(pr, events, viewer, { kinds: READING_TOUCH_KINDS });
  if (!prCoversThread(input, touch?.at ?? null)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  if (touch === null) {
    return { kind: 'skip', why: 'no_touch' };
  }
  const lastReadAt = thread.lastReadAt;
  const unread = events.filter((event) => !isOwnEvent(event, viewer) && (lastReadAt === null || event.at > lastReadAt));
  if (unread.length === 0) {
    return { kind: 'skip', why: 'nothing_known' };
  }
  const reads = { lastReadAt, handledAt: input.userState?.handledAt ?? null };
  if (!sawEverythingBefore(events, touch.at, reads, pr, viewer)) {
    return { kind: 'skip', why: 'acted_without_seeing' };
  }
  const late = unread.filter((event) => event.at > touch.at);
  if (!late.every((event) => isQuietForReads(event, pr, viewer))) {
    return { kind: 'skip', why: 'activity_after' };
  }
  if (events.some((event) => isUnseenMergeWithoutReview(event) && event.at > touch.at)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (events.some(isUnseenLoud)) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  return { kind: 'mark', reason: touchReason(touch.kind) };
}

/** A review request event that names the viewer or one of their teams, whoever clicked it. */
function isRequestOfViewer(event: PrEvent, pr: Pr, viewer: Viewer): boolean {
  return event.kind === 'review_requested' && isViewerSubject(reviewRequestTarget(event, pr), viewer);
}

/**
 * An ask of the viewer, never cleared by PostPile itself: a mention, team
 * mention, question or reply to them, a person's comment edit that now
 * mentions them or a home team (`editMentionOf`), a review request of them
 * or their team (whoever clicked it, except a bot asking their team on their
 * own PR: `isAutomationOn`), a merge without their review they
 * have not seen. The agent lowering it does not change that: only the
 * viewer deals with an ask. A mention of only routing teams is FYI
 * (DESIGN.md "Team roles"), so it is not one: the agent judges it like
 * other quiet news.
 */
export function isAskOfViewer(event: PrEvent, pr: Pr, viewer: Viewer): boolean {
  if (ADDRESSED_KINDS.includes(event.kind)) {
    return !isRoutingTeamMention(event, pr, viewer);
  }
  if (event.kind === 'comment_edited') {
    return editMentionOf(event, pr, viewer) !== null;
  }
  if (event.kind === 'review_requested') {
    return isRequestOfViewer(event, pr, viewer) && !isAutomationOn(event, pr, viewer);
  }
  return isUnseenMergeWithoutReview(event);
}

/**
 * A person's activity the events agent (or the user) looked at and left
 * below loud: it needs nothing from the viewer. Without an override nobody
 * judged it yet.
 */
export function isJudgedQuiet(event: PrEvent): boolean {
  return event.override !== null && event.override.loudness !== 'loud';
}

/**
 * A person's activity that needs nothing from the viewer: the events agent
 * (or the user) looked at it and left it below loud, or it is bot talk
 * (`PrEvent.chatter`), which needs nobody's judgement: a "fixed" to a review
 * bot, "@codex review", GitHub's empty reply review (2026-10-06).
 */
function needsNothing(event: PrEvent): boolean {
  return isJudgedQuiet(event) || (event.chatter && event.override === null);
}

/**
 * A person's quiet event the judged rule waits on: someone else's, not
 * automation, not an ask, not bot talk (`PrEvent.chatter`), still at its
 * rule's loudness (no override) and unseen. On an unread thread the events
 * agent gets it (DESIGN.md "GitHub unread is PostPile unread"): left quiet
 * it becomes clearable, raised to loud it pings and keeps the thread unread.
 */
export function awaitsJudgement(event: PrEvent, pr: Pr, viewer: Viewer): boolean {
  if (event.override !== null || event.seenAt !== null || event.ruleLoudness !== 'quiet' || event.chatter) {
    return false;
  }
  return !isOwnEvent(event, viewer) && !isQuietForReads(event, pr, viewer) && !isAskOfViewer(event, pr, viewer);
}

/**
 * Where "since you last looked" starts for the judged rule: the newer of
 * GitHub's read time and the viewer's last review or comment. Null when they
 * never read the thread and never reviewed or commented.
 */
export function lastLookedAt(thread: NotificationThread, pr: Pr, events: PrEvent[], viewer: Viewer): IsoTime | null {
  const touch = lastTouch(pr, events, viewer, { kinds: READING_TOUCH_KINDS });
  const times = [thread.lastReadAt, touch?.at ?? null].filter((time): time is IsoTime => time !== null);
  return times.sort().at(-1) ?? null;
}

/**
 * Why a thread is left alone by the judged rule:
 * - not_unread: GitHub has it read already
 * - stale_snapshot: the stored PR snapshot is older than the thread's last update, or cut off at the query's caps
 * - never_looked: the user never read the thread and never reviewed or commented on the PR
 * - nothing_known: nothing by someone else since the user last looked
 * - asks_you: an ask of the user came since (`isAskOfViewer`)
 * - unseen_loud: loud news since, or unseen loud news on the PR
 * - no_people: only automation since: the bot-only and acted-after rules decide
 * - not_judged: a person's activity since that the events agent has not judged yet (bot talk needs no judgement)
 * - unseen_merge: a merge without the user's review they have not seen
 * - your_move: whose turn is the user's, and it was not when they last looked (`isNewYourMove`)
 */
export type JudgedSkip =
  | 'not_unread'
  | 'stale_snapshot'
  | 'never_looked'
  | 'nothing_known'
  | 'asks_you'
  | 'unseen_loud'
  | 'no_people'
  | 'not_judged'
  | 'unseen_merge'
  | 'your_move';

/** `actors`: everyone since the user last looked, in order of first appearance, "GitHub" for actor-less events. */
export type JudgedReadCheck = { kind: 'mark'; actors: string[] } | { kind: 'skip'; why: JudgedSkip };

/**
 * Whether PostPile may mark this PR thread read on GitHub because everything
 * since the user last looked (`lastLookedAt`) is automation, bot talk
 * (`PrEvent.chatter`) or a person's activity the events agent judged as not
 * needing them (`needsNothing`), with no ask among it
 * (DESIGN.md "GitHub unread is PostPile unread", 2026-09-30). The same
 * safety checks as the bot-only rule: fresh complete snapshot, no unseen
 * merge, no new move of theirs. Agent
 * NOT_YOURS, age, merged or closed, an old handled mark or approval are not
 * evidence here.
 */
export function judgedReadCheck(input: QuietReadInput): JudgedReadCheck {
  const { thread, pr, events, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  const since = lastLookedAt(thread, pr, events, viewer);
  if (!prCoversThread(input, since)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  if (since === null) {
    return { kind: 'skip', why: 'never_looked' };
  }
  const after = events.filter((event) => !isOwnEvent(event, viewer) && event.at > since);
  if (after.length === 0) {
    return { kind: 'skip', why: 'nothing_known' };
  }
  if (after.some((event) => isAskOfViewer(event, pr, viewer))) {
    return { kind: 'skip', why: 'asks_you' };
  }
  if (events.some(isUnseenLoud) || after.some((event) => effectiveLoudness(event) === 'loud')) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  const people = after.filter((event) => !isQuietForReads(event, pr, viewer));
  if (people.length === 0) {
    return { kind: 'skip', why: 'no_people' };
  }
  if (!people.every(needsNothing)) {
    return { kind: 'skip', why: 'not_judged' };
  }
  if (events.some(isUnseenMergeWithoutReview)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (isNewMoveFromPeople(input, since)) {
    return { kind: 'skip', why: 'your_move' };
  }
  return { kind: 'mark', actors: botNames(after) };
}

/**
 * Why a thread is left alone by the "review request no longer stands" rule:
 * - not_unread: GitHub has it read already
 * - was_read: the thread has a read time on GitHub: the other rules decide
 * - not_requested: GitHub's reason is not a review request (a mention, an assignment, ...)
 * - stale_snapshot: the stored PR snapshot is older than the thread's last update, or cut off at the query's caps
 * - no_request: no review request of the user or their teams among the events
 * - request_stands: a request of the user or one of their teams is still pending and nobody took it
 * - nothing_known: nothing by someone else since the request
 * - asks_you: an ask of the user came since the request, or one is unseen (`isAskOfViewer`)
 * - unseen_loud: loud news since the request, or unseen loud news on the PR besides the request itself
 * - not_judged: a person's activity since the request that the events agent has not judged quiet
 * - unseen_merge: a merge without the user's review they have not seen
 * - your_move: whose turn is the user's, and it was not at the request (`isNewYourMove`)
 */
export type RequestGoneSkip =
  | 'not_unread'
  | 'was_read'
  | 'not_requested'
  | 'stale_snapshot'
  | 'no_request'
  | 'request_stands'
  | 'nothing_known'
  | 'asks_you'
  | 'unseen_loud'
  | 'not_judged'
  | 'unseen_merge'
  | 'your_move';

/** `actors`: everyone since the request, in order of first appearance, "GitHub" for actor-less events. */
export type RequestGoneReadCheck = { kind: 'mark'; actors: string[] } | { kind: 'skip'; why: RequestGoneSkip };

/** When the newest review request of the viewer or one of their teams was made; null when there is none. */
function latestRequestOfViewer(pr: Pr, events: PrEvent[], viewer: Viewer): IsoTime | null {
  const times = events.filter((event) => isRequestOfViewer(event, pr, viewer)).map((event) => event.at);
  return times.toSorted().at(-1) ?? null;
}

/**
 * Whether PostPile may mark a never-opened review request thread read on
 * GitHub because the request no longer stands: nothing pending for the user
 * or any of their teams (removed, or answered by them or a teammate:
 * `reviewRequest` is null or team_taken), and everything by someone else
 * since the newest request of them or their team is automation or a
 * person's activity the events agent judged as not needing them, the same
 * standard as `judgedReadCheck` (DESIGN.md "Handled quietly" › Review
 * requests that no longer stand, 2026-10-02). The requests themselves are
 * what the rule reads, so their unseen loudness does not block it; any
 * other unseen loud news does. Other never-read threads stay with the user.
 */
export function requestGoneReadCheck(input: QuietReadInput): RequestGoneReadCheck {
  const { thread, pr, events, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  if (thread.lastReadAt !== null) {
    return { kind: 'skip', why: 'was_read' };
  }
  if (thread.reason !== 'review_requested') {
    return { kind: 'skip', why: 'not_requested' };
  }
  const requestAt = latestRequestOfViewer(pr, events, viewer);
  if (!prCoversThread(input, requestAt)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  if (requestAt === null) {
    return { kind: 'skip', why: 'no_request' };
  }
  const request = reviewRequest(pr, viewer);
  // A team asked again after a teammate's review stands: only a review after the newest request took it.
  const taken = request === 'team_taken' && teamRequestTakenBy(pr, viewer, requestAt).length > 0;
  if (request !== null && !taken) {
    return { kind: 'skip', why: 'request_stands' };
  }
  const others = events.filter((event) => !isOwnEvent(event, viewer));
  const after = others.filter((event) => event.at > requestAt);
  if (after.length === 0) {
    return { kind: 'skip', why: 'nothing_known' };
  }
  const isRequest = (event: PrEvent) => isRequestOfViewer(event, pr, viewer);
  if (others.some((event) => !isRequest(event) && (event.at > requestAt || event.seenAt === null) && isAskOfViewer(event, pr, viewer))) {
    return { kind: 'skip', why: 'asks_you' };
  }
  const unseenLoud = events.some((event) => isUnseenLoud(event) && !isRequest(event));
  if (unseenLoud || after.some((event) => effectiveLoudness(event) === 'loud')) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  const people = after.filter((event) => !isQuietForReads(event, pr, viewer));
  if (!people.every(needsNothing)) {
    return { kind: 'skip', why: 'not_judged' };
  }
  if (events.some(isUnseenMergeWithoutReview)) {
    return { kind: 'skip', why: 'unseen_merge' };
  }
  if (isNewMoveFromPeople(input, requestAt)) {
    return { kind: 'skip', why: 'your_move' };
  }
  return { kind: 'mark', actors: botNames(after) };
}

/** What the merged rule reads of the PR's stored glance. */
export type GlanceStamp = Pick<Glance, 'verdict' | 'createdAt' | 'judgedState'>;

export interface MergedReadInput extends QuietReadInput {
  /** The PR's stored glance, stale or not; null without one. */
  glance: GlanceStamp | null;
}

/**
 * Why a thread is left alone by the "merged, nothing to follow up" rule:
 * - not_unread: GitHub has it read already
 * - not_merged: the PR is open or closed without merging
 * - stale_snapshot: the stored PR snapshot is older than the thread's last update, or cut off at the query's caps
 * - no_glance: the PR has no glance
 * - pre_merge_glance: the glance did not judge the merged PR (it judged the open one, or did not record what it judged), so it answered "approve?", not "follow up?"
 * - look_closer: the glance after the merge says Look closer
 * - asked_after_merge: a person asked the user after the merge and waits for an answer (`askAfterMerge`)
 * - unseen_loud: unseen loud news on the PR besides the merge and the review requests of the user it settled
 * - not_judged: a person's activity besides the merge the events agent has not judged yet (`awaitsJudgement`)
 */
export type MergedSkip =
  | 'not_unread'
  | 'not_merged'
  | 'stale_snapshot'
  | 'no_glance'
  | 'pre_merge_glance'
  | 'look_closer'
  | 'asked_after_merge'
  | 'unseen_loud'
  | 'not_judged';

export type MergedReadCheck = { kind: 'mark' } | { kind: 'skip'; why: MergedSkip };

/** The merge itself: the glance after it is what the merged rule reads. */
function isMergeEvent(event: PrEvent): boolean {
  return event.kind === 'merged' || event.kind === 'merged_without_review';
}

/**
 * What the merged rule reads instead of counting it as loud news: the merge,
 * and a review request of the viewer or their team made before it (the
 * merge settled it, and asks nothing any more, like `requestGoneReadCheck`
 * reads requests that no longer stand).
 */
function settledByMerge(event: PrEvent, pr: Pr, viewer: Viewer, mergedAt: IsoTime): boolean {
  return isMergeEvent(event) || (isRequestOfViewer(event, pr, viewer) && event.at <= mergedAt);
}

/**
 * Whether PostPile may mark a merged PR's thread read on GitHub because its
 * glance, which judged the merged PR (`judgedState`), found nothing to
 * follow up (Looks safe or Not yours; DESIGN.md "Merged without your
 * review" rule 5, 2026-12-02). The only rule that clears an unseen merge
 * without the user's review. A glance that judged the open PR never
 * clears, even when stored after the merge (a run that started before
 * it): it answered whether to approve. One that did not record what it
 * judged (stored before 2026-12-02) never clears either. A person's ask after the merge, other unseen loud news (the
 * merge and the review requests it settled are not news here) and a
 * person's activity the events agent has not judged yet keep the thread
 * unread; the snapshot must cover the unread interval like every rule.
 */
export function mergedReadCheck(input: MergedReadInput): MergedReadCheck {
  const { thread, pr, events, viewer, glance } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  if (pr.state !== 'MERGED' || pr.mergedAt === null) {
    return { kind: 'skip', why: 'not_merged' };
  }
  if (!prCoversThread(input, thread.lastReadAt)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  if (glance === null) {
    return { kind: 'skip', why: 'no_glance' };
  }
  if (glance.judgedState !== 'MERGED') {
    return { kind: 'skip', why: 'pre_merge_glance' };
  }
  if (glance.verdict === 'LOOK_CLOSER') {
    return { kind: 'skip', why: 'look_closer' };
  }
  if (askAfterMerge(pr, events, viewer) !== null) {
    return { kind: 'skip', why: 'asked_after_merge' };
  }
  const mergedAt = pr.mergedAt;
  if (events.some((event) => isUnseenLoud(event) && !settledByMerge(event, pr, viewer, mergedAt))) {
    return { kind: 'skip', why: 'unseen_loud' };
  }
  if (events.some((event) => !isMergeEvent(event) && awaitsJudgement(event, pr, viewer))) {
    return { kind: 'skip', why: 'not_judged' };
  }
  return { kind: 'mark' };
}

/**
 * Why a thread is left alone by the "closed without merging" rule:
 * - not_unread: GitHub has it read already
 * - not_closed: the PR is open or merged
 * - stale_snapshot: the stored PR snapshot is older than the thread's last update, or cut off at the query's caps
 * - own_pr_closed: the user's own PR, closed by someone else (or by nobody known)
 * - asked_after_close: a person asked the user after the close and waits for an answer
 */
export type ClosedSkip = 'not_unread' | 'not_closed' | 'stale_snapshot' | 'own_pr_closed' | 'asked_after_close';

export type ClosedReadCheck = { kind: 'mark' } | { kind: 'skip'; why: ClosedSkip };

/** The newest close among the PR's events; undefined when none is known. */
function lastClose(events: PrEvent[]): PrEvent | undefined {
  return events.filter((event) => event.kind === 'closed').toSorted((a, b) => a.at.localeCompare(b.at)).at(-1);
}

/**
 * A person's personal ask of the viewer made after the close and not
 * answered since (`unansweredAsk`, like `askAfterMerge`). Without a known
 * close every unanswered personal ask counts.
 */
function askAfterClose(pr: Pr, events: PrEvent[], viewer: Viewer, closedAt: IsoTime | null): PrEvent | null {
  const ask = unansweredAsk(pr, events, viewer, PERSONAL_ASK_KINDS);
  if (ask === null || (closedAt !== null && ask.at <= closedAt)) {
    return null;
  }
  return ask;
}

/**
 * Whether PostPile may mark a PR thread read on GitHub because the PR was
 * closed without merging (DESIGN.md "Handled quietly" › Closed without
 * merging, 2026-12-02): a closed PR lands nothing, so it carries no risk.
 * Two cases stay unread: the user's own PR closed by someone else, and a
 * person's personal ask after the close that waits for an answer. The
 * snapshot must cover the unread interval like every rule.
 */
export function closedReadCheck(input: QuietReadInput): ClosedReadCheck {
  const { thread, pr, events, viewer } = input;
  if (!thread.unread) {
    return { kind: 'skip', why: 'not_unread' };
  }
  if (pr.state !== 'CLOSED') {
    return { kind: 'skip', why: 'not_closed' };
  }
  if (!prCoversThread(input, thread.lastReadAt)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  const close = lastClose(events);
  if (isPrOwner(pr, viewer.login) && (close === undefined || !isOwnEvent(close, viewer))) {
    return { kind: 'skip', why: 'own_pr_closed' };
  }
  if (askAfterClose(pr, events, viewer, close?.at ?? null) !== null) {
    return { kind: 'skip', why: 'asked_after_close' };
  }
  return { kind: 'mark' };
}

/**
 * The quiet reads would mark this PR thread read: only bots since the last
 * read, the user acted after it, everything since they last looked judged
 * quiet, a never-opened review request that no longer stands, a merged PR
 * whose glance after the merge found nothing to follow up (only with
 * `glance` given), or a PR closed without merging. A retired topic comes
 * back only for a thread that is not (`reviveUnreadTopics`): noise the
 * quiet reads clear brings nothing back.
 */
export function clearableByRule(input: QuietReadInput & { glance?: GlanceStamp | null }): boolean {
  return (
    quietReadCheck(input).kind === 'mark' ||
    touchedReadCheck(input).kind === 'mark' ||
    judgedReadCheck(input).kind === 'mark' ||
    requestGoneReadCheck(input).kind === 'mark' ||
    mergedReadCheck({ ...input, glance: input.glance ?? null }).kind === 'mark' ||
    closedReadCheck(input).kind === 'mark'
  );
}

/**
 * A user's Mark read that GitHub skipped for activity after the last sync,
 * decided again once the PR was fetched (DESIGN.md "GitHub writes: lock,
 * action log" › Newer activity after a click):
 * - mark: after what PostPile showed at the click there is only the
 *   viewer's own activity and automation (`bots` names the automation, empty
 *   for none), so GitHub may mark it read now
 * - keep, stale_snapshot: the fetched snapshot still does not cover the
 *   thread, so a person's comment may be missing
 * - keep, people: someone else, not automation, did something after the
 *   click; `news` holds those events, newest first
 */
export type ClickedReadCheck =
  | { kind: 'mark'; bots: string[] }
  | { kind: 'keep'; why: 'stale_snapshot' }
  | { kind: 'keep'; why: 'people'; news: PrEvent[] };

export interface ClickedReadInput extends Pick<QuietReadInput, 'pr' | 'events' | 'viewer' | 'prFetchedAt'> {
  /** The thread as GitHub has it now, after the skip. */
  thread: NotificationThread;
  /** The thread's updated_at the click saw: everything up to it was on screen. */
  shownUpTo: IsoTime;
}

/**
 * The bot-only rule from the click on, for an explicit Mark read. The click
 * means "I saw what PostPile showed me and I'm done", so unlike the quiet
 * reads automation on the viewer's own open PR does not block, and nothing
 * known after the click (only the viewer's own pushes, say) is no reason to
 * keep it. The one thing that must not vanish unseen is a person's activity
 * after the click.
 */
export function clickedReadCheck(input: ClickedReadInput): ClickedReadCheck {
  const { pr, events, viewer, shownUpTo } = input;
  if (!prCoversThread(input, shownUpTo)) {
    return { kind: 'keep', why: 'stale_snapshot' };
  }
  const others = events.filter((event) => event.at > shownUpTo && !isOwnEvent(event, viewer));
  if (others.length === 0) {
    return { kind: 'mark', bots: [] };
  }
  const bots = botOnlySinceRead(pr, events, shownUpTo, viewer);
  if (bots !== null) {
    return { kind: 'mark', bots: botNames(bots) };
  }
  const news = others.filter((event) => !isAutomationOn(event, pr, viewer)).toSorted((a, b) => b.at.localeCompare(a.at));
  return { kind: 'keep', why: 'people', news };
}

/** An event kind in the words of "a review from alice". */
function newsNoun(kind: EventKind): string {
  if (PUSH_KINDS.includes(kind)) {
    return 'push';
  }
  switch (kind) {
    case 'mention':
    case 'team_mention':
      return 'mention';
    case 'question_to_user':
      return 'question';
    case 'reply_to_user':
      return 'reply';
    case 'comment':
    case 'bot_comment':
      return 'comment';
    case 'comment_edited':
      return 'comment edit';
    case 'review_approved':
    case 'review_changes_requested':
    case 'review_commented':
      return 'review';
    case 'review_requested':
      return 'review request';
    case 'merged':
    case 'merged_without_review':
      return 'merge';
    default:
      return 'change';
  }
}

/** The newest news in words, "review from alice", plus " and 2 more". */
function newsWords(news: PrEvent[]): string {
  const newest = news[0];
  if (newest === undefined) {
    return 'activity';
  }
  const more = news.length > 1 ? ` and ${news.length - 1} more` : '';
  return `${newsNoun(newest.kind)} from ${newest.actor === '' ? NO_ACTOR_NAME : newest.actor}${more}`;
}

/** Why a clicked mark-read stays unread, for the sync report and the pending-send result: "new review from alice". */
export function clickedReadReason(check: Extract<ClickedReadCheck, { kind: 'keep' }>): string {
  return check.why === 'people' ? `new ${newsWords(check.news)}` : 'activity after the last sync';
}

/** Action log detail of a clicked mark-read after the refresh: "marked after refresh: only your own activity", "kept unread: new review from alice". */
export function clickedReadDetail(check: ClickedReadCheck): string {
  if (check.kind === 'keep') {
    return `kept unread: ${clickedReadReason(check)}`;
  }
  return check.bots.length === 0
    ? 'marked after refresh: only your own activity'
    : `marked after refresh: only your own activity and automation (${check.bots.join(', ')})`;
}

/** The toast when a clicked mark-read stays unread: "New since you looked: a review from alice". */
export function clickedReadNotice(check: ClickedReadCheck): string {
  if (check.kind === 'keep' && check.why === 'people') {
    return `New since you looked: a ${newsWords(check.news)}`;
  }
  return 'New activity on GitHub since you looked: still unread';
}

/** One tile that holds the opened PR, as far as the "opened in PostPile" rule cares. */
export interface OpenedTile {
  snoozed: boolean;
}

/**
 * Why opening a PR in PostPile leaves it alone:
 * - no_thread: the PR has no notification thread (a found PR): nothing on GitHub to mirror
 * - no_tile: no tile shows the PR
 * - snoozed: the user put a tile holding it away for later
 * - asks_you: a mark-read of the PR would leave something asked of the user
 * - stale_snapshot: the thread is unread and the stored PR snapshot is older than it, or PostPile's own caps cut activity from the unread interval, so the detail pane the user looked at missed the newest activity (`openedSnapshotCovers`)
 */
export type OpenedSkip = 'no_thread' | 'no_tile' | 'snoozed' | 'asks_you' | 'stale_snapshot';

/**
 * mark: the thread is unread on GitHub; mark it read there, then handle the
 * PR here. handle: GitHub has the thread read already (a github.com visit,
 * an earlier open), so only PostPile's side is left: handle the PR here.
 */
export type OpenedReadCheck = { kind: 'mark' } | { kind: 'handle' } | { kind: 'skip'; why: OpenedSkip };

export interface OpenedReadInput {
  /** The PR's notification thread, null when it has none (a found PR). */
  thread: NotificationThread | null;
  prFetchedAt: IsoTime | null;
  /** The stored snapshot, for whether the caps cut anything (`truncated`, `capHits`); null when none is stored. */
  pr: Pr | null;
  /** Every tile that holds the PR. */
  tiles: OpenedTile[];
  /** A mark-read of this PR alone would leave nothing asked of the user (`PrSummary.afterRead.nothingAsked`), held open by their change request or done. */
  nothingAskedAfterRead: boolean;
}

/**
 * The detail pane the user looked at showed everything up to the thread's
 * last update: the snapshot was fetched at or after it, and PostPile's caps
 * cut nothing from the unread interval since GitHub's read time
 * (`snapshotCoversSince`: no list hit our caps, or each one reaches back
 * to the read or is complete).
 */
function openedSnapshotCovers(thread: NotificationThread, prFetchedAt: IsoTime | null, pr: Pr | null): boolean {
  if (prFetchedAt === null || prFetchedAt < thread.updatedAt) {
    return false;
  }
  return pr === null || snapshotCoversSince(pr, thread.lastReadAt);
}

/**
 * Whether opening the PR in PostPile's detail pane may mark it read on
 * GitHub, like a visit on github.com does, and handle it in PostPile, limited
 * to cases where that cannot hide a to-do (DESIGN.md "You already dealt with
 * it", part 3). Checked per PR since 2026-09-29: nothing asked of the user
 * on that PR after a mark-read (since 2026-10-12 also when their change
 * request holds it open, so it stays out of done), no tile holding it
 * snoozed. An unread thread also needs a
 * snapshot that showed its unread activity (`openedSnapshotCovers`).
 */
export function openedReadCheck(input: OpenedReadInput): OpenedReadCheck {
  if (input.thread === null) {
    return { kind: 'skip', why: 'no_thread' };
  }
  if (input.tiles.length === 0) {
    return { kind: 'skip', why: 'no_tile' };
  }
  if (input.tiles.some((tile) => tile.snoozed)) {
    return { kind: 'skip', why: 'snoozed' };
  }
  if (!input.nothingAskedAfterRead) {
    return { kind: 'skip', why: 'asks_you' };
  }
  if (!input.thread.unread) {
    return { kind: 'handle' };
  }
  if (!openedSnapshotCovers(input.thread, input.prFetchedAt, input.pr)) {
    return { kind: 'skip', why: 'stale_snapshot' };
  }
  return { kind: 'mark' };
}

const QUIET_DETAIL_PREFIX = 'only bots and pushes since your last read: ';
const OWN_NEVER_READ_DETAIL_PREFIX = 'only bots and pushes on your PR, never read: ';
/** The bot-only details before pushes counted like bots (2026-12-02): older log rows still read back. */
const OLD_BOT_DETAIL_PREFIXES = ['only bot activity since your last read: ', 'only bot activity on your PR, never read: '];
const JUDGED_DETAIL_PREFIX = 'nothing that needs you since you last looked: ';
const REQUEST_GONE_DETAIL_PREFIX = 'review request no longer stands, nothing that needs you since: ';

/** The quiet reasons whose log detail names who acted. */
type NamedReason = 'bots' | 'judged' | 'request_gone';

/** The detail prefixes of the reasons that name people as well as bots, and the reason each one gives. */
const PEOPLE_DETAIL_PREFIXES: [string, 'judged' | 'request_gone'][] = [
  [JUDGED_DETAIL_PREFIX, 'judged'],
  [REQUEST_GONE_DETAIL_PREFIX, 'request_gone'],
];

/** Action log details of the quiet mark-reads that name nobody; the Handled quietly view reads the reason back. */
const QUIET_REASON_DETAILS: Record<Exclude<QuietReason, NamedReason>, string> = {
  approved: 'you approved after it',
  changes_requested: 'you requested changes after it',
  reviewed: 'you reviewed after it',
  replied: 'you replied after it',
  opened: 'opened in PostPile',
  merged_safe: 'merged, glance found nothing to follow up',
  closed: 'closed without merging',
};

function namesAfter(detail: string, prefix: string): string[] {
  return detail
    .slice(prefix.length)
    .split(', ')
    .filter((name) => name !== '');
}

/** Action log detail of a quiet mark-read, naming the bots. */
export function quietReadDetail(bots: string[]): string {
  return `${QUIET_DETAIL_PREFIX}${bots.join(', ')}`;
}

/** Action log detail of a quiet mark-read of the user's own PR they never read (2026-11-30), naming the bots. */
export function ownNeverReadDetail(bots: string[]): string {
  return `${OWN_NEVER_READ_DETAIL_PREFIX}${bots.join(', ')}`;
}

/** Action log detail of a judged quiet mark-read, naming everyone since the user last looked. */
export function judgedReadDetail(actors: string[]): string {
  return `${JUDGED_DETAIL_PREFIX}${actors.join(', ')}`;
}

/** Action log detail of a mark-read for a review request that no longer stands, naming everyone since the request. */
export function requestGoneReadDetail(actors: string[]): string {
  return `${REQUEST_GONE_DETAIL_PREFIX}${actors.join(', ')}`;
}

/** The bots a quiet mark-read's log detail names, since the last read or on a never-read own PR; empty for any other detail. */
export function botsFromQuietDetail(detail: string): string[] {
  const prefix = [QUIET_DETAIL_PREFIX, OWN_NEVER_READ_DETAIL_PREFIX, ...OLD_BOT_DETAIL_PREFIXES].find((text) => detail.startsWith(text));
  return prefix === undefined ? [] : namesAfter(detail, prefix);
}

/** Who a quiet mark-read's log detail names: the bots, everyone since the user last looked, or since the request; empty for any other detail. */
export function actorsFromQuietDetail(detail: string): string[] {
  const prefix = PEOPLE_DETAIL_PREFIXES.find(([text]) => detail.startsWith(text))?.[0];
  return prefix === undefined ? botsFromQuietDetail(detail) : namesAfter(detail, prefix);
}

/** Action log detail of a quiet mark-read for a reason that names nobody. */
export function quietReasonDetail(reason: Exclude<QuietReason, NamedReason>): string {
  return QUIET_REASON_DETAILS[reason];
}

/** The reason behind a quiet mark-read's log detail. Anything else is a bot-only one, the first and once the only reason. */
export function quietReasonFromDetail(detail: string): QuietReason {
  const named = PEOPLE_DETAIL_PREFIXES.find(([text]) => detail.startsWith(text));
  if (named !== undefined) {
    return named[1];
  }
  for (const [reason, text] of Object.entries(QUIET_REASON_DETAILS)) {
    if (detail === text) {
      return reason as QuietReason;
    }
  }
  return 'bots';
}

/** One PR thread PostPile marked read on GitHub by itself, for the "Handled quietly" view. */
export interface QuietReadView {
  /** The action log entry's id. */
  id: number;
  at: IsoTime;
  threadId: string | null;
  prKey: PrKey;
  repo: string;
  number: number;
  /** The PR's title, else the notification's, else the key. */
  title: string;
  reason: QuietReason;
  /** Who acted: the bots for the reason `bots`, everyone since the user last looked for `judged`, since the request for `request_gone`; empty otherwise. */
  bots: string[];
  /** Where the PR shows in the app now, so a click can open its tile. */
  landing: NotificationLanding;
}
