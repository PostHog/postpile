import { UNREAD_HOLD_MINUTES, type FullPr } from '@postpile/core';
import { at, makeCommit, makeComment, makePr, makeThreadFor, makeTimelineItem, viewer } from '@postpile/core/fixtures';
import { describe, expect, it } from 'vitest';
import { makeHarness, type Harness } from './testing/fakes.ts';

// The owner's case of 2026-12-02 (names invented): a team review PR came back
// unread with an unseen dot on "silas pushed" while the author rebased. The
// viewer was asked at 5 and read the thread at 20; silas pushed at 30.
function silasPr(): FullPr {
  return makePr({
    number: 44,
    author: 'silas',
    title: 'Split the ingestion worker',
    reviewerUsers: [viewer.login],
    timeline: [makeTimelineItem({ id: 'rq', actor: 'silas', subject: viewer.login, at: at(5) })],
    commits: [makeCommit({ oid: 'c1', author: 'silas', committedAt: at(10) }), makeCommit({ oid: 'c2', author: 'silas', committedAt: at(30) })],
    updatedAt: at(30),
  });
}

function threadFor(pr: FullPr, updatedAt = at(30)) {
  return makeThreadFor(pr, { reason: 'review_requested', lastReadAt: at(20), updatedAt, unread: true });
}

/** Synced at minute 31 with GitHub writes locked, so the quiet reads leave the thread unread. */
async function syncedLocked(pr: FullPr, catchUpCallsPerDay = 0): Promise<{ h: Harness; setNow: (minute: number) => void }> {
  let now = new Date(at(31));
  const h = makeHarness({ writesEnabled: false, now: () => now, catchUpCallsPerDay });
  h.reader.addPr(pr, threadFor(pr));
  await h.engine.sync({ maxAgentCalls: 0 });
  return { h, setNow: (minute) => (now = new Date(at(minute))) };
}

async function debugRow(h: Harness, pr: FullPr) {
  return (await h.engine.debugNotifications(50)).find((row) => row.prKey === pr.key);
}

describe('hold unread until checked (2026-12-02)', () => {
  it('shows the thread unread while GitHub writes are locked: nothing would clear it', async () => {
    const pr = silasPr();
    const { h } = await syncedLocked(pr);

    expect(await h.engine.unreadPrKeys()).toEqual([pr.key]);
    expect((await debugRow(h, pr))?.unreadHold).toEqual({ hold: false, why: 'writes_locked' });
  });

  it('holds it as read once writes are on and the quiet read is about to clear it: tiles, counts, pane and debug view', async () => {
    const pr = silasPr();
    const { h } = await syncedLocked(pr);
    await h.engine.setGitHubWrites(true);

    expect(await h.engine.unreadPrKeys()).toEqual([]);
    const topics = await h.engine.listTopics();
    expect(topics.reduce((sum, topic) => sum + topic.unreadTiles, 0)).toBe(0);
    const detail = await h.engine.getPr(pr.key);
    const lines = [...(detail?.activity.fresh ?? []), ...(detail?.activity.earlier ?? [])];
    expect(lines.some((line) => line.kind === 'commits_pushed')).toBe(true);
    expect(lines.filter((line) => line.unseen)).toEqual([]);
    expect(detail?.activity.threadChangedAt).toBeNull();
    const row = await debugRow(h, pr);
    expect(row?.thread.unread).toBe(true);
    expect(row?.unreadHold).toEqual({ hold: true, why: 'clearing', since: at(30) });
    expect(row?.unreadHoldText).toBe('held as read: a quiet read is clearing it on GitHub');
    // Display only: GitHub's unread state is what the store keeps.
    expect(h.store.notifications.getByPrKeys([pr.key]).get(pr.key)?.unread).toBe(true);
  });

  it('keeps the PR pane unread list built from the stored events while the hold hides the dots', async () => {
    const pr = silasPr();
    const { h } = await syncedLocked(pr);
    await h.engine.setGitHubWrites(true);

    const detail = await h.engine.getPr(pr.key);
    expect(detail?.unread.map((event) => event.kind)).toContain('commits_pushed');
  });

  it('tells the views when a hold runs out with no other news: the live status change count moves', async () => {
    const pr = silasPr();
    const { h, setNow } = await syncedLocked(pr);
    await h.engine.setGitHubWrites(true);
    expect(await h.engine.unreadPrKeys()).toEqual([]);
    const before = (await h.engine.livePollStatus()).changeCount;

    setNow(30 + UNREAD_HOLD_MINUTES - 1);
    expect((await h.engine.livePollStatus()).changeCount).toBe(before);
    setNow(30 + UNREAD_HOLD_MINUTES + 1);
    const after = (await h.engine.livePollStatus()).changeCount;
    expect(after).toBe(before + 1);
    expect(await h.engine.unreadPrKeys()).toEqual([pr.key]);
    expect((await debugRow(h, pr))?.unreadHold).toEqual({ hold: false, why: 'too_long' });
    // Once: the next status read changes nothing more.
    expect((await h.engine.livePollStatus()).changeCount).toBe(after);
  });

  it("holds for a read-only reader (the MCP server) by the app's stored writes choice, not its own missing writer", async () => {
    const pr = silasPr();
    const { h } = await syncedLocked(pr);
    const reader = () => makeHarness({ store: h.store, storeReadOnly: true, forcedReadOnly: true, writesEnabled: false, now: () => new Date(at(31)) });

    expect(await reader().engine.unreadPrKeys()).toEqual([pr.key]);
    await h.engine.setGitHubWrites(true);
    expect(await reader().engine.unreadPrKeys()).toEqual([]);
  });

  it('shows it unread once the quiet mark-read failed', async () => {
    const pr = silasPr();
    const { h } = await syncedLocked(pr);
    await h.engine.setGitHubWrites(true);
    h.writer.failingThreads.add(threadFor(pr).id);

    await h.engine.sync({ maxAgentCalls: 0 });

    expect(await h.engine.unreadPrKeys()).toEqual([pr.key]);
    expect((await debugRow(h, pr))?.unreadHold).toEqual({ hold: false, why: 'write_failed' });
  });

  it('holds a thread GitHub moved after the last fetch until the PR is fetched again', async () => {
    const pr = silasPr();
    const { h, setNow } = await syncedLocked(pr);
    await h.engine.setGitHubWrites(true);
    setNow(34);
    h.store.notifications.upsertMany([threadFor(pr, at(33))]);

    expect(await h.engine.unreadPrKeys()).toEqual([]);
    expect((await debugRow(h, pr))?.unreadHold).toEqual({ hold: true, why: 'unchecked', since: at(30) });
  });

  function lyraCommented(): FullPr {
    return { ...silasPr(), comments: [makeComment({ id: 'c-lyra', author: 'lyra', body: 'Looks fine to me so far.', createdAt: at(30) })] };
  }

  it("holds a teammate's quiet comment while the events agent has yet to judge it on the catch-up cadence", async () => {
    const pr = lyraCommented();
    const { h } = await syncedLocked(pr, 10);
    await h.engine.setGitHubWrites(true);

    expect(await h.engine.unreadPrKeys()).toEqual([]);
    expect((await debugRow(h, pr))?.unreadHold).toEqual({ hold: true, why: 'judging', since: at(30) });
  });

  it("shows a teammate's comment unread while catch-up is off: no judgement will come", async () => {
    const pr = lyraCommented();
    const { h } = await syncedLocked(pr);
    await h.engine.setGitHubWrites(true);

    expect(await h.engine.unreadPrKeys()).toEqual([pr.key]);
    expect((await debugRow(h, pr))?.unreadHold).toEqual({ hold: false, why: 'no_judgement' });
  });
});
