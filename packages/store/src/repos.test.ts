import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { boardShape, type PrSet, type Topic } from '@postpile/core';
import { at, makeCommit, makeEvent, makePr, makeThreadFor } from '@postpile/core/fixtures';
import { Store } from './index.ts';
import { ASKS_AFTER_MERGE_SQL } from './repos/events.ts';

let store: Store;

beforeEach(() => {
  store = Store.open(':memory:');
});

afterEach(() => {
  store.close();
});

function makeTopic(overrides: Partial<Topic> = {}): Topic {
  return {
    id: 'topic-1',
    name: 'Move CI to Depot',
    summary: '',
    summaryInputHash: null,
    kind: 'project',
    retiredAt: null,
    area: null,
    tailoring: '',
    driver: 'alice',
    userRole: 'reviewer',
    status: 'active',
    createdAt: at(0),
    updatedAt: at(0),
    ...overrides,
  };
}

function makeSet(overrides: Partial<PrSet> = {}): PrSet {
  return {
    id: 'set-1',
    topicId: 'topic-1',
    title: 'Runner moves',
    take: 'all move jobs to depot',
    members: [
      { prKey: 'acme/app#1', reason: 'build job' },
      { prKey: 'acme/app#2', reason: 'test job' },
      { prKey: 'acme/app#3', reason: 'lint job' },
    ],
    removedKeys: [],
    status: 'active',
    inputHash: 'h1',
    createdAt: at(0),
    updatedAt: at(0),
    ...overrides,
  };
}

describe('MetaRepo', () => {
  it('stores and overwrites values', () => {
    expect(store.meta.get('etag')).toBeNull();
    store.meta.set('etag', 'W/"1"');
    store.meta.set('etag', 'W/"2"');
    expect(store.meta.get('etag')).toBe('W/"2"');
    store.meta.delete('etag');
    expect(store.meta.get('etag')).toBeNull();
  });
});

describe('NotificationRepo', () => {
  it('upserts threads and finds them by PR key', () => {
    const pr = makePr({ number: 7 });
    store.notifications.upsertMany([makeThreadFor(pr)]);
    store.notifications.upsertMany([makeThreadFor(pr, { reason: 'mention' })]);
    expect(store.notifications.list()).toHaveLength(1);
    expect(store.notifications.getByPrKey(pr.key)).toMatchObject({ reason: 'mention', unread: true });
    expect(store.notifications.getByPrKeys([pr.key, 'x/y#1']).size).toBe(1);
  });

  it('does not map non-PR threads to a PR key', () => {
    const release = { ...makeThreadFor(makePr()), id: 'rel', subjectType: 'Release', number: null };
    store.notifications.upsertMany([release]);
    expect(store.notifications.list()).toHaveLength(1);
    expect(store.notifications.getByPrKey('acme/app#1')).toBeNull();
  });

  it('mirrors a mark-read locally', () => {
    const thread = makeThreadFor(makePr());
    store.notifications.upsertMany([thread]);
    store.notifications.markRead(thread.id, at(5));
    expect(store.notifications.getByPrKey('acme/app#1')).toMatchObject({ unread: false, lastReadAt: at(5) });
  });
});

describe('PrRepo', () => {
  it('round-trips the full snapshot', () => {
    const pr = makePr({ number: 2, labels: ['devex'] });
    store.prs.upsert(pr, at(1));
    store.prs.upsert(makePr({ number: 1 }), at(1));
    store.prs.upsert(makePr({ number: 9, repo: 'acme/other' }), at(1));
    expect(store.prs.getFull(pr.key)).toEqual(pr);
    expect(store.prs.get(pr.key)).toEqual(boardShape(pr));
    expect(store.prs.get('nope/nope#1')).toBeNull();
    expect(store.prs.getFull('nope/nope#1')).toBeNull();
    expect(store.prs.getMany([pr.key, 'acme/other#9']).size).toBe(2);
    expect(store.prs.listAll()).toHaveLength(3);
  });

  it('reads the author from the header row', () => {
    store.prs.upsert(makePr({ number: 3, author: 'alice' }), at(1));
    expect(store.prs.authorOf('acme/app#3')).toBe('alice');
    expect(store.prs.authorOf('nope/nope#1')).toBeNull();
  });

  it('replaces the snapshot and reports updated_at per key', () => {
    store.prs.upsert(makePr({ updatedAt: at(1) }), at(1));
    store.prs.upsert(makePr({ updatedAt: at(2), title: 'renamed' }), at(2));
    expect(store.prs.get('acme/app#1')?.title).toBe('renamed');
    expect(store.prs.updatedAtByKey()).toEqual(new Map([['acme/app#1', at(2)]]));
  });

  it('serves a new snapshot after an upsert with the same fetched_at', () => {
    store.prs.upsert(makePr({ title: 'first' }), at(1));
    expect(store.prs.keepParsed(['acme/app#1']).get('acme/app#1')?.title).toBe('first');
    store.prs.upsert(makePr({ title: 'second' }), at(1));
    expect(store.prs.keepParsed(['acme/app#1']).get('acme/app#1')?.title).toBe('second');
    expect(store.prs.getMany(['acme/app#1']).get('acme/app#1')?.title).toBe('second');
  });

  it('keeps only the hot PRs parsed: the same objects again, the rest parsed per call', () => {
    store.prs.upsert(makePr({ number: 1 }), at(1));
    store.prs.upsert(makePr({ number: 2 }), at(1));
    const hot = store.prs.keepParsed(['acme/app#1']).get('acme/app#1');
    expect(store.prs.getMany(['acme/app#1']).get('acme/app#1')).toBe(hot);
    expect(store.prs.getMany(['acme/app#2']).get('acme/app#2')).not.toBe(store.prs.getMany(['acme/app#2']).get('acme/app#2'));
    // A new hot set lets the old one go.
    store.prs.keepParsed(['acme/app#2']);
    expect(store.prs.getMany(['acme/app#1']).get('acme/app#1')).not.toBe(hot);
  });

  it('lists every PR header, with the columns copied out of the snapshot and its newest event', () => {
    const merged = makePr({
      number: 2,
      title: 'Move CI to Depot',
      author: 'renovate[bot]',
      assignees: ['alice'],
      reviewerUsers: ['bob'],
      reviewerTeams: ['acme/team-devex'],
      codeOwnerReviewers: ['acme/team-devex'],
      state: 'MERGED',
      isDraft: true,
      headOid: 'abc123',
      mergedAt: at(5),
      previousBaseRefs: ['feat/base'],
      isCrossRepository: true,
    });
    store.prs.upsert(merged, at(6));
    store.prs.upsert(makePr({ number: 1 }), at(6));
    store.events.upsertDerived(merged.key, [makeEvent({ id: 'e1', prKey: merged.key, at: at(3) }), makeEvent({ id: 'e2', prKey: merged.key, at: at(4) })]);
    const headers = store.prs.listHeaders();
    expect(headers.map((pr) => pr.key)).toEqual(['acme/app#1', 'acme/app#2']);
    expect(headers[1]).toEqual({
      key: merged.key,
      ref: merged.ref,
      state: 'MERGED',
      isDraft: true,
      baseRef: merged.baseRef,
      headRef: merged.headRef,
      headOid: 'abc123',
      createdAt: merged.createdAt,
      updatedAt: merged.updatedAt,
      mergedAt: at(5),
      previousBaseRefs: ['feat/base'],
      isCrossRepository: true,
      title: 'Move CI to Depot',
      author: 'renovate[bot]',
      assignees: ['alice'],
      reviewerUsers: ['bob'],
      reviewerTeams: ['acme/team-devex'],
      codeOwnerReviewers: ['acme/team-devex'],
      lastEventAt: at(4),
    });
    expect(headers[0]?.lastEventAt).toBeNull();
  });

  it('keeps code owner requests missing apart from none', () => {
    store.prs.upsert(makePr({ number: 1, reviewerUsers: ['alice'], codeOwnerReviewers: [] }), at(1));
    store.prs.upsert(makePr({ number: 2, reviewerUsers: ['alice'], codeOwnerReviewers: ['alice'] }), at(1));
    store.prs.upsert(makePr({ number: 3, reviewerUsers: ['alice'] }), at(1));
    const prs = store.prs.getMany(['acme/app#1', 'acme/app#2', 'acme/app#3']);
    expect(prs.get('acme/app#1')?.codeOwnerReviewers).toEqual([]);
    expect(prs.get('acme/app#2')?.codeOwnerReviewers).toEqual(['alice']);
    expect(prs.get('acme/app#3')).not.toHaveProperty('codeOwnerReviewers');
  });

  it('reads the layer below an open PR body declares into its header, from the body as it is now', () => {
    store.prs.upsert(makePr({ number: 1 }), at(1));
    store.prs.upsert(makePr({ number: 2, body: 'Stacked on #1; the diff includes it.' }), at(1));
    store.prs.upsert(makePr({ number: 3, body: 'Stacked on #1', state: 'MERGED', mergedAt: at(1) }), at(1));
    store.prs.upsert(makePr({ number: 4, body: 'Based on the old parser.' }), at(1));
    expect(store.prs.listHeaders().map((pr) => [pr.ref.number, pr.declaredParent])).toEqual([
      [1, undefined],
      [2, 1],
      [3, undefined],
      [4, undefined],
    ]);

    store.prs.upsert(makePr({ number: 2, body: 'No longer stacked.' }), at(2));
    expect(store.prs.listHeaders()[1]?.declaredParent).toBeUndefined();
  });

  it('reads "depends on" as a merge order until the two PRs share a stored commit', () => {
    store.prs.upsert(makePr({ number: 1, commits: [makeCommit({ oid: 'api' })] }), at(1));
    store.prs.upsert(makePr({ number: 2, body: 'Depends on #1', commits: [makeCommit({ oid: 'ui' })] }), at(1));
    store.prs.upsert(makePr({ number: 3, body: 'Depends on #9' }), at(1));
    const shape = () => store.prs.listHeaders().map((pr) => [pr.ref.number, pr.declaredParent, pr.dependsOn]);
    expect(shape()).toEqual([
      [1, undefined, undefined],
      [2, undefined, 1],
      [3, undefined, 9],
    ]);

    // Once the commits show #2 is built on #1, the next read links it: nothing else needs to run.
    store.prs.upsert(makePr({ number: 2, body: 'Depends on #1', commits: [makeCommit({ oid: 'api' }), makeCommit({ oid: 'ui' })] }), at(2));
    expect(shape()[1]).toEqual([2, 1, undefined]);
  });

  it('writes header and snapshot together: a failed snapshot write rolls the header back', () => {
    store.prs.upsert(makePr({ title: 'Before' }), at(1));
    store.db.exec("CREATE TRIGGER fail_snapshot BEFORE UPDATE ON pr_snapshot BEGIN SELECT RAISE(ABORT, 'disk full'); END");

    expect(() => store.prs.upsert(makePr({ title: 'After' }), at(2))).toThrow('disk full');

    expect(store.prs.listHeaders()[0]?.title).toBe('Before');
    expect(store.prs.fetchedAt('acme/app#1')).toBe(at(1));
    expect(store.prs.get('acme/app#1')?.title).toBe('Before');
  });

  it('takes a header without its snapshot for not stored, so the sync fetches it again', () => {
    store.prs.upsert(makePr({ number: 1 }), at(1));
    store.prs.upsert(makePr({ number: 2 }), at(1));
    const cached = store.prs.keepParsed(['acme/app#1', 'acme/app#2']);
    expect(cached.size).toBe(2);
    store.db.exec("DELETE FROM pr_snapshot WHERE key = 'acme/app#1'");

    expect(store.prs.get('acme/app#1')).toBeNull();
    expect([...store.prs.keepParsed(['acme/app#1', 'acme/app#2']).keys()]).toEqual(['acme/app#2']);
    expect([...store.prs.getMany(['acme/app#1']).keys()]).toEqual([]);
    expect(store.prs.fetchedAt('acme/app#1')).toBeNull();
    expect([...store.prs.fetchedAtByKey().keys()]).toEqual(['acme/app#2']);
    expect([...store.prs.updatedAtByKey().keys()]).toEqual(['acme/app#2']);
  });

  it('ignores a snapshot without its header', () => {
    store.prs.upsert(makePr({ number: 1 }), at(1));
    store.db.exec("DELETE FROM pr WHERE key = 'acme/app#1'");

    expect(store.prs.get('acme/app#1')).toBeNull();
    expect(store.prs.getMany(['acme/app#1']).size).toBe(0);
    expect(store.prs.keys()).toEqual([]);
    expect(store.prs.listHeaders()).toEqual([]);
    expect(store.prs.fetchedAtByKey().size).toBe(0);
  });

  it('deletes header, snapshot and the cached copy together', () => {
    store.prs.upsert(makePr({ number: 1 }), at(1));
    store.prs.keepParsed(['acme/app#1']);

    store.prs.delete('acme/app#1');

    expect(store.prs.keepParsed(['acme/app#1']).size).toBe(0);
    expect(store.db.prepare('SELECT COUNT(*) AS n FROM pr_snapshot').get()).toEqual({ n: 0 });
    expect(store.prs.keys()).toEqual([]);
  });

  it('reads the newest event time per header from the (pr_key, at, id) index', () => {
    const plan = store.db
      .prepare('EXPLAIN QUERY PLAN SELECT key, (SELECT max(at) FROM pr_event WHERE pr_event.pr_key = pr.key) AS last_event_at FROM pr ORDER BY repo, number')
      .all() as Array<{ detail: string }>;
    const details = plan.map((row) => row.detail).join('\n');
    expect(details).toContain('pr_event_pr_key_at_id');
    expect(details).not.toContain('pr_snapshot');
  });

  it('lists every snapshot when the cache fills in several chunks', () => {
    for (let number = 1; number <= 450; number++) {
      store.prs.upsert(makePr({ number }), at(1));
    }
    expect(store.prs.listAll().map((pr) => pr.ref.number)).toEqual(Array.from({ length: 450 }, (_, index) => index + 1));
  });

  it('sees snapshots written by another connection', () => {
    const dir = mkdtempSync(join(tmpdir(), 'postpile-prs-'));
    const reader = Store.open(join(dir, 'db.sqlite'));
    const writer = Store.open(join(dir, 'db.sqlite'));
    try {
      writer.prs.upsert(makePr({ title: 'first' }), at(1));
      expect(reader.prs.keepParsed(['acme/app#1']).get('acme/app#1')?.title).toBe('first');
      writer.prs.upsert(makePr({ title: 'second' }), at(2));
      expect(reader.prs.keepParsed(['acme/app#1']).get('acme/app#1')?.title).toBe('second');
    } finally {
      reader.close();
      writer.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('PullInRepo', () => {
  it('stores a stack layer with its anchor and replaces it when found again', () => {
    store.pullIns.put({ prKey: 'acme/app#1', anchorPrKey: 'acme/app#2', reason: 'stack layer below #2', pulledAt: at(1) });
    store.pullIns.put({ prKey: 'acme/app#1', anchorPrKey: 'acme/app#3', reason: 'stack layer below #3', pulledAt: at(2) });

    expect(store.pullIns.get('acme/app#1')).toEqual({ prKey: 'acme/app#1', anchorPrKey: 'acme/app#3', reason: 'stack layer below #3', pulledAt: at(2) });
    expect([...store.pullIns.listAll().keys()]).toEqual(['acme/app#1']);
    expect(store.pullIns.get('acme/app#9')).toBeNull();
  });
});

describe('EventRepo', () => {
  const key = 'acme/app#1';

  it('finds merged PRs with a personal ask made after the merge', () => {
    const merged = { state: 'MERGED' as const, mergedAt: at(5) };
    const loud = { ruleLoudness: 'loud' as const };
    store.prs.upsert(makePr({ number: 1, ...merged }), at(9));
    store.prs.upsert(makePr({ number: 2, ...merged }), at(9));
    store.prs.upsert(makePr({ number: 3 }), at(9));
    store.prs.upsert(makePr({ number: 4, ...merged }), at(9));
    store.events.upsertDerived('acme/app#1', [makeEvent({ id: 'b1', prKey: 'acme/app#1', kind: 'question_to_user', at: at(6), ...loud })]);
    store.events.upsertDerived('acme/app#2', [makeEvent({ id: 'b2', prKey: 'acme/app#2', kind: 'mention', at: at(4), ...loud })]);
    store.events.upsertDerived('acme/app#3', [makeEvent({ id: 'b3', prKey: 'acme/app#3', kind: 'mention', at: at(6), ...loud })]);
    store.events.upsertDerived('acme/app#4', [makeEvent({ id: 'b4', prKey: 'acme/app#4', kind: 'team_mention', at: at(6), ...loud })]);

    expect([...store.events.prKeysWithAsksAfterMerge('alice')]).toEqual(['acme/app#1']);
  });

  it('counts a comment edited after the merge to mention the viewer as an ask, not any other edit', () => {
    const merged = { state: 'MERGED' as const, mergedAt: at(5) };
    store.prs.upsert(makePr({ number: 1, ...merged }), at(9));
    store.prs.upsert(makePr({ number: 2, ...merged }), at(9));
    const mentionEdit = { kind: 'comment_edited' as const, at: at(6), ruleLoudness: 'loud' as const, ruleReason: 'edited to mention you' };
    store.events.upsertDerived('acme/app#1', [makeEvent({ id: 'e1', prKey: 'acme/app#1', ...mentionEdit })]);
    store.events.upsertDerived('acme/app#2', [makeEvent({ id: 'e2', prKey: 'acme/app#2', kind: 'comment_edited', at: at(6), ruleReason: 'edited a comment' })]);

    expect([...store.events.prKeysWithAsksAfterMerge('alice')]).toEqual(['acme/app#1']);
  });

  it('leaves out post-merge asks the viewer answered, demoted ones and automation, seeking each merged PR through the index', () => {
    const merged = { state: 'MERGED' as const, mergedAt: at(5) };
    const ask = { kind: 'mention' as const, at: at(6), ruleLoudness: 'loud' as const };
    for (const number of [1, 2, 3, 4, 5]) {
      store.prs.upsert(makePr({ number, ...merged }), at(9));
    }
    store.events.upsertDerived('acme/app#1', [
      makeEvent({ id: 'f1', prKey: 'acme/app#1', ...ask }),
      makeEvent({ id: 'f1-reply', prKey: 'acme/app#1', kind: 'comment', actor: 'Alice', at: at(7) }),
    ]);
    store.events.upsertDerived('acme/app#2', [
      makeEvent({ id: 'f2', prKey: 'acme/app#2', ...ask }),
      makeEvent({ id: 'f2-bot-talk', prKey: 'acme/app#2', kind: 'comment', actor: 'alice', at: at(7), chatter: true }),
    ]);
    store.events.upsertDerived('acme/app#3', [makeEvent({ id: 'f3', prKey: 'acme/app#3', ...ask })]);
    store.events.setOverride('f3', { loudness: 'quiet', reason: 'just a thank-you', by: 'agent' });
    store.events.upsertDerived('acme/app#4', [makeEvent({ id: 'f4', prKey: 'acme/app#4', ...ask, actor: 'acme-bot', isBot: true })]);
    store.events.upsertDerived('acme/app#5', [
      makeEvent({ id: 'f5', prKey: 'acme/app#5', ...ask }),
      makeEvent({ id: 'f5-earlier', prKey: 'acme/app#5', kind: 'comment', actor: 'alice', at: at(5) }),
    ]);

    // #2: bot talk answers nobody; #5: the viewer's comment came before the ask.
    expect([...store.events.prKeysWithAsksAfterMerge('alice')].sort()).toEqual(['acme/app#2', 'acme/app#5']);
    const plan = store.db.prepare(`EXPLAIN QUERY PLAN ${ASKS_AFTER_MERGE_SQL}`).all('alice', 'alice') as Array<{ detail: string }>;
    expect(plan.map((row) => row.detail)).toContain('SEARCH e USING INDEX pr_event_pr_key_at_id (pr_key=? AND at>?)');
  });

  it('finds the PRs with an event aimed at the viewer in person, through the partial index', () => {
    store.events.upsertDerived('acme/app#1', [makeEvent({ id: 'a1', prKey: 'acme/app#1', kind: 'reply_to_user' })]);
    store.events.upsertDerived('acme/app#2', [makeEvent({ id: 'a2', prKey: 'acme/app#2', kind: 'review_requested', ruleReason: 'review requested from you' })]);
    store.events.upsertDerived('acme/app#3', [makeEvent({ id: 'a3', prKey: 'acme/app#3', kind: 'review_requested', ruleReason: 'review requested from someone else' })]);
    store.events.upsertDerived('acme/app#4', [makeEvent({ id: 'a4', prKey: 'acme/app#4', kind: 'commits_pushed', ruleReason: 'addressed your changes' })]);
    // A review request is no personal ask here, even "from you": that rule reason covers the viewer's teams too.
    expect([...store.events.prKeysWithPersonalAsks()].sort()).toEqual(['acme/app#1', 'acme/app#4']);
    const plan = store.db
      .prepare(
        `EXPLAIN QUERY PLAN SELECT DISTINCT pr_key FROM pr_event
       WHERE kind IN ('mention', 'reply_to_user', 'question_to_user') OR rule_reason = 'addressed your changes'`,
      )
      .all() as Array<{ detail: string }>;
    expect(plan.map((row) => row.detail).join('\n')).toContain('pr_event_personal_ask');
  });

  it('returns only new ids and keeps seen and override state across re-derivation', () => {
    const first = makeEvent({ id: 'e1', at: at(1) });
    expect(store.events.upsertDerived(key, [first])).toEqual(['e1']);
    store.events.markSeen(['e1'], at(2));
    store.events.setOverride('e1', { loudness: 'muted', reason: 'noise', by: 'agent' });

    const again = makeEvent({ id: 'e1', at: at(1), summary: 'edited' });
    const second = makeEvent({ id: 'e2', at: at(3) });
    expect(store.events.upsertDerived(key, [again, second])).toEqual(['e2']);

    const [e1, e2] = store.events.listForPr(key);
    expect(e1).toMatchObject({
      id: 'e1',
      summary: 'edited',
      seenAt: at(2),
      override: { loudness: 'muted', reason: 'noise', by: 'agent' },
    });
    expect(e2).toMatchObject({ id: 'e2', seenAt: null, override: null });
  });

  it('drops events the new snapshot no longer produces', () => {
    store.events.upsertDerived(key, [makeEvent({ id: 'e1' }), makeEvent({ id: 'e2' })]);
    store.events.upsertDerived(key, [makeEvent({ id: 'e2' })]);
    expect(store.events.listForPr(key).map((e) => e.id)).toEqual(['e2']);
  });

  it('keeps the first seen time and can clear it for undo', () => {
    store.events.upsertDerived(key, [makeEvent({ id: 'e1' })]);
    store.events.markSeen(['e1'], at(2));
    store.events.markSeen(['e1'], at(9));
    expect(store.events.listForPr(key)[0]?.seenAt).toBe(at(2));
    store.events.clearSeen(['e1']);
    expect(store.events.listForPr(key)[0]?.seenAt).toBeNull();
  });

  it('clears an override (unmute)', () => {
    store.events.upsertDerived(key, [makeEvent({ id: 'e1' })]);
    store.events.setOverride('e1', { loudness: 'muted', reason: 'noise', by: 'agent' });
    store.events.setOverride('e1', null);
    expect(store.events.listForPr(key)[0]?.override).toBeNull();
  });

  it('lists events for many PRs, oldest first, with empty lists for PRs without events', () => {
    store.events.upsertDerived(key, [makeEvent({ id: 'b', at: at(5) }), makeEvent({ id: 'a', at: at(1) })]);
    const map = store.events.listForPrs([key, 'acme/app#2']);
    expect(map.get(key)?.map((e) => e.id)).toEqual(['a', 'b']);
    expect(map.get('acme/app#2')).toEqual([]);
  });
});

describe('UserPrStateRepo', () => {
  it('tracks approval and handled state independently', () => {
    const key = 'acme/app#1';
    store.userPrStates.markHandled(key, at(1));
    store.userPrStates.markApproved(key, 'abc', at(2));
    expect(store.userPrStates.get(key)).toEqual({
      prKey: key,
      approvedAt: at(2),
      approvedCommitOid: 'abc',
      handledAt: at(1),
    });
    store.userPrStates.clearHandled(key);
    expect(store.userPrStates.get(key)?.handledAt).toBeNull();
    expect(store.userPrStates.getMany([key, 'x/y#2']).size).toBe(1);
  });
});

describe('ActionLogRepo', () => {
  const base = { at: at(1), origin: 'tile', outcome: 'queued', threadId: 't1', prKey: 'a/b#1', tileId: 'pr:a/b#1', batch: 'b1', detail: '' } as const;

  it('keeps the newest entry per thread and PR and the first per batch', () => {
    const first = store.actionLog.add({ ...base, action: 'mark_read' });
    const sent = store.actionLog.add({ ...base, action: 'mark_read', origin: 'queue', outcome: 'github', at: at(2) });
    store.actionLog.add({ ...base, action: 'undo_mark_read', threadId: null, batch: null, origin: 'debug', outcome: 'local', at: at(3) });
    expect(store.actionLog.latestByThread().get('t1')?.id).toBe(sent);
    expect(store.actionLog.latestByPrKey().get('a/b#1')?.action).toBe('undo_mark_read');
    expect(store.actionLog.firstOfBatches().get('b1')?.id).toBe(first);
    expect(store.actionLog.listRecent(2).map((entry) => entry.action)).toEqual(['undo_mark_read', 'mark_read']);
  });

  it('lists one origin after a time, newest first', () => {
    store.actionLog.add({ ...base, action: 'mark_read', origin: 'quiet', outcome: 'github', at: at(1) });
    const newer = store.actionLog.add({ ...base, action: 'mark_read', origin: 'quiet', outcome: 'github', at: at(3) });
    const newest = store.actionLog.add({ ...base, action: 'mark_read', origin: 'quiet', outcome: 'github', at: at(4) });
    store.actionLog.add({ ...base, action: 'mark_read', origin: 'tile', at: at(5) });
    expect(store.actionLog.listByOriginSince('quiet', at(2)).map((entry) => entry.id)).toEqual([newest, newer]);
  });

  it('finds the newest entry of one origin and action per thread, by thread id', () => {
    store.actionLog.add({ ...base, action: 'mark_read', origin: 'quiet', outcome: 'failed', at: at(1) });
    const newest = store.actionLog.add({ ...base, action: 'mark_read', origin: 'quiet', outcome: 'github', at: at(2) });
    store.actionLog.add({ ...base, action: 'mark_read', origin: 'tile', outcome: 'github', at: at(3) });
    store.actionLog.add({ ...base, threadId: 't2', action: 'mark_read', origin: 'tile', outcome: 'github', at: at(3) });
    const found = store.actionLog.newestForThreads(['t1', 't2', 't3'], 'quiet', 'mark_read');
    expect([...found.keys()]).toEqual(['t1']);
    expect(found.get('t1')?.id).toBe(newest);
  });
});

describe('TopicRepo and memberships', () => {
  it('creates, updates and lists topics', () => {
    store.topics.create(makeTopic());
    store.topics.create(makeTopic({ id: 'topic-2', name: 'Old', createdAt: at(1) }));
    store.topics.updateSummary('topic-1', 'Moving CI', 'sh1', at(2));
    store.topics.setTailoring('topic-1', 'Only flag runner cost changes', at(3));
    store.topics.rename('topic-1', 'Depot migration', at(4));
    store.topics.setDriverAndRole('topic-1', 'bob', 'driver', at(5));
    store.topics.setStatus('topic-2', { status: 'archived', retiredAt: null }, at(6));
    expect(store.topics.get('topic-1')).toMatchObject({
      name: 'Depot migration',
      summary: 'Moving CI',
      summaryInputHash: 'sh1',
      tailoring: 'Only flag runner cost changes',
      driver: 'bob',
      userRole: 'driver',
      updatedAt: at(5),
    });
    expect(store.topics.list().map((t) => t.id)).toEqual(['topic-1', 'topic-2']);
    expect(store.topics.listActive().map((t) => t.id)).toEqual(['topic-1']);
  });

  it('assigns PRs, lists unassigned ones, and moves them on merge', () => {
    store.topics.create(makeTopic());
    store.topics.create(makeTopic({ id: 'topic-2' }));
    store.prs.upsert(makePr({ number: 1 }), at(0));
    store.prs.upsert(makePr({ number: 2 }), at(0));
    store.memberships.assign({
      prKey: 'acme/app#1',
      topicId: 'topic-1',
      assignedBy: 'agent',
      reason: 'depot',
      createdAt: at(1),
    });
    expect(store.memberships.listUnassignedPrKeys()).toEqual(['acme/app#2']);
    store.memberships.assign({
      prKey: 'acme/app#1',
      topicId: 'topic-2',
      assignedBy: 'user',
      reason: 'moved',
      createdAt: at(2),
    });
    expect(store.memberships.get('acme/app#1')).toMatchObject({ topicId: 'topic-2', assignedBy: 'user' });
    store.memberships.moveAll('topic-2', 'topic-1');
    expect(store.memberships.listForTopic('topic-1').map((m) => m.prKey)).toEqual(['acme/app#1']);
    store.memberships.remove('acme/app#1');
    expect(store.memberships.listAll()).toEqual([]);
  });

  it('refuses a membership for a topic that does not exist', () => {
    expect(() =>
      store.memberships.assign({ prKey: 'a/b#1', topicId: 'ghost', assignedBy: 'agent', reason: '', createdAt: at(0) }),
    ).toThrow();
  });
});

describe('TopicProposalRepo', () => {
  it('stores proposals and decides each only once', () => {
    store.proposals.add({
      id: 'p1',
      kind: 'new_topic',
      topicId: null,
      name: 'Flaky tests',
      intoTopicId: null,
      fromArea: null,
      prKeys: ['acme/app#1'],
      reason: 'three PRs fix flakes',
      status: 'pending',
      createdAt: at(0),
      decidedAt: null,
      source: 'consolidation',
      client: null,
    });
    store.proposals.add({
      id: 'p2',
      kind: 'merge',
      topicId: 'topic-2',
      name: null,
      intoTopicId: 'topic-1',
      fromArea: null,
      prKeys: [],
      reason: 'same work',
      status: 'pending',
      createdAt: at(1),
      decidedAt: null,
      source: 'consolidation',
      client: null,
    });
    expect(store.proposals.get('p1')?.prKeys).toEqual(['acme/app#1']);
    expect(store.proposals.listPendingForTopic('topic-1').map((p) => p.id)).toEqual(['p2']);
    store.proposals.decide('p1', 'accepted', at(2));
    store.proposals.decide('p1', 'rejected', at(3));
    expect(store.proposals.get('p1')).toMatchObject({ status: 'accepted', decidedAt: at(2) });
    expect(store.proposals.listPending().map((p) => p.id)).toEqual(['p2']);
  });

  it('reopens only a rejected proposal', () => {
    const base = { kind: 'rename' as const, topicId: 'topic-1', name: 'One', intoTopicId: null, fromArea: null, prKeys: [], reason: 'clearer', status: 'pending' as const, decidedAt: null, createdAt: at(0), source: 'consolidation' as const, client: null };
    store.proposals.add({ ...base, id: 'r1' });
    store.proposals.add({ ...base, id: 'a1' });
    store.proposals.decide('r1', 'rejected', at(1));
    store.proposals.decide('a1', 'accepted', at(1));
    store.proposals.reopen('r1');
    store.proposals.reopen('a1');
    expect(store.proposals.get('r1')).toMatchObject({ status: 'pending', decidedAt: null });
    expect(store.proposals.get('a1')).toMatchObject({ status: 'accepted' });
  });

  it('keeps who filed a proposal and lists outside ones and recent decisions', () => {
    const base = { kind: 'rename' as const, intoTopicId: null, fromArea: null, prKeys: [], reason: 'clearer', status: 'pending' as const, decidedAt: null };
    store.proposals.add({ ...base, id: 'c1', topicId: 'topic-1', name: 'One', createdAt: at(0), source: 'consolidation', client: null });
    store.proposals.add({ ...base, id: 'a1', topicId: 'topic-1', name: 'Uno', createdAt: at(1), source: 'agent', client: 'claude-code', by: 'ph3 session' });
    store.proposals.add({ ...base, id: 'a2', topicId: 'topic-1', name: 'Eins', createdAt: at(2), source: 'agent', client: 'codex-mcp-client' });
    expect(store.proposals.get('a1')).toMatchObject({ source: 'agent', client: 'claude-code', by: 'ph3 session' });
    expect(store.proposals.get('c1')).toMatchObject({ source: 'consolidation', client: null, by: null });
    expect(store.proposals.listPendingFromAgents().map((p) => p.id)).toEqual(['a1', 'a2']);
    expect(store.proposals.countFromAgentsSince(at(2))).toBe(1);

    store.proposals.decide('a1', 'rejected', at(5));
    store.proposals.decide('c1', 'accepted', at(6));
    expect(store.proposals.listDecidedForTopic('topic-1', at(0)).map((p) => p.id)).toEqual(['c1', 'a1']);
    expect(store.proposals.listDecidedForTopic('topic-1', at(6)).map((p) => p.id)).toEqual(['c1']);
    expect(store.proposals.listPendingFromAgents().map((p) => p.id)).toEqual(['a2']);

    store.proposals.add({ ...base, id: 'm1', kind: 'merge', topicId: 'topic-2', name: null, intoTopicId: 'topic-1', createdAt: at(7), source: 'agent', client: 'claude-code' });
    store.proposals.decide('m1', 'accepted', at(8));
    expect(store.proposals.listDecidedForTopic('topic-1', at(6)).map((p) => p.id)).toEqual(['m1', 'c1']);
    expect(store.proposals.listDecidedForTopic('topic-2', at(6)).map((p) => p.id)).toEqual(['m1']);
  });

  it('lists accepted merges only, oldest decision first', () => {
    const base = { kind: 'merge' as const, name: null, fromArea: null, prKeys: [], reason: 'same work', status: 'pending' as const, decidedAt: null, source: 'consolidation' as const, client: null };
    store.proposals.add({ ...base, id: 'm1', topicId: 'topic-2', intoTopicId: 'topic-1', createdAt: at(0) });
    store.proposals.add({ ...base, id: 'm2', topicId: 'topic-3', intoTopicId: 'topic-1', createdAt: at(1) });
    store.proposals.add({ ...base, id: 'm3', topicId: 'topic-4', intoTopicId: 'topic-1', createdAt: at(2) });
    store.proposals.add({ ...base, kind: 'rename', id: 'r1', topicId: 'topic-1', name: 'One', intoTopicId: null, createdAt: at(3) });
    store.proposals.decide('m2', 'accepted', at(4));
    store.proposals.decide('m1', 'accepted', at(5));
    store.proposals.decide('m3', 'rejected', at(6));
    store.proposals.decide('r1', 'accepted', at(7));

    expect(store.proposals.listAcceptedMerges().map((p) => p.id)).toEqual(['m2', 'm1']);
  });
});

describe('PrSetRepo', () => {
  beforeEach(() => {
    store.topics.create(makeTopic());
  });

  it('saves a set with ordered members and replaces them on save', () => {
    store.sets.save(makeSet());
    expect(store.sets.get('set-1')?.members.map((m) => m.reason)).toEqual(['build job', 'test job', 'lint job']);
    store.sets.save(makeSet({ members: [{ prKey: 'acme/app#3', reason: 'lint' }], inputHash: 'h2' }));
    expect(store.sets.get('set-1')).toMatchObject({ inputHash: 'h2', members: [{ prKey: 'acme/app#3' }] });
  });

  it('drops a member on "not related" and dissolves the set below two members', () => {
    store.sets.save(makeSet());
    store.sets.removeMember('set-1', 'acme/app#2', at(1));
    expect(store.sets.get('set-1')).toMatchObject({ status: 'active', removedKeys: ['acme/app#2'] });
    expect(store.sets.get('set-1')?.members.map((m) => m.prKey)).toEqual(['acme/app#1', 'acme/app#3']);
    // A save that lists the removed PR again does not bring it back.
    store.sets.save(makeSet({ inputHash: 'h2' }));
    expect(store.sets.get('set-1')?.members.map((m) => m.prKey)).toEqual(['acme/app#1', 'acme/app#3']);
    store.sets.removeMember('set-1', 'acme/app#3', at(2));
    expect(store.sets.get('set-1')).toMatchObject({ status: 'dissolved', updatedAt: at(2) });
    expect(store.sets.listActiveForTopic('topic-1')).toEqual([]);
    expect(store.sets.listForTopic('topic-1')).toHaveLength(1);
  });

  it('closes a set once, keeps it among the active tiles, and a save leaves it closed', () => {
    store.sets.save(makeSet());
    expect(store.sets.get('set-1')?.closedAt).toBeNull();
    store.sets.close('set-1', at(1));
    store.sets.close('set-1', at(2));
    expect(store.sets.get('set-1')).toMatchObject({ status: 'active', closedAt: at(1) });
    expect(store.sets.listActiveForTopic('topic-1').map((set) => set.id)).toEqual(['set-1']);
    expect(store.sets.listActiveForPr('acme/app#1').map((set) => set.id)).toEqual(['set-1']);
    store.sets.save(makeSet({ title: 'Renamed', updatedAt: at(3) }));
    expect(store.sets.get('set-1')?.closedAt).toBe(at(1));
  });

  it('keeps dissolved sets, and finds active sets by PR', () => {
    store.sets.save(makeSet());
    store.sets.save(makeSet({ id: 'set-2', members: [{ prKey: 'acme/app#1', reason: 'x' }] }));
    store.sets.dissolve('set-2', at(1));
    expect(store.sets.listActiveForPr('acme/app#1').map((s) => s.id)).toEqual(['set-1']);
    expect(store.sets.get('set-2')?.members).toHaveLength(1);
  });
});

describe('GlanceRepo', () => {
  it('keeps the latest glance per PR', () => {
    const glance = {
      prKey: 'acme/app#1',
      verdict: 'LOOKS_SAFE' as const,
      forYou: 'Runner label change only.',
      does: 'Moves tests to depot',
      risk: 'low',
      othersSaid: 'bob approved',
      keyFiles: [{ path: 'src/app.ts', why: 'the new branch' }],
      pullInReason: null,
      dossierVersion: 3,
      inputHash: 'h1',
      model: 'claude-haiku-4-5',
      createdAt: at(0),
    };
    store.glances.put(glance);
    store.glances.put({ ...glance, verdict: 'LOOK_CLOSER', inputHash: 'h2' });
    expect(store.glances.get(glance.prKey)).toMatchObject({ verdict: 'LOOK_CLOSER', inputHash: 'h2', dossierVersion: 3 });
    expect(store.glances.getMany([glance.prKey, 'x/y#1']).size).toBe(1);
    expect(store.glances.get('x/y#1')).toBeNull();
  });

  it('keeps the claim basis, and a rewrite without one clears it', () => {
    const glance = {
      prKey: 'acme/app#2',
      verdict: 'LOOK_CLOSER' as const,
      forYou: 'The description may not cover the workflow change.',
      does: 'Moves tests to depot',
      risk: 'medium - runner change',
      othersSaid: 'nobody yet',
      keyFiles: [],
      pullInReason: null,
      dossierVersion: null,
      inputHash: 'h1',
      model: 'claude-sonnet-5-5',
      createdAt: at(0),
    };
    // A glance from before g3: no basis at all.
    store.glances.put(glance);
    expect(store.glances.get(glance.prKey)?.basis).toBeNull();
    const basis = { risk: { checked: true, note: 'changed files' }, verdict: { checked: false, note: 'inferred from the description' } };
    store.glances.put({ ...glance, basis });
    expect(store.glances.get(glance.prKey)?.basis).toEqual(basis);
    store.glances.put({ ...glance, basis: null });
    expect(store.glances.get(glance.prKey)?.basis).toBeNull();
  });
});

describe('SnoozeRepo', () => {
  it('stores one snooze per PR with its condition', () => {
    store.snoozes.put({ prKey: 'a/b#1', condition: { kind: 'new_push' }, since: at(0) });
    store.snoozes.put({ prKey: 'a/b#1', condition: { kind: 'until_time', until: at(60) }, since: at(1) });
    expect(store.snoozes.list()).toEqual([{ prKey: 'a/b#1', condition: { kind: 'until_time', until: at(60) }, since: at(1) }]);
    store.snoozes.remove('a/b#1');
    expect(store.snoozes.list()).toEqual([]);
  });

  it('reads a mute back as a mute', () => {
    store.snoozes.put({ prKey: 'a/b#1', condition: { kind: 'muted' }, since: at(0) });
    expect(store.snoozes.get('a/b#1')).toEqual({ prKey: 'a/b#1', condition: { kind: 'muted' }, since: at(0) });
  });

  it('reads a condition this build no longer offers, or cannot read, as a time that passed at the start', () => {
    const insert = store.db.prepare('INSERT INTO pr_snooze (pr_key, condition_json, since) VALUES (?, ?, ?)');
    insert.run('a/b#1', '{"kind":"ci_green"}', at(5));
    insert.run('a/b#2', '{"kind":"until_time"}', at(6));
    insert.run('a/b#3', 'not json', at(7));
    insert.run('a/b#4', 'null', at(8));
    expect(store.snoozes.list().map((snooze) => [snooze.prKey, snooze.condition])).toEqual([
      ['a/b#1', { kind: 'until_time', until: at(5) }],
      ['a/b#2', { kind: 'until_time', until: at(6) }],
      ['a/b#3', { kind: 'until_time', until: at(7) }],
      ['a/b#4', { kind: 'until_time', until: at(8) }],
    ]);
  });
});

describe('FeedbackRepo', () => {
  it('returns the newest N per topic and across topics', () => {
    const base = { tileId: null, prKey: null, setId: null, eventId: null, note: '' };
    store.feedback.add({ ...base, kind: 'not_mine', topicId: 'topic-1', createdAt: at(1) });
    store.feedback.add({ ...base, kind: 'wrong_topic', topicId: 'topic-2', createdAt: at(2) });
    const last = store.feedback.add({ ...base, kind: 'not_related', topicId: 'topic-1', prKey: 'a/b#1', createdAt: at(3) });
    expect(last.id).toBeGreaterThan(0);
    expect(store.feedback.recentForTopic('topic-1', 10).map((f) => f.kind)).toEqual(['not_related', 'not_mine']);
    expect(store.feedback.recentForTopic('topic-1', 1).map((f) => f.kind)).toEqual(['not_related']);
    expect(store.feedback.recent(2).map((f) => f.kind)).toEqual(['not_related', 'wrong_topic']);
    expect(store.feedback.listForPr('a/b#1')).toHaveLength(1);
    store.feedback.delete(last.id);
    expect(store.feedback.recentForTopic('topic-1', 10).map((f) => f.kind)).toEqual(['not_mine']);
  });

  it('lists every row of one kind, oldest first', () => {
    const base = { tileId: null, setId: null, eventId: null, note: '' };
    store.feedback.add({ ...base, kind: 'wrong_topic', topicId: 'topic-2', prKey: 'a/b#2', createdAt: at(2) });
    store.feedback.add({ ...base, kind: 'not_mine', topicId: 'topic-1', prKey: 'a/b#1', createdAt: at(1) });
    store.feedback.add({ ...base, kind: 'wrong_topic', topicId: 'topic-1', prKey: 'a/b#1', createdAt: at(0) });

    expect(store.feedback.listAllOfKind('wrong_topic').map((f) => [f.prKey, f.topicId])).toEqual([
      ['a/b#1', 'topic-1'],
      ['a/b#2', 'topic-2'],
    ]);
  });
});

describe('ChatRepo', () => {
  it('appends messages and lists them oldest first', () => {
    store.chat.add({ tileId: 't1', topicId: 'topic-1', role: 'user', text: 'why is this mine?', createdAt: at(0) });
    const reply = store.chat.add({ tileId: 't1', topicId: 'topic-1', role: 'agent', text: 'team review', createdAt: at(1) });
    store.chat.add({ tileId: 't2', topicId: 'topic-1', role: 'user', text: 'other', createdAt: at(2) });
    expect(reply.id).toBeGreaterThan(0);
    expect(store.chat.listForTile('t1').map((m) => m.role)).toEqual(['user', 'agent']);
    expect(store.chat.get(reply.id)?.text).toBe('team review');
    expect(store.chat.get(999)).toBeNull();
  });

  it('moves a merged topic\'s messages and its topic chat to the target', () => {
    store.chat.add({ tileId: 'topic:old', topicId: 'old', role: 'user', text: 'first', createdAt: at(0) });
    store.chat.add({ tileId: 'topic:new', topicId: 'new', role: 'user', text: 'second', createdAt: at(1) });
    store.chat.add({ tileId: 'pr:a/b#1', topicId: 'old', role: 'user', text: 'tile', createdAt: at(2) });

    store.chat.moveTopic('old', 'new', 'topic:old', 'topic:new');

    expect(store.chat.listForTile('topic:new').map((m) => m.text)).toEqual(['first', 'second']);
    expect(store.chat.listForTile('topic:old')).toEqual([]);
    expect(store.chat.listUserForTopicSince('new', '', 10).map((m) => m.text)).toEqual(['first', 'second', 'tile']);
  });

  it('lists the own messages of the user in a topic after a time, newest ones, oldest first', () => {
    store.chat.add({ tileId: 't1', topicId: 'topic-1', role: 'user', text: 'old', createdAt: at(0) });
    store.chat.add({ tileId: 't1', topicId: 'topic-1', role: 'agent', text: 'reply', createdAt: at(2) });
    store.chat.add({ tileId: 't2', topicId: 'topic-1', role: 'user', text: 'a', createdAt: at(3) });
    store.chat.add({ tileId: 't2', topicId: 'topic-1', role: 'user', text: 'b', createdAt: at(4) });
    store.chat.add({ tileId: 't3', topicId: 'topic-2', role: 'user', text: 'elsewhere', createdAt: at(5) });
    expect(store.chat.listUserForTopicSince('topic-1', at(1), 10).map((m) => m.text)).toEqual(['a', 'b']);
    expect(store.chat.listUserForTopicSince('topic-1', at(1), 1).map((m) => m.text)).toEqual(['b']);
  });
});

describe('InstructionsRepo', () => {
  it('numbers versions and lists them newest first', () => {
    expect(store.instructions.latest()).toBeNull();
    const first = store.instructions.add({ text: 'a', summary: 'Found on disk', origin: 'outside', sourceChatMessageId: null, sourceLessonId: null, createdAt: at(0) });
    const second = store.instructions.add({ text: 'a\nb', summary: 'Added b', origin: 'chat', sourceChatMessageId: 7, sourceLessonId: null, createdAt: at(1) });
    expect([first.version, second.version]).toEqual([1, 2]);
    expect(store.instructions.latest()).toEqual(second);
    expect(store.instructions.get(1)?.origin).toBe('outside');
    expect(store.instructions.list(10).map((v) => v.version)).toEqual([2, 1]);
  });
});

describe('Store.transaction', () => {
  it('rolls back every write when the function throws', () => {
    expect(() =>
      store.transaction(() => {
        store.meta.set('a', '1');
        store.prs.upsert(makePr(), at(0));
        throw new Error('stop');
      }),
    ).toThrow('stop');
    expect(store.meta.get('a')).toBeNull();
    expect(store.prs.get('acme/app#1')).toBeNull();
    expect(store.db.isTransaction).toBe(false);
  });

  it('lets repositories that use transactions join an outer one', () => {
    store.topics.create(makeTopic());
    expect(() =>
      store.transaction(() => {
        store.sets.save(makeSet());
        store.events.upsertDerived('acme/app#1', [makeEvent({ id: 'e1' })]);
        throw new Error('stop');
      }),
    ).toThrow('stop');
    expect(store.sets.get('set-1')).toBeNull();
    expect(store.events.listForPr('acme/app#1')).toEqual([]);
  });

  it('commits and returns the value on success', () => {
    const value = store.transaction(() => {
      store.meta.set('a', '1');
      return 42;
    });
    expect(value).toBe(42);
    expect(store.meta.get('a')).toBe('1');
  });
});

describe('Store.changeVersion', () => {
  it('stays put on reads and moves on every changed row', () => {
    const start = store.changeVersion();
    store.prs.listAll();
    store.meta.get('a');
    expect(store.changeVersion()).toBe(start);
    store.meta.set('a', '1');
    const afterWrite = store.changeVersion();
    expect(afterWrite).not.toBe(start);
    store.prs.upsert(makePr(), at(0));
    expect(store.changeVersion()).not.toBe(afterWrite);
  });

  it('moves when another connection commits', () => {
    const dir = mkdtempSync(join(tmpdir(), 'postpile-version-'));
    const reader = Store.open(join(dir, 'db.sqlite'));
    const writer = Store.open(join(dir, 'db.sqlite'));
    try {
      const start = reader.changeVersion();
      writer.meta.set('a', '1');
      expect(reader.changeVersion()).not.toBe(start);
    } finally {
      reader.close();
      writer.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('PingDecisionRepo', () => {
  it('stores decisions and lists them newest first', () => {
    const base = { threadId: 't1', prKey: 'acme/app#1', title: 'T', body: 'B', at: at(1) };
    store.pingDecisions.add({ ...base, ping: true, source: 'agent', reason: 'asked for your review' });
    store.pingDecisions.add({ ...base, ping: false, source: 'rules', reason: 'bot activity', at: at(2) });

    expect(store.pingDecisions.listRecent(10)).toEqual([
      { ...base, ping: false, source: 'rules', reason: 'bot activity', at: at(2) },
      { ...base, ping: true, source: 'agent', reason: 'asked for your review' },
    ]);
  });

  it('lists the decisions of some threads and counts them by outcome in a time window', () => {
    const base = { prKey: 'acme/app#1', title: '', body: '', reason: 'r' };
    store.pingDecisions.add({ ...base, threadId: 't1', ping: true, source: 'agent', at: at(1) });
    store.pingDecisions.add({ ...base, threadId: 't1', ping: false, source: 'agent', at: at(2) });
    store.pingDecisions.add({ ...base, threadId: 't2', ping: false, source: 'rules', at: at(3) });
    store.pingDecisions.add({ ...base, threadId: 't3', ping: true, source: 'fallback', at: at(4) });

    expect(store.pingDecisions.listForThreads(['t1']).map((decision) => decision.at)).toEqual([at(2), at(1)]);
    expect(store.pingDecisions.listForThreads([])).toEqual([]);
    expect(store.pingDecisions.countBetween(at(1), at(4))).toEqual({ pinged: 1, withheldRules: 1, withheldAgent: 1, glance: 0 });
    expect(store.pingDecisions.countBetween(at(4), at(9))).toEqual({ pinged: 0, withheldRules: 0, withheldAgent: 0, glance: 0 });
  });

  it('lists the Look closer pings that went out and counts a folded one as withheld by the rules', () => {
    const base = { threadId: 't1', title: '', body: '', reason: 'r', source: 'glance' as const };
    store.pingDecisions.add({ ...base, prKey: 'acme/app#1', ping: true, at: at(1) });
    store.pingDecisions.add({ ...base, prKey: 'acme/app#2', ping: true, at: at(3) });
    store.pingDecisions.add({ ...base, prKey: 'acme/app#3', ping: false, at: at(4) });
    store.pingDecisions.add({ ...base, prKey: 'acme/app#4', ping: true, source: 'agent', at: at(5) });

    expect(store.pingDecisions.listGlancePingsSince(at(1)).map((decision) => decision.prKey)).toEqual(['acme/app#2']);
    expect(store.pingDecisions.countBetween(at(0), at(9))).toEqual({ pinged: 1, withheldRules: 1, withheldAgent: 0, glance: 2 });
  });

  it('lists the pings that went out after a time, oldest first, whoever decided', () => {
    const base = { threadId: 't1', prKey: 'acme/app#1', title: '', body: '', reason: 'r' };
    store.pingDecisions.add({ ...base, ping: true, source: 'agent', at: at(3) });
    store.pingDecisions.add({ ...base, ping: false, source: 'agent', at: at(4) });
    store.pingDecisions.add({ ...base, ping: true, source: 'fallback', at: at(2) });
    store.pingDecisions.add({ ...base, ping: true, source: 'agent', at: at(1) });

    expect(store.pingDecisions.listPingsSince(at(1)).map((decision) => [decision.at, decision.source])).toEqual([
      [at(2), 'fallback'],
      [at(3), 'agent'],
    ]);
  });
});

describe('PendingWriteRepo', () => {
  it('keeps pending writes oldest first, shrinks them after a try and removes them', () => {
    const threads = [
      { id: 't1', updatedAt: at(1), prKey: 'a/b#1' },
      { id: 't2', updatedAt: at(1), prKey: 'a/b#2' },
    ];
    const first = store.pendingWrites.add({ kind: 'mark_read', readBefore: null, createdAt: at(2), origin: 'tile', tileId: 'set:x', batch: 'b1', prKeys: ['a/b#1', 'a/b#2'], handleKeys: ['a/b#1'], threads });
    store.pendingWrites.add({ kind: 'mark_all_read_before', readBefore: at(0), createdAt: at(3), origin: 'debug', tileId: null, batch: 'b2', prKeys: [], handleKeys: [], threads: [] });
    expect(store.pendingWrites.list().map((write) => write.batch)).toEqual(['b1', 'b2']);
    expect(store.pendingWrites.list()[1]).toMatchObject({ kind: 'mark_all_read_before', readBefore: at(0) });
    expect(store.pendingWrites.list()[0]).toMatchObject({ prKeys: ['a/b#1', 'a/b#2'], handleKeys: ['a/b#1'], threads, error: null, triedAt: null });

    store.pendingWrites.keepAfterTry(first, [threads[1]!], 'boom', at(4));
    expect(store.pendingWrites.list()[0]).toMatchObject({ threads: [threads[1]], error: 'boom', triedAt: at(4) });

    store.pendingWrites.remove(first);
    expect(store.pendingWrites.list().map((write) => write.batch)).toEqual(['b2']);
  });
});

describe('FoundPrRepo', () => {
  it('replaces the whole list on every sync', () => {
    store.foundPrs.replaceAll([
      { prKey: 'a/b#1', via: 'own_open', reason: 'your open PR', foundAt: at(1) },
      { prKey: 'a/b#2', via: 'review_requested', reason: 'review requested from you', foundAt: at(1) },
    ]);
    store.foundPrs.replaceAll([{ prKey: 'a/b#2', via: 'team_review_requested', reason: 'review requested from o/t', foundAt: at(2) }]);
    expect([...store.foundPrs.listAll().values()]).toEqual([{ prKey: 'a/b#2', via: 'team_review_requested', reason: 'review requested from o/t', foundAt: at(2) }]);
  });
});
