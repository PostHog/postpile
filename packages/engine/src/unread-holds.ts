import { UNREAD_HOLD_MINUTES, unreadHold, type IsoTime, type NotificationThread, type Pr, type PrEvent, type PrKey, type UnreadHold, type UserPrState, type Viewer } from '@postpile/core';
import type { Store } from '@postpile/store';
import { GITHUB_WRITES_META_KEY } from './writes/write-switch.ts';

/** What the unread hold needs beyond the store, from the running engine. */
export interface HoldConditions {
  /** GitHub writes are locked (or forced off): the quiet reads clear nothing. */
  writesLocked: boolean;
  /** The events agent will judge people's quiet activity: agent on and not limited, catch-up on and not spent. */
  judgementComing: boolean;
}

/** The conditions per store, set by the engine that owns it (`holdUnreadWith`). */
const conditionsByStore = new WeakMap<Store, () => HoldConditions>();

/**
 * Turns the unread hold on for every Board of this store (DESIGN.md "GitHub
 * unread is PostPile unread" › Hold until checked). The engine calls it
 * once; a store without conditions (tests, tools) holds nothing, so every
 * GitHub-unread thread shows unread as before.
 */
export function holdUnreadWith(store: Store, conditions: () => HoldConditions): void {
  conditionsByStore.set(store, conditions);
}

/**
 * The hold conditions for a read-only reader next to the app (the MCP
 * server opens the store without the lock and builds no writer). Writes
 * follow the app's stored choice: "on" unlocks; no choice is a dev run's
 * locked default (the packaged app stores its on-by-default once). The
 * app's agent health and catch-up cap live in its memory, so this assumes
 * a judgement will come, as it does in the app most of the time.
 */
export function readerHoldConditions(store: Store): HoldConditions {
  return { writesLocked: store.meta.get(GITHUB_WRITES_META_KEY) !== 'on', judgementComing: true };
}

/** What a Board hands over: GitHub's threads and what the quiet reads read. */
export interface HoldBoard {
  readonly now: IsoTime;
  readonly viewer: Viewer | null;
  readonly prs: Map<PrKey, Pr>;
  readonly threads: Map<PrKey, NotificationThread>;
  readonly events: Map<PrKey, PrEvent[]>;
  readonly userStates: Map<PrKey, UserPrState>;
  readonly notYours: Set<PrKey>;
}

/**
 * When the newest quiet mark-read of each of these threads failed, for the
 * threads whose newest one failed. Looked up by thread id (indexed), so
 * the cost follows the unread threads, not the size of the action log.
 */
function quietWriteFailures(store: Store, threadIds: string[]): Map<string, IsoTime> {
  const newest = store.actionLog.newestForThreads(threadIds, 'quiet', 'mark_read');
  return new Map([...newest].filter(([, entry]) => entry.outcome === 'failed').map(([threadId, entry]) => [threadId, entry.at]));
}

/** The earliest moment a hold shown on a Board of this store runs past UNREAD_HOLD_MINUTES; cleared once noticed (`HoldExpiry`). */
const deadlinesByStore = new WeakMap<Store, number>();

/** Keeps the earliest hold deadline per store; a Board of a few PRs must not push back one the hot Board set. */
function noteDeadlines(store: Store, holds: Map<PrKey, UnreadHold>): void {
  for (const hold of holds.values()) {
    if (!hold.hold) {
      continue;
    }
    const deadline = Date.parse(hold.since) + UNREAD_HOLD_MINUTES * 60_000;
    const known = deadlinesByStore.get(store);
    if (known === undefined || deadline < known) {
      deadlinesByStore.set(store, deadline);
    }
  }
}

/**
 * Notices holds that ran out: a held thread with no further news turns
 * unread at its deadline without anything else changing, so the views
 * have to be told. `changes` grows once per passed deadline; the engine
 * adds it to the live status's `changeCount`, which the renderer and the
 * Dock badge already refetch on. `slackMs` waits out the Board cache
 * (`BOARD_REUSE_MS`), so the refetch reads a Board that sees the hold end.
 */
export class HoldExpiry {
  private count = 0;

  constructor(
    private readonly store: Store,
    private readonly now: () => Date,
    private readonly slackMs: number,
  ) {}

  changes(): number {
    const deadline = deadlinesByStore.get(this.store);
    if (deadline !== undefined && this.now().getTime() > deadline + this.slackMs) {
      deadlinesByStore.delete(this.store);
      this.count += 1;
    }
    return this.count;
  }
}

/**
 * The hold of every GitHub-unread PR thread on the board (`unreadHold`), by
 * PR. Empty while the engine set no conditions or nothing is unread.
 */
export function readUnreadHolds(store: Store, board: HoldBoard): Map<PrKey, UnreadHold> {
  const conditions = conditionsByStore.get(store)?.() ?? null;
  const viewer = board.viewer;
  const unread = [...board.threads].filter(([key, thread]) => thread.unread && board.prs.has(key));
  const result = new Map<PrKey, UnreadHold>();
  if (conditions === null || viewer === null || unread.length === 0) {
    return result;
  }
  const fetchedAt = store.prs.fetchedAtByKey();
  const merged = unread.filter(([key]) => board.prs.get(key)?.state === 'MERGED').map(([key]) => key);
  const glances = store.glances.getMany(merged);
  const failures = quietWriteFailures(store, unread.map(([, thread]) => thread.id));
  for (const [key, thread] of unread) {
    const hold = unreadHold({
      thread,
      pr: board.prs.get(key)!,
      events: board.events.get(key) ?? [],
      userState: board.userStates.get(key) ?? null,
      viewer,
      notYours: board.notYours.has(key),
      prFetchedAt: fetchedAt.get(key) ?? null,
      glance: glances.get(key) ?? null,
      now: board.now,
      writesLocked: conditions.writesLocked,
      judgementComing: conditions.judgementComing,
      quietWriteFailedAt: failures.get(thread.id) ?? null,
    });
    result.set(key, hold);
  }
  noteDeadlines(store, result);
  return result;
}

/**
 * The threads as PostPile shows them: one held while PostPile checks it
 * (`UnreadHold.hold`) reads as read, everything else as GitHub has it.
 * Display only; nothing here is stored.
 */
export function shownThreadsOf(threads: Map<PrKey, NotificationThread>, holds: Map<PrKey, UnreadHold>): Map<PrKey, NotificationThread> {
  const result = new Map(threads);
  for (const [key, hold] of holds) {
    const thread = threads.get(key);
    if (hold.hold && thread) {
      result.set(key, { ...thread, unread: false });
    }
  }
  return result;
}

/**
 * The PR's events as its pane shows them while its thread is held: none
 * unseen (seen `now`), so no unseen dot shows and nothing reads as new. A
 * hold never covers unseen loud news, so only quiet activity changes here.
 */
export function withHoldSeen(events: PrEvent[], hold: UnreadHold | null, now: IsoTime): PrEvent[] {
  if (hold === null || !hold.hold) {
    return events;
  }
  return events.map((event) => (event.seenAt === null ? { ...event, seenAt: now } : event));
}
