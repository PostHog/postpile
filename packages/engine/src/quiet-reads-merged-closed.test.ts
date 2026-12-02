import type { FullPr, Glance, PrState, Verdict } from '@postpile/core';
import { at, makeComment, makePr, makeThreadFor, makeTimelineItem, viewer } from '@postpile/core/fixtures';
import { describe, expect, it } from 'vitest';
import { makeHarness, type Harness } from './testing/fakes.ts';

// DESIGN.md "Merged without your review" rule 5 and "Handled quietly" ›
// Closed without merging (2026-12-02): the quiet-read pass clears merged PRs
// whose glance after the merge found nothing to follow up, and closed PRs.

/** alice's PR, merged at minute 31 while the viewer's review was asked: a merge without your review. */
function mergedPr(): FullPr {
  return makePr({
    number: 8,
    author: 'alice',
    state: 'MERGED',
    mergedAt: at(31),
    mergedBy: 'alice',
    reviewerUsers: [viewer.login],
    timeline: [
      makeTimelineItem({ id: 't-ask', kind: 'review_requested', actor: 'alice', subject: viewer.login, at: at(1) }),
      makeTimelineItem({ id: 't-merge', kind: 'merged', actor: 'alice', subject: null, at: at(31) }),
    ],
    updatedAt: at(31),
  });
}

/** alice's PR, closed without merging at minute 31 by `closer`, after rowan's comment. */
function closedPr(overrides: Partial<FullPr> = {}, closer = 'alice'): FullPr {
  return makePr({
    number: 9,
    author: 'alice',
    state: 'CLOSED',
    comments: [makeComment({ id: 'c-rowan', author: 'rowan', body: 'Superseded by the new approach?', createdAt: at(25) })],
    timeline: [makeTimelineItem({ id: 't-close', kind: 'closed', actor: closer, subject: null, at: at(31) })],
    updatedAt: at(31),
    ...overrides,
  });
}

function threadOf(pr: FullPr) {
  return makeThreadFor(pr, { reason: 'review_requested', lastReadAt: null, updatedAt: at(31), unread: true });
}

function glanceFor(pr: FullPr, verdict: Verdict, createdAt: string, judgedState: PrState | null = 'MERGED'): Glance {
  return {
    prKey: pr.key,
    verdict,
    forYou: 'Nothing to follow up.',
    does: 'Renames a helper.',
    risk: 'low - rename only',
    othersSaid: 'nobody yet',
    keyFiles: [],
    pullInReason: null,
    dossierVersion: null,
    inputHash: 'test-hash',
    model: 'claude-sonnet-5-5',
    createdAt,
    headOid: pr.headOid,
    basis: null,
    judgedState,
  };
}

function quietRows(h: Harness) {
  return h.store.actionLog.listRecent(50).filter((entry) => entry.origin === 'quiet');
}

/** Synced while writes are locked, the glance stored, then synced again with writes on. */
async function syncedWithGlance(pr: FullPr, glance: Glance | null): Promise<Harness> {
  const h = makeHarness({ writesEnabled: false });
  h.reader.addPr(pr, threadOf(pr));
  await h.engine.sync({ maxAgentCalls: 0 });
  if (glance !== null) {
    h.store.glances.put(glance);
  }
  await h.engine.setGitHubWrites(true);
  await h.engine.sync({ maxAgentCalls: 0 });
  return h;
}

describe('Handled quietly: merged PRs with nothing to follow up', () => {
  it('marks the thread read when the glance after the merge looks safe, and sees the merge here', async () => {
    const pr = mergedPr();
    const h = await syncedWithGlance(pr, glanceFor(pr, 'LOOKS_SAFE', at(40)));

    expect(h.writer.calls).toEqual([`markThreadRead ${threadOf(pr).id}`]);
    expect(quietRows(h)).toEqual([expect.objectContaining({ prKey: pr.key, outcome: 'github', detail: 'merged, glance found nothing to follow up' })]);
    expect(h.store.events.listForPr(pr.key).find((event) => event.kind === 'merged_without_review')?.seenAt).not.toBeNull();
    expect(await h.engine.handledQuietly()).toEqual([expect.objectContaining({ prKey: pr.key, reason: 'merged_safe' })]);
  });

  it('marks a Not yours glance after the merge too', async () => {
    const pr = mergedPr();
    const h = await syncedWithGlance(pr, glanceFor(pr, 'NOT_YOURS', at(40)));

    expect(h.writer.calls).toEqual([`markThreadRead ${threadOf(pr).id}`]);
  });

  it('leaves it with a Look closer after the merge, a glance from before the merge, or none', async () => {
    const pr = mergedPr();
    for (const glance of [glanceFor(pr, 'LOOK_CLOSER', at(40)), glanceFor(pr, 'LOOKS_SAFE', at(20), 'OPEN'), null]) {
      const h = await syncedWithGlance(pr, glance);
      expect(h.writer.calls).toEqual([]);
      expect(quietRows(h)).toEqual([]);
    }
  });

  it('leaves it when the glance judged the open PR but was stored after the merge, and hides that verdict', async () => {
    const pr = mergedPr();
    const raced = { ...glanceFor(pr, 'LOOKS_SAFE', at(40), 'OPEN'), forYou: 'Approve if the workflow change is scoped.' };
    const h = await syncedWithGlance(pr, raced);

    expect(h.writer.calls).toEqual([]);
    expect((await h.engine.getPr(pr.key))?.glance).toBeNull();
  });

  it('leaves it when the glance did not record what it judged', async () => {
    const pr = mergedPr();
    const h = await syncedWithGlance(pr, glanceFor(pr, 'LOOKS_SAFE', at(40), null));

    expect(h.writer.calls).toEqual([]);
  });

  it('stores the judged state with the glance', async () => {
    const pr = mergedPr();
    const h = makeHarness({ writesEnabled: false });
    h.reader.addPr(pr, threadOf(pr));
    await h.engine.sync({ maxAgentCalls: 0 });
    h.store.glances.put(glanceFor(pr, 'LOOKS_SAFE', at(40), 'MERGED'));
    expect(h.store.glances.get(pr.key)?.judgedState).toBe('MERGED');
    h.store.glances.put(glanceFor(pr, 'LOOKS_SAFE', at(40), null));
    expect(h.store.glances.get(pr.key)?.judgedState).toBeNull();
  });

  it('leaves it while a person asked the viewer after the merge', async () => {
    const question = makeComment({ id: 'c-bob', author: 'bob', body: '@viewer any thoughts here?', createdAt: at(33) });
    const pr = { ...mergedPr(), comments: [question], updatedAt: at(33) };
    const h = await syncedWithGlance(pr, glanceFor(pr, 'LOOKS_SAFE', at(40)));

    expect(h.writer.calls).toEqual([]);
  });

  it('does nothing while GitHub writes are locked', async () => {
    const pr = mergedPr();
    const h = makeHarness({ writesEnabled: false });
    h.reader.addPr(pr, threadOf(pr));
    await h.engine.sync({ maxAgentCalls: 0 });
    h.store.glances.put(glanceFor(pr, 'LOOKS_SAFE', at(40)));
    await h.engine.sync({ maxAgentCalls: 0 });

    expect(h.writer.calls).toEqual([]);
    expect(h.store.pendingWrites.list()).toEqual([]);
  });
});

describe('verdicts from before the merge', () => {
  it('never shows a pre-merge verdict on a merged PR, and counts it as missing so the glance job writes one after the fact', async () => {
    const pr = mergedPr();
    const h = makeHarness({ writesEnabled: false });
    h.reader.addPr(pr, threadOf(pr));
    await h.engine.sync({ maxAgentCalls: 0 });
    h.store.glances.put({ ...glanceFor(pr, 'LOOKS_SAFE', at(20), 'OPEN'), forYou: 'Approve if the workflow change is scoped.' });

    const before = await h.engine.getPr(pr.key);
    expect(before?.glance).toBeNull();
    expect(before?.glanceState).not.toBe('ready');
    const topics = await h.engine.listTopics();
    const rows = (await Promise.all(topics.map((item) => h.engine.getTopic(item.topic.id)))).flatMap((topic) => topic?.tiles.flatMap((tile) => tile.prs) ?? []);
    expect(rows.find((row) => row.key === pr.key)).toMatchObject({ verdict: null, forYou: null });

    h.store.glances.put(glanceFor(pr, 'LOOKS_SAFE', at(40)));
    expect((await h.engine.getPr(pr.key))?.glance).toMatchObject({ verdict: 'LOOKS_SAFE', forYou: 'Nothing to follow up.' });
  });
});

describe('Handled quietly: closed without merging', () => {
  async function synced(pr: FullPr): Promise<Harness> {
    const h = makeHarness();
    h.reader.addPr(pr, threadOf(pr));
    await h.engine.sync({ maxAgentCalls: 0 });
    return h;
  }

  it('marks a closed PR thread read, even never read and with a person on it', async () => {
    const pr = closedPr();
    const h = await synced(pr);

    expect(h.writer.calls).toEqual([`markThreadRead ${threadOf(pr).id}`]);
    expect(quietRows(h)).toEqual([expect.objectContaining({ prKey: pr.key, detail: 'closed without merging' })]);
    expect(await h.engine.handledQuietly()).toEqual([expect.objectContaining({ prKey: pr.key, reason: 'closed' })]);
  });

  it('keeps the viewer own PR unread when someone else closed it, not when they closed it themselves', async () => {
    const closedByBob = await synced(closedPr({ author: viewer.login }, 'bob'));
    expect(closedByBob.writer.calls).toEqual([]);

    const own = closedPr({ author: viewer.login }, viewer.login);
    const closedByViewer = await synced(own);
    expect(closedByViewer.writer.calls).toEqual([`markThreadRead ${threadOf(own).id}`]);
  });

  it('keeps it unread while a personal ask after the close waits for an answer', async () => {
    const question = makeComment({ id: 'c-bob', author: 'bob', body: '@viewer should we reopen this?', createdAt: at(33) });
    const pr = closedPr({ comments: [question], updatedAt: at(33) });
    const h = await synced(pr);

    expect(h.writer.calls).toEqual([]);
  });
});
