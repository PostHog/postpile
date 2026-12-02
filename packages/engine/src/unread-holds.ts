import { UNREAD_HOLD_MINUTES, unreadHold, type IsoTime, type NotificationThread, type Pr, type PrEvent, type PrKey, type UnreadHold, type UserPrState, type Viewer } from '@postpile/core';
import type { Store } from '@postpile/store';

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
 * When the newest quiet mark-read of each thread failed, for the threads
 * whose newest one in the last UNREAD_HOLD_MINUTES failed. An older failure
 * cannot matter: a hold that old shows the thread unread anyway.
 */
function quietWriteFailures(store: Store, now: IsoTime): Map<string, IsoTime> {
  const since = new Date(Date.parse(now) - UNREAD_HOLD_MINUTES * 60_000).toISOString();
  const newest = new Map<string, { at: IsoTime; failed: boolean }>();
  // Newest first: the first entry per thread is its newest.
  for (const entry of store.actionLog.listByOriginSince('quiet', since)) {
    if (entry.action === 'mark_read' && entry.threadId !== null && !newest.has(entry.threadId)) {
      newest.set(entry.threadId, { at: entry.at, failed: entry.outcome === 'failed' });
    }
  }
  return new Map([...newest].filter(([, entry]) => entry.failed).map(([threadId, entry]) => [threadId, entry.at]));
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
  const failures = quietWriteFailures(store, board.now);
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
