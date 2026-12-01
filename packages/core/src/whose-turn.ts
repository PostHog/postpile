// "Whose turn": is the next move on a tile the viewer's, someone else's, or
// nobody's? Rules only, no agent. DESIGN.md "Whose turn" lists them.
import { talksToBot } from './bot-talk.ts';
import { isBot, isMadeByAutomation } from './bots.ts';
import { changesAnswered, standingChanges, type ChangesAnswer } from './changes-answered.ts';
import { editMentionOf } from './events.ts';
import { effectiveLoudness, isUnseenLoud } from './loudness.ts';
import { isTracked } from './provenance.ts';
import { ADDRESSED_KINDS, PERSONAL_ASK_KINDS } from './kinds.ts';
import { lastTouch } from './last-touch.ts';
import { sameLogin } from './mentions.ts';
import { mergeQueueState } from './merge-queue.ts';
import { isPrOwner, prOwner } from './pr-owners.ts';
import { isQueued } from './pr-status.ts';
import { firstBlocker, landableBelow, stackLayersAround, type StackBlocker } from './stack-readiness.ts';
import {
  changesRequestedBy,
  isApprovedByViewer,
  isPersonalRequest,
  newestVerdictBy,
  pendingReviewersHardFirst,
  requestedTeam,
  requestsOfViewer,
  reviewAsk,
  reviewChooser,
  reviewRequest,
  teamRequestHold,
  teamRequestTakenBy,
  viewerHeadReview,
  viewerRequestedChanges,
  type ReviewRequest,
} from './review-request.ts';
import type { EventKind, IsoTime, Pr, PrEvent, PrKey, ReviewThread, Tile, UserPrState, Viewer } from './types.ts';

export type WhoseTurnKind = 'you' | 'them' | 'none';

/**
 * The kind of move a `you` turn asks for, so the sidebar row can name it.
 * reply: an ask (question, mention, reply, team mention), also on a draft,
 * and a personal ask after the merge on a merged PR (`askAfterMerge`).
 * re_review: the author addressed your changes, or asked you again while
 * they stand. review: a review request, personal or for your team.
 * address_changes: threads or a change request on your own PR or draft.
 * merge: your PR is approved, or the merge queue took it out (re-submit
 * it). CI is never a move
 * (DESIGN.md "CI is not a signal").
 */
export type YourMove = 'reply' | 're_review' | 'review' | 'address_changes' | 'merge';

/** Most urgent first, in the order of the sidebar sections. */
export const YOUR_MOVE_ORDER: YourMove[] = ['reply', 're_review', 'review', 'address_changes', 'merge'];

interface TurnFields {
  /**
   * them: the login the move waits on; null when it waits on the merge
   * queue, and `what` says so whole ("Waiting on the merge queue"). Null
   * for you and none.
   */
  who: string | null;
  /**
   * you: the move ("Re-check 2 commits on #1850"). them: the rest of the
   * sentence after the name ("to merge"). none: empty.
   */
  what: string;
  /** The PR the move is about. Null for none. */
  prKey: PrKey | null;
  /**
   * them: words before the name, for turns where the name is not the
   * sentence's subject ("Waiting on" sol). Absent means none.
   */
  lead?: string;
  /**
   * them: how the sentence names `who` when that differs from the login or
   * team: a hard code owner team of the repo's own org by its slug,
   * "team-security" for "acme/team-security", so "(CODEOWNERS)" fits on
   * the footer (2026-12-01). Faces and links keep reading `who`. Absent
   * means `who` as is.
   */
  whoName?: string;
  /**
   * them: `who` is a hard code owner, and `what` starts with the
   * "(CODEOWNERS)" mark (2026-12-01). The footer keeps that mark whole and
   * lets the name and the rest truncate (`codeOwnersParts`). Absent
   * otherwise.
   */
  codeOwners?: true;
  /**
   * you, move review only: a person chose the viewer (`reviewAsk` picked or
   * pulled in), or the team request blocks the merge (code_owner,
   * 2026-12-01), so the topic column can put it ahead of routed reviews.
   * Absent on every other turn.
   */
  reviewAsk?: 'picked' | 'pulled_in' | 'code_owner';
  /**
   * you, move reply only: the ask is a team mention, which asks only until
   * it is read (`isUnansweredAsk`), and nothing else waits on the viewer
   * once it is (no older personal ask, no review or other move), so
   * marking read clears the move. Absent on every other turn.
   */
  teamAsk?: true;
}

/**
 * A `you` turn always says what kind of move it is. `since`: when the event
 * that made it the viewer's move happened (the unanswered ask, the request,
 * the change request, the author's answer), for the "waiting on you" marker
 * (DESIGN.md "Waiting on you for days"). Absent on merge moves and drafts,
 * which never show one, and where no such event is known.
 */
export type WhoseTurn = (TurnFields & { kind: 'you'; move: YourMove; since?: IsoTime }) | (TurnFields & { kind: 'them' | 'none' });

export interface WhoseTurnInput {
  tile: Tile;
  prs: Map<PrKey, Pr>;
  events: Map<PrKey, PrEvent[]>;
  userStates: Map<PrKey, UserPrState>;
  viewer: Viewer | null;
  /** PRs whose agent glance says NOT_YOURS: a routed team request on them asks nothing of the viewer. */
  notYours?: ReadonlySet<PrKey>;
}

/** A reviewer who asked for changes, after the push and their re-request: "ada to re-review". */
const RE_REVIEW = 'to re-review';

/** The move on the viewer's own approved PR. It shows on the tile, but it is not urgent. */
export const MERGE_APPROVED_MOVE = 'Merge, it is approved';

/** The author's move on someone else's PR once it can merge: "sol to merge". */
const AUTHOR_MERGE = 'to merge';

/** A PR sits in the merge queue, the viewer's or not: nobody's move but the queue's. */
const MERGE_QUEUE_WAIT = 'Waiting on the merge queue';

/** The move on a PR the merge queue took out; the reason follows. The author's on someone else's PR ("sol to re-submit ..."). */
const MERGE_QUEUE_RESUBMIT = 'Re-submit to the merge queue';
const MERGE_QUEUE_RESUBMIT_BY_AUTHOR = 'to re-submit to the merge queue';

export const NO_TURN: WhoseTurn = { kind: 'none', who: null, what: '', prKey: null };

const TURN_ORDER: Record<WhoseTurnKind, number> = { you: 0, them: 1, none: 2 };

interface PrContext {
  pr: Pr;
  events: PrEvent[];
  userState: UserPrState | null;
  viewer: Viewer;
  /** " on #1850" on multi-PR tiles, "" on a single PR tile. */
  where: string;
  /** The agent's glance says the PR is not the viewer's. */
  notYours: boolean;
  /** The open and landed layers below this PR in its stack, bottom first; empty outside a stack. */
  layersBelow: Pr[];
}

function you(ctx: PrContext, move: YourMove, what: string): WhoseTurn {
  return { kind: 'you', move, who: null, what: `${what}${ctx.where}`, prKey: ctx.pr.key };
}

/** A `you` turn with the time it became the viewer's move; `since` null leaves it out. */
function youSince(ctx: PrContext, move: YourMove, what: string, since: IsoTime | null): WhoseTurn {
  if (since === null) {
    return you(ctx, move, what);
  }
  return { kind: 'you', move, who: null, what: `${what}${ctx.where}`, prKey: ctx.pr.key, since };
}

function them(ctx: PrContext, who: string, what: string): WhoseTurn {
  return { kind: 'them', who, what: `${what}${ctx.where}`, prKey: ctx.pr.key };
}

/** Marks a hard code owner reviewer next to its name (2026-12-01). */
const CODE_OWNERS_MARK = '(CODEOWNERS)';

/**
 * A code owner turn's `what` split for the footer: the "(CODEOWNERS)" mark,
 * which must stay whole on a narrow tile, and the rest ("and 1 more", "to
 * review #12"). Null for any other turn.
 */
export function codeOwnersParts(turn: WhoseTurn): { mark: string; rest: string } | null {
  if (turn.codeOwners !== true || !turn.what.startsWith(CODE_OWNERS_MARK)) {
    return null;
  }
  return { mark: CODE_OWNERS_MARK, rest: turn.what.slice(CODE_OWNERS_MARK.length).trim() };
}

/**
 * A hard code owner as the footer names it: a team of the repo's own org by
 * its slug ("acme/team-security" on acme/app -> "team-security"), like the
 * chip; a user or another org's team as is.
 */
function codeOwnerName(reviewer: string, repo: string): string {
  const [org, slug] = reviewer.split('/');
  const owner = repo.split('/')[0] ?? '';
  return slug !== undefined && org !== undefined && sameLogin(org, owner) ? slug : reviewer;
}

/**
 * Own PR waiting on reviewers: "Waiting on sol and 1 more"; a hard code
 * owner first and marked: "Waiting on team-security (CODEOWNERS) and 1 more".
 */
function waitingOn(ctx: PrContext, who: string, more: number, codeOwners: boolean): WhoseTurn {
  const rest = [codeOwners ? CODE_OWNERS_MARK : '', more > 0 ? `and ${more} more` : '', ctx.where.trim()].filter((part) => part !== '').join(' ');
  const turn: WhoseTurn = { kind: 'them', who, what: rest, prKey: ctx.pr.key, lead: 'Waiting on' };
  return codeOwners ? { ...turn, whoName: codeOwnerName(who, ctx.pr.ref.repo), codeOwners: true } : turn;
}

/** Own PR in the merge queue: waits on no person, so no `who`. */
function waitingOnQueue(ctx: PrContext): WhoseTurn {
  return { kind: 'them', who: null, what: `${MERGE_QUEUE_WAIT}${ctx.where}`, prKey: ctx.pr.key };
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function isViewer(ctx: PrContext, login: string): boolean {
  return sameLogin(login, ctx.viewer.login);
}

/** Words before the name when a stack layer holds the merge: "Blocked: team-security to review #12". */
const BLOCKED_LEAD = 'Blocked:';

/**
 * The move that lands a stack when a layer holds it back (DESIGN.md
 * "Stacks land together"): it names that layer and who has to move. The
 * viewer's own move on it ("Address ada's changes on #12") is a `you`
 * turn; anyone else's a `them` turn with the lead "Blocked:". Always about
 * the holding layer, so the words name it and get no " on #n".
 */
function blockedTurn(viewer: Viewer, blocker: StackBlocker): WhoseTurn {
  const { pr, hold } = blocker;
  const number = `#${pr.ref.number}`;
  const mine = hold.kind !== 'approval' && sameLogin(hold.who, viewer.login);
  const blocked = (who: string, what: string): WhoseTurn => ({ kind: 'them', who, what, prKey: pr.key, lead: BLOCKED_LEAD });
  const yours = (move: YourMove, what: string): WhoseTurn => ({ kind: 'you', move, who: null, what, prKey: pr.key });
  switch (hold.kind) {
    case 'draft':
      return mine ? yours('merge', `Mark ${number} ready for review`) : blocked(hold.who, `to mark ${number} ready for review`);
    case 'queue_failed':
      return mine ? yours('merge', `Re-submit ${number} to the merge queue`) : blocked(hold.who, `to re-submit ${number} to the merge queue`);
    case 'changes':
      return mine ? yours('address_changes', `Address ${hold.by}'s changes on ${number}`) : blocked(hold.who, `to address ${hold.by}'s changes on ${number}`);
    case 're_review':
      return mine ? yours('re_review', `Re-review ${number}`) : blocked(hold.who, `to re-review ${number}`);
    case 'review':
      if (mine) {
        return yours('review', `Review ${number}`);
      }
      if (hold.codeOwners) {
        const what = `${CODE_OWNERS_MARK} ${hold.more > 0 ? `and ${hold.more} more ` : ''}to review ${number}`;
        return { ...blocked(hold.who, what), whoName: codeOwnerName(hold.who, pr.ref.repo), codeOwners: true };
      }
      return blocked(hold.who, `${hold.more > 0 ? `and ${hold.more} more ` : ''}to review ${number}`);
    case 'approval':
      return { kind: 'them', who: null, what: `${BLOCKED_LEAD} ${number} needs an approving review`, prKey: pr.key };
  }
}

/**
 * On someone else's stack only someone else's hold replaces the author's
 * merge. The viewer's own part shows on that layer's own row, and a PR
 * whose part is over for the viewer never turns into their move.
 */
function isOthersHold(held: WhoseTurn): boolean {
  return held.kind === 'them';
}

/**
 * Someone else's PR waits on its author to merge it, unless a stack layer
 * below holds it back: then that layer's move, "Blocked: team-security to
 * review #12", as on the viewer's own stack (2026-10-11). Only while
 * someone else holds it (`isOthersHold`).
 */
function authorToMerge(ctx: PrContext): WhoseTurn {
  const below = firstBlocker(ctx.layersBelow);
  const held = below ? blockedTurn(ctx.viewer, below) : null;
  return held && isOthersHold(held) ? held : them(ctx, prOwner(ctx.pr), AUTHOR_MERGE);
}

/**
 * The viewer touched the PR after `since` (`lastTouch`, the same definition
 * that makes earlier events seen): a comment or review, or a push to their
 * own PR. A push answers "this needs a merge-in from master" (2026-09-29).
 */
function touchedSince(pr: Pr, events: PrEvent[], viewer: Viewer, since: string): boolean {
  const touch = lastTouch(pr, events, viewer);
  return touch !== null && touch.at > since;
}

/**
 * The ask an event makes, as its kind: a person's comment edit that now
 * mentions the viewer asks like a mention, one that mentions a home team
 * like a team mention (`editMentionOf`), at the edit time. Any other event
 * is its own kind.
 */
export function askKindOf(event: PrEvent, pr: Pr, viewer: Viewer): EventKind {
  if (event.kind !== 'comment_edited') {
    return event.kind;
  }
  const edit = editMentionOf(event, pr, viewer);
  if (edit === 'you') {
    return 'mention';
  }
  return edit === 'team' ? 'team_mention' : event.kind;
}

/**
 * A human event of `kinds` (`askKindOf`: a mention edit asks like a mention) aimed at the viewer that they have not answered
 * since (no touch after it: comment, review, push to their own PR; `events`
 * are the PR's events, where the touches are). A team mention only asks until it
 * is read: once seen (mark-read in the app or read on GitHub) it no longer
 * counts (decided 2026-09-28). Personal asks count until answered. An event
 * the events agent lowered to quiet or muted ("thanks, that's fine") asks
 * nothing (decided 2026-09-29).
 */
export function isUnansweredAsk(pr: Pr, events: PrEvent[], event: PrEvent, viewer: Viewer, kinds: readonly EventKind[] = ADDRESSED_KINDS): boolean {
  const kind = askKindOf(event, pr, viewer);
  if (!kinds.includes(kind) || isMadeByAutomation(event) || sameLogin(event.actor, viewer.login)) {
    return false;
  }
  if (kind === 'team_mention' && event.seenAt !== null) {
    return false;
  }
  if (effectiveLoudness(event) !== 'loud') {
    return false;
  }
  return !touchedSince(pr, events, viewer, event.at);
}

/** The newest unanswered ask on the PR (`isUnansweredAsk`). Also used by `prTier`. */
export function unansweredAsk(pr: Pr, events: PrEvent[], viewer: Viewer, kinds: readonly EventKind[] = ADDRESSED_KINDS): PrEvent | null {
  let newest: PrEvent | null = null;
  for (const event of events) {
    if (!isUnansweredAsk(pr, events, event, viewer, kinds)) {
      continue;
    }
    if (newest === null || event.at > newest.at) {
      newest = event;
    }
  }
  return newest;
}

/**
 * A person's personal ask of the viewer (mention, question, reply) made
 * after the merge and not answered since (`unansweredAsk`): "@ada any
 * thoughts here?" two minutes after the merge still waits for ada's
 * answer, so it is her move like on an open PR (2026-10-26, owner test
 * after a week away). Asks from before the merge, team mentions and bots
 * ask nothing on a merged PR. Null on open and closed PRs.
 */
export function askAfterMerge(pr: Pr, events: PrEvent[], viewer: Viewer): PrEvent | null {
  if (pr.state !== 'MERGED' || pr.mergedAt === null) {
    return null;
  }
  const ask = unansweredAsk(pr, events, viewer, PERSONAL_ASK_KINDS);
  if (ask === null || ask.at <= pr.mergedAt) {
    return null;
  }
  return ask;
}

/**
 * Who asked the viewer (or their team) for a review: the newest human
 * request aimed at them in the timeline. A bot's request still asks (see
 * `isAutomation`), the text just does not name the bot.
 */
function requester(ctx: PrContext): string | null {
  const requests = requestsOfViewer(ctx.pr, ctx.viewer).filter((item) => !isBot(item.actor));
  return requests[requests.length - 1]?.actor ?? null;
}

/**
 * When the review was asked of the viewer or their team: the newest such
 * request in the timeline (`requestsOfViewer`), so a re-request starts the
 * wait again. Null when the timeline holds none.
 */
function requestedAt(ctx: PrContext): IsoTime | null {
  const requests = requestsOfViewer(ctx.pr, ctx.viewer);
  return requests[requests.length - 1]?.at ?? null;
}

/** The newest verdict of `login`, as the time of their change request; null without one. */
function changesAt(pr: Pr, login: string): IsoTime | null {
  return newestVerdictBy(pr.reviews, login)?.submittedAt ?? null;
}

/** The slug of the team the pending request is for ("team-devex"), home or routing. */
function ownTeamSlug(ctx: PrContext): string {
  const team = requestedTeam(ctx.pr, ctx.viewer) ?? 'your team';
  return team.split('/').pop() ?? team;
}

// A question asks for an answer; a mention or a reply says what happened and
// does not presume one (Julian, 2026-09-29: a comment not written as needing a
// reply from you is no "Reply to"). The move stays `reply` either way.
const ASK_VERBS: Record<string, { alone: (actor: string) => string; withReview: string }> = {
  question_to_user: { alone: (actor) => `Answer ${actor}'s question`, withReview: 'asked you something' },
  mention: { alone: (actor) => `${actor} mentioned you`, withReview: 'mentioned you' },
  reply_to_user: { alone: (actor) => `${actor} replied to you`, withReview: 'replied to you' },
  team_mention: { alone: (actor) => `${actor} mentioned your team`, withReview: 'mentioned your team' },
};

function askText(ctx: PrContext, ask: PrEvent, reviewToo: boolean): string {
  const verbs = ASK_VERBS[askKindOf(ask, ctx.pr, ctx.viewer)]!;
  return reviewToo ? `Review, ${ask.actor} ${verbs.withReview}` : verbs.alone(ask.actor);
}

/** "Review, ada asked"; `verb` is "Re-review" when the viewer's changes request stands. */
function reviewText(ctx: PrContext, ask: ReviewRequest, verb: 'Review' | 'Re-review'): string {
  if (ask === 'team') {
    return `${verb} for ${ownTeamSlug(ctx)}`;
  }
  if (ask === 'team_for_you') {
    return `${verb} for ${ownTeamSlug(ctx)}: ${prOwner(ctx.pr)}'s PR`;
  }
  const by = requester(ctx);
  return by && !isViewer(ctx, by) ? `${verb}, ${by} asked` : verb;
}

/**
 * The review move. A person who chose the viewer is named first: "alice
 * picked you to review" (the owner), "ben pulled you in to review" (anyone
 * else). A routed request keeps "Review, ada asked" or "Review for
 * team-devex" (2026-10-29, `reviewAsk`). A hard code owner request keeps
 * its words and carries `reviewAsk` code_owner for the order (2026-12-01).
 */
function reviewTurn(ctx: PrContext, ask: ReviewRequest): WhoseTurn {
  const chosen = reviewAsk(ctx.pr, ctx.viewer);
  const by = reviewChooser(ctx.pr, ctx.viewer);
  if (chosen === 'code_owner') {
    return { ...youSince(ctx, 'review', reviewText(ctx, ask, 'Review'), requestedAt(ctx)), reviewAsk: chosen };
  }
  if (by === null || (chosen !== 'picked' && chosen !== 'pulled_in')) {
    return youSince(ctx, 'review', reviewText(ctx, ask, 'Review'), requestedAt(ctx));
  }
  const words = chosen === 'picked' ? 'picked you to review' : 'pulled you in to review';
  return { ...youSince(ctx, 'review', `${by} ${words}`, requestedAt(ctx)), reviewAsk: chosen };
}

/**
 * Unresolved threads whose last word is someone else's (not the viewer's,
 * not a bot's, not bot talk like "fixed" to a review bot), in the PR's
 * thread order. The "Answer 2 threads from mira" move counts them; the MCP
 * answers preview their last comment (`waitingThreads`).
 */
export function threadsWaitingOn(pr: Pr, viewerLogin: string): ReviewThread[] {
  return pr.threads.filter((thread) => {
    const last = thread.comments[thread.comments.length - 1];
    return !thread.isResolved && last !== undefined && !sameLogin(last.author, viewerLogin) && !isBot(last.author) && !talksToBot(last, pr);
  });
}

function threadsWaitingOnViewer(ctx: PrContext): { count: number; from: string | null; since: IsoTime | null } {
  const lastComments = threadsWaitingOn(ctx.pr, ctx.viewer.login).map((thread) => thread.comments[thread.comments.length - 1]!);
  const lastAuthors = lastComments.map((comment) => comment.author);
  const everyone = new Set(lastAuthors.map((login) => login.toLowerCase()));
  // The oldest waiting last word: since then at least one thread waits on the viewer.
  const since = lastComments.map((comment) => comment.createdAt).sort()[0] ?? null;
  return { count: lastAuthors.length, from: everyone.size === 1 ? lastAuthors[0]! : null, since };
}

/** Unresolved threads the viewer started, waiting for the author. */
function threadsViewerOpened(ctx: PrContext): number {
  return ctx.pr.threads.filter((thread) => !thread.isResolved && thread.comments[0] && isViewer(ctx, thread.comments[0].author)).length;
}

/**
 * The merge queue decides first on any open PR (DESIGN.md "Merge queue"):
 * failed in Trunk's queue is the author's to re-submit, with the reason (the
 * viewer's move on their own PR, never on someone else's); in Trunk's queue
 * or GitHub's own it waits on the queue. Null when the PR is in no queue.
 */
function queueTurn(ctx: PrContext): WhoseTurn | null {
  const { pr } = ctx;
  const queue = mergeQueueState(pr);
  if (queue?.state === 'failed') {
    const because = queue.reason ? `: ${queue.reason}` : '';
    if (isPrOwner(pr, ctx.viewer.login)) {
      return you(ctx, 'merge', `${MERGE_QUEUE_RESUBMIT}${because}`);
    }
    return them(ctx, prOwner(pr), `${MERGE_QUEUE_RESUBMIT_BY_AUTHOR}${because}`);
  }
  if (queue !== null || isQueued(pr)) {
    return waitingOnQueue(ctx);
  }
  return null;
}

/** The viewer's own PR, after the merge queue: threads, changes, reviewers, then merging an approved PR. */
function ownPrTurn(ctx: PrContext): WhoseTurn {
  const { pr } = ctx;
  const threads = threadsWaitingOnViewer(ctx);
  if (threads.count > 0) {
    return youSince(ctx, 'address_changes', `Answer ${plural(threads.count, 'thread')}${threads.from ? ` from ${threads.from}` : ''}`, threads.since);
  }
  const changes = standingChanges(pr);
  if (changes?.kind === 're_review') {
    // You pushed and asked every one of them again: their move now.
    return them(ctx, changes.by, RE_REVIEW);
  }
  if (changes) {
    return youSince(ctx, 'address_changes', `Address ${changes.by}'s changes`, changesAt(pr, changes.by));
  }
  // Users before teams, a hard code owner first; the viewer's own team can sit here too (CODEOWNERS).
  const { reviewers, firstIsHard } = pendingReviewersHardFirst(pr);
  if (reviewers.length > 0) {
    return waitingOn(ctx, reviewers[0]!, reviewers.length - 1, firstIsHard);
  }
  if (!pr.isDraft && pr.reviewDecision === 'APPROVED') {
    // A layer lands only on top of the layers below it: one of them held back holds this one too.
    const below = firstBlocker(ctx.layersBelow);
    return below ? blockedTurn(ctx.viewer, below) : you(ctx, 'merge', MERGE_APPROVED_MOVE);
  }
  return NO_TURN;
}

function othersPrTurn(ctx: PrContext): WhoseTurn {
  const { pr } = ctx;
  const ask = reviewRequest(ctx.pr, ctx.viewer);
  // An approval on any commit stands; a push after it is not the viewer's move.
  if (isApprovedByViewer(pr, ctx.userState, ctx.viewer.login)) {
    return authorToMerge(ctx);
  }
  const reviewed = viewerHeadReview(ctx.pr, ctx.viewer);
  const hold = reviewed === null ? teamRequestHold(pr, ctx.viewer, ctx.notYours) : null;
  if (hold?.kind === 'not_yours') {
    return NO_TURN;
  }
  const changes = hold?.kind === 'changes' ? standingChanges(pr, ctx.viewer.login) : null;
  if (changes) {
    // The author moves first, until they pushed and asked every requester again.
    return changes.kind === 're_review' ? them(ctx, changes.by, RE_REVIEW) : them(ctx, prOwner(pr), `to address ${changes.by}'s changes`);
  }
  if (reviewed === null && (isPersonalRequest(ask) || ask === 'team')) {
    // Asked again while the viewer's changes request stands (the author
    // re-requested, the viewer only commented since): a re-review, like the
    // PR's tier, Changes you requested (2026-09-30).
    if (viewerRequestedChanges(pr, ctx.viewer)) {
      return youSince(ctx, 're_review', reviewText(ctx, ask, 'Re-review'), requestedAt(ctx));
    }
    return reviewTurn(ctx, ask);
  }
  if (reviewed !== null && ask === 'you' && viewerRequestedChanges(pr, ctx.viewer)) {
    // Asked again without a push: GitHub drops a reviewer from the requested
    // list once they review, so a pending personal request after the
    // viewer's review is the author's re-request. An explicit re-request
    // means "look again", push or not (2026-09-30).
    return youSince(ctx, 're_review', reviewText(ctx, ask, 'Re-review'), requestedAt(ctx));
  }
  if (reviewed?.state === 'APPROVED') {
    return authorToMerge(ctx);
  }
  if (reviewed) {
    const opened = threadsViewerOpened(ctx);
    if (opened > 0) {
      return them(ctx, prOwner(pr), `to address ${plural(opened, 'thread')}`);
    }
    return them(ctx, prOwner(pr), reviewed.state === 'CHANGES_REQUESTED' ? 'to address your changes' : 'to reply');
  }
  if (ask === 'team_taken') {
    if (pr.reviewDecision === 'APPROVED') {
      return authorToMerge(ctx);
    }
    const changes = standingChanges(pr);
    if (changes?.kind === 're_review') {
      return them(ctx, changes.by, RE_REVIEW);
    }
    return them(ctx, teamRequestTakenBy(ctx.pr, ctx.viewer)[0]!, 'is reviewing');
  }
  return NO_TURN;
}

/**
 * Drafts: nobody reviews, approves or merges one right away. Only a personal
 * question, mention or reply is a move ("Answer ada's question on draft"); on the
 * viewer's own draft also review comments to address. Never review, re-check
 * or merge.
 */
function draftTurn(ctx: PrContext): WhoseTurn {
  const ask = unansweredAsk(ctx.pr, ctx.events, ctx.viewer, PERSONAL_ASK_KINDS);
  if (ask) {
    return you(ctx, 'reply', `${askText(ctx, ask, false)} on draft`);
  }
  if (!isPrOwner(ctx.pr, ctx.viewer.login)) {
    return NO_TURN;
  }
  const threads = threadsWaitingOnViewer(ctx);
  if (threads.count > 0) {
    return you(ctx, 'address_changes', `Address ${plural(threads.count, 'comment')} on your draft`);
  }
  const changesBy = changesRequestedBy(ctx.pr);
  if (changesBy) {
    return you(ctx, 'address_changes', `Address ${changesBy}'s changes on your draft`);
  }
  return NO_TURN;
}

/** "pim addressed your changes: re-review", or "pim replied to your review" when there was no push. */
function changesAnsweredText(author: string, answer: ChangesAnswer): string {
  return answer.pushed ? `${author} addressed your changes: re-review` : `${author} replied to your review`;
}

/** A merged PR is nobody's move, unless someone asked the viewer after the merge (`askAfterMerge`). Closed PRs never are. */
function mergedTurn(ctx: PrContext): WhoseTurn {
  const ask = askAfterMerge(ctx.pr, ctx.events, ctx.viewer);
  if (ask === null) {
    return NO_TURN;
  }
  return youSince(ctx, 'reply', askText(ctx, ask, false), ask.at);
}

/** The turn once every ask is answered: the merge queue, then the owner's or reviewer's move. */
function turnWithoutAsks(ctx: PrContext): WhoseTurn {
  const queue = queueTurn(ctx);
  if (queue) {
    return queue;
  }
  return isPrOwner(ctx.pr, ctx.viewer.login) ? ownPrTurn(ctx) : othersPrTurn(ctx);
}

/**
 * Reading a team mention clears the whole move only when nothing else asks
 * the viewer: no older personal ask behind it, and no review or other move
 * once the asks are gone.
 */
function readClearsTeamAsk(ctx: PrContext): boolean {
  if (unansweredAsk(ctx.pr, ctx.events, ctx.viewer, PERSONAL_ASK_KINDS) !== null) {
    return false;
  }
  return turnWithoutAsks(ctx).kind !== 'you';
}

function prTurn(ctx: PrContext): WhoseTurn {
  if (ctx.pr.state !== 'OPEN') {
    return mergedTurn(ctx);
  }
  if (ctx.pr.isDraft) {
    return draftTurn(ctx);
  }
  const ask = unansweredAsk(ctx.pr, ctx.events, ctx.viewer);
  // The author's thread replies are asks too; the answer to the changes
  // request says more. An ask from anyone else still goes first.
  const answer = changesAnswered(ctx.pr, ctx.viewer);
  if (answer && (ask === null || isPrOwner(ctx.pr, ask.actor))) {
    return youSince(ctx, 're_review', changesAnsweredText(prOwner(ctx.pr), answer), answer.at);
  }
  if (ask) {
    const reviewToo = isPrOwner(ctx.pr, ctx.viewer.login)
      ? false
      : isPersonalRequest(reviewRequest(ctx.pr, ctx.viewer)) && viewerHeadReview(ctx.pr, ctx.viewer) === null && !isApprovedByViewer(ctx.pr, ctx.userState, ctx.viewer.login);
    const turn = youSince(ctx, 'reply', askText(ctx, ask, reviewToo), ask.at);
    return askKindOf(ask, ctx.pr, ctx.viewer) === 'team_mention' && readClearsTeamAsk(ctx) ? { ...turn, teamAsk: true } : turn;
  }
  return turnWithoutAsks(ctx);
}

/** Whose move it is on one PR, as a single-PR tile would say it (tracked or not). */
export function prWhoseTurn(input: { pr: Pr; events: PrEvent[]; userState: UserPrState | null; viewer: Viewer; notYours?: boolean; layersBelow?: Pr[] }): WhoseTurn {
  return prTurn({ ...input, where: '', notYours: input.notYours ?? false, layersBelow: input.layersBelow ?? [] });
}

/** When the newest unseen loud event on the PR happened, '' when there is none. */
function newestUnseenLoudAt(events: PrEvent[]): string {
  let newest = '';
  for (const event of events) {
    if (isUnseenLoud(event) && event.at > newest) {
      newest = event.at;
    }
  }
  return newest;
}

/**
 * Your move is a re-review: the author answered your changes, or asked you
 * again while they stand. The sidebar lists these first under Changes you
 * requested, so the order follows the move.
 */
export function isReReviewMove(turn: WhoseTurn): boolean {
  return turn.kind === 'you' && turn.move === 're_review';
}

/**
 * Your move, and it is only merging your own approved PR or re-submitting
 * it to the merge queue (multi-PR tiles add " on #n"). Shows on the tile,
 * never urgent: the queue's failure is loud on its own (`LOUDNESS_TABLE`).
 */
export function isMergeApprovedMove(turn: WhoseTurn): boolean {
  return turn.kind === 'you' && turn.move === 'merge';
}

/** Someone else holds a stack layer back: "Blocked: team-security to review #12", or "Blocked: #12 needs an approving review". */
export function isBlockedTurn(turn: WhoseTurn): boolean {
  return turn.kind === 'them' && (turn.lead === BLOCKED_LEAD || (turn.who === null && turn.what.startsWith(BLOCKED_LEAD)));
}

/**
 * While a tile's move is someone else's block on a stack layer, the layers
 * below it that can land alone (`landableBelow`), bottom first. Only words
 * for the MCP: it never changes the move, its rank or the tile.
 */
export function tileLandableBelow(tile: Tile, turn: WhoseTurn, prs: ReadonlyMap<PrKey, Pr>): PrKey[] {
  if (!isBlockedTurn(turn) || turn.prKey === null) {
    return [];
  }
  const stack = tile.stacks.find((candidate) => candidate.prKeys.includes(turn.prKey!));
  if (!stack) {
    return [];
  }
  const layers = stack.prKeys.flatMap((key) => prs.get(key) ?? []);
  return landableBelow(layers).map((pr) => pr.key);
}

/**
 * The move is merging an approved PR: your own ("Merge, it is approved") or
 * its author's on someone else's ("sol to merge"), not re-submitting it to
 * the merge queue. `where` is the tile's " on #n".
 */
function isApprovedMerge(turn: WhoseTurn, where: string): boolean {
  if (turn.kind === 'them') {
    return turn.what === `${AUTHOR_MERGE}${where}`;
  }
  return turn.kind === 'you' && turn.move === 'merge' && turn.what.startsWith(MERGE_APPROVED_MOVE);
}

/**
 * Whose move it is on a tile. Each pinged or found PR gets a turn by the rules in
 * DESIGN.md; merging a stack layer becomes the stack's blocker while a layer
 * above it is held back ("Stacks land together"). The tile takes the most
 * urgent one (you over them over none).
 * On a tie the PR with the newest unseen loud event wins, so the footer
 * talks about the same PR as the unread strip; else the first in tile order.
 * Multi-PR tiles name the PR.
 */
export function whoseTurn(input: WhoseTurnInput): WhoseTurn {
  const viewer = input.viewer;
  if (viewer === null) {
    return NO_TURN;
  }
  const multi = input.tile.members.length > 1;
  let best = NO_TURN;
  let bestNews = '';
  for (const member of input.tile.members) {
    const pr = input.prs.get(member.prKey);
    if (!pr || !isTracked(member.provenance)) {
      continue;
    }
    const events = input.events.get(pr.key) ?? [];
    const layers = stackLayersAround(input.tile.stacks, pr.key, input.prs);
    const where = multi ? ` on #${pr.ref.number}` : '';
    let turn = prTurn({
      pr,
      events,
      userState: input.userStates.get(pr.key) ?? null,
      viewer,
      where,
      notYours: input.notYours?.has(pr.key) ?? false,
      layersBelow: layers.below,
    });
    // The tile speaks for the whole stack: merging stays the move only while every layer it ships with can land too.
    const above = isApprovedMerge(turn, where) ? firstBlocker(layers.above) : null;
    const held = above ? blockedTurn(viewer, above) : null;
    if (held && (turn.kind === 'you' || isOthersHold(held))) {
      turn = held;
    }
    const news = newestUnseenLoudAt(events);
    const moreUrgent = TURN_ORDER[turn.kind] < TURN_ORDER[best.kind];
    const sameButNewer = turn.kind !== 'none' && turn.kind === best.kind && news > bestNews;
    if (moreUrgent || sameButNewer) {
      best = turn;
      bestNews = news;
    }
  }
  return best;
}
