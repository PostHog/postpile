// "Hold unread until checked" (2026-12-02): a thread GitHub has unread
// shows as read in PostPile while PostPile is still checking it, so bot
// bursts and pushes do not flash a tile unread for the minute or so until
// the quiet reads clear it on GitHub. Display only: PostPile writes no read
// state of its own, and never shows a thread GitHub has read as unread
// because of this. Rules only, no IO. DESIGN.md "GitHub unread is PostPile
// unread" › Hold until checked has the reasons.

import { isOwnEvent } from './last-touch.ts';
import { effectiveLoudness, isUnseenLoud, isUnseenMergeWithoutReview } from './loudness.ts';
import {
  awaitsJudgement,
  clearableByRule,
  isAskOfViewer,
  isNewMoveFromPeople,
  lastLookedAt,
  prCoversThread,
  type GlanceStamp,
  type QuietReadInput,
} from './quiet-reads.ts';
import type { IsoTime, LoudnessOverride, PrEvent } from './types.ts';

/**
 * How long a thread may be held at most, counted from its oldest unread
 * activity. By then a full sync ran and the catch-up had its turn several
 * times; a hold still standing means something is stuck, so the thread
 * shows unread.
 */
export const UNREAD_HOLD_MINUTES = 60;

/**
 * Why a GitHub-unread thread shows as read for now:
 * - unchecked: the stored PR snapshot does not cover the thread's newest activity yet (not fetched since)
 * - clearing: a quiet-read rule says mark it read; the write is about to happen or in flight
 * - judging: only people's quiet activity waits for the events agent, which runs on the catch-up cadence
 */
export type HoldWhy = 'unchecked' | 'clearing' | 'judging';

/**
 * Why a thread shows as unread (or read) as GitHub has it:
 * - not_unread: GitHub has it read
 * - writes_locked: GitHub writes are locked, so nothing would clear it
 * - write_failed: the last quiet mark-read of the thread since its last read failed
 * - asks_you: an ask of the viewer since they last looked, or an unseen merge without their review
 * - loud: unseen loud news on the PR, or loud news since they last looked
 * - your_move: a move of theirs that is new since they last looked
 * - no_judgement: only people's quiet activity waits for the events agent, and none will come (agent off or limited, catch-up off or spent)
 * - needs_you: none of the rules would clear it, judged or not
 * - too_long: held longer than UNREAD_HOLD_MINUTES
 */
export type ShowWhy = 'not_unread' | 'writes_locked' | 'write_failed' | 'asks_you' | 'loud' | 'your_move' | 'no_judgement' | 'needs_you' | 'too_long';

/** `since`: the thread's oldest unread activity as far as PostPile knows, where UNREAD_HOLD_MINUTES counts from. */
export type UnreadHold = { hold: true; why: HoldWhy; since: IsoTime } | { hold: false; why: ShowWhy };

export interface UnreadHoldInput extends QuietReadInput {
  /** The PR's stored glance, for the merged rule; null without one. */
  glance: GlanceStamp | null;
  now: IsoTime;
  writesLocked: boolean;
  /** The events agent will judge people's quiet activity on the catch-up cadence: agent on and not limited, catch-up on and not spent. */
  judgementComing: boolean;
  /** When the newest quiet mark-read of this thread failed; null when the newest one went through or there was none. */
  quietWriteFailedAt: IsoTime | null;
}

/** What the hold assumes the events agent says about people's quiet activity: what it says most of the time. */
const ASSUMED_QUIET: LoudnessOverride = { loudness: 'quiet', reason: 'assumed quiet until the events agent judges it', by: 'agent' };

function show(why: ShowWhy): UnreadHold {
  return { hold: false, why };
}

/** The events by someone else after `since` (null: every one). */
function othersAfter(input: UnreadHoldInput, since: IsoTime | null): PrEvent[] {
  return input.events.filter((event) => !isOwnEvent(event, input.viewer) && (since === null || event.at > since));
}

/**
 * The quiet reads would clear the thread once the events agent left every
 * person's activity that waits for it quiet, and some does wait. With
 * nothing waiting, judgement changes nothing.
 */
function clearableOnceJudged(input: UnreadHoldInput): boolean {
  const waiting = new Set(input.events.filter((event) => awaitsJudgement(event, input.pr, input.viewer)).map((event) => event.id));
  if (waiting.size === 0) {
    return false;
  }
  const events = input.events.map((event) => (waiting.has(event.id) ? { ...event, override: ASSUMED_QUIET } : event));
  return clearableByRule({ ...input, events });
}

/**
 * Why the thread is pending a check, or what keeps it unread. The rules
 * decide first: one that marks clears the thread whatever else is there.
 * Asks, loud news and new moves are read off the stored events, so they
 * show the thread unread even before a fetch.
 */
function holdOrShow(input: UnreadHoldInput, since: IsoTime | null): HoldWhy | ShowWhy {
  const { pr, events, viewer } = input;
  if (clearableByRule(input)) {
    return 'clearing';
  }
  const after = othersAfter(input, since);
  if (after.some((event) => isAskOfViewer(event, pr, viewer)) || events.some(isUnseenMergeWithoutReview)) {
    return 'asks_you';
  }
  if (events.some(isUnseenLoud) || after.some((event) => effectiveLoudness(event) === 'loud')) {
    return 'loud';
  }
  if (isNewMoveFromPeople(input, since ?? pr.createdAt)) {
    return 'your_move';
  }
  if (!prCoversThread(input, since)) {
    return 'unchecked';
  }
  if (!clearableOnceJudged(input)) {
    return 'needs_you';
  }
  return input.judgementComing ? 'judging' : 'no_judgement';
}

function isHoldWhy(why: HoldWhy | ShowWhy): why is HoldWhy {
  return why === 'unchecked' || why === 'clearing' || why === 'judging';
}

/**
 * Since when PostPile could have checked an unchecked thread: the newer of
 * its last read and the snapshot's fetch, the thread's last update only
 * when both are missing. New notifications move `updated_at` but never
 * this, so a fetch that keeps failing still runs into the cap.
 */
function uncheckedSince(input: UnreadHoldInput): IsoTime {
  const known = [input.thread.lastReadAt, input.prFetchedAt].filter((time): time is IsoTime => time !== null);
  return known.toSorted().at(-1) ?? input.thread.updatedAt;
}

/**
 * Where UNREAD_HOLD_MINUTES counts from: the oldest event by someone else
 * since the viewer last looked, or, when none is stored, the thread's last
 * update (`uncheckedSince` for an unchecked thread). Stored events and the
 * unchecked start never move forward, so the cap always comes.
 */
function heldSince(input: UnreadHoldInput, since: IsoTime | null, why: HoldWhy): IsoTime {
  const start = why === 'unchecked' ? uncheckedSince(input) : input.thread.updatedAt;
  const times = [start, ...othersAfter(input, since).map((event) => event.at)];
  return times.toSorted()[0]!;
}

function minutesBetween(from: IsoTime, to: IsoTime): number {
  return (Date.parse(to) - Date.parse(from)) / 60_000;
}

/**
 * Whether PostPile shows a GitHub-unread PR thread as read for now, while
 * it checks it (owner, 2026-12-02: "keep showing a thread as read until
 * PostPile has fetched the PR and confirmed the new activity isn't
 * bot-only"; on the judgement wait: "I can wait 15 min... it just shouldn't
 * show up until then"). Held while the snapshot does not cover the thread
 * yet, while a quiet-read rule says mark, or while only people's quiet
 * activity waits for the events agent. Never held when writes are locked,
 * the last quiet write failed, an ask, loud news or a new move of the
 * viewer's is there, no judgement will come, or after UNREAD_HOLD_MINUTES.
 */
export function unreadHold(input: UnreadHoldInput): UnreadHold {
  const { thread } = input;
  if (!thread.unread) {
    return show('not_unread');
  }
  if (input.writesLocked) {
    return show('writes_locked');
  }
  if (input.quietWriteFailedAt !== null && (thread.lastReadAt === null || input.quietWriteFailedAt > thread.lastReadAt)) {
    return show('write_failed');
  }
  const since = lastLookedAt(thread, input.pr, input.events, input.viewer);
  const why = holdOrShow(input, since);
  if (!isHoldWhy(why)) {
    return show(why);
  }
  const heldFrom = heldSince(input, since, why);
  if (minutesBetween(heldFrom, input.now) > UNREAD_HOLD_MINUTES) {
    return show('too_long');
  }
  return { hold: true, why, since: heldFrom };
}

const HOLD_TEXT: Record<HoldWhy, string> = {
  unchecked: 'not fetched since its newest activity',
  clearing: 'a quiet read is clearing it on GitHub',
  judging: "waiting for the events agent to judge people's quiet activity",
};

const SHOW_TEXT: Record<Exclude<ShowWhy, 'not_unread'>, string> = {
  writes_locked: 'GitHub writes are locked',
  write_failed: 'the last quiet mark-read failed',
  asks_you: 'asks you',
  loud: 'loud news',
  your_move: 'a new move of yours',
  no_judgement: 'the events agent will not judge it (off, limited or capped)',
  needs_you: 'nothing would clear it',
  too_long: `held longer than ${UNREAD_HOLD_MINUTES} minutes`,
};

/** The hold in words, for the notifications debug view: "held as read: not fetched since its newest activity", "shown unread: asks you". */
export function unreadHoldText(hold: UnreadHold): string {
  if (hold.hold) {
    return `held as read: ${HOLD_TEXT[hold.why]}`;
  }
  if (hold.why === 'not_unread') {
    return 'read on GitHub';
  }
  return `shown unread: ${SHOW_TEXT[hold.why]}`;
}
