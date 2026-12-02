import { describe, expect, it } from 'vitest';
import { at, makeEvent, makePr, makeThreadFor, makeTimelineItem, viewer } from './fixtures.ts';
import {
  clearableByRule,
  closedReadCheck,
  mergedReadCheck,
  quietReadCheck,
  quietReasonDetail,
  quietReasonFromDetail,
  type MergedReadInput,
  type QuietReadInput,
} from './quiet-reads.ts';

// DESIGN.md "Merged without your review" rule 5 and "Handled quietly" ›
// Closed without merging (2026-12-02).

describe('mergedReadCheck', () => {
  const merged = makePr({ number: 8, author: 'alice', state: 'MERGED', mergedAt: at(40), mergedBy: 'alice' });
  const mergeWithoutYou = makeEvent({ id: 'merge-8', prKey: merged.key, kind: 'merged_without_review', actor: 'alice', at: at(40), ruleLoudness: 'quiet' });

  function mergedInput(overrides: Partial<MergedReadInput> = {}): MergedReadInput {
    return {
      thread: makeThreadFor(merged, { lastReadAt: at(20), updatedAt: at(41), unread: true, reason: 'review_requested' }),
      pr: merged,
      events: [mergeWithoutYou],
      userState: null,
      viewer,
      notYours: false,
      prFetchedAt: at(50),
      glance: { verdict: 'LOOKS_SAFE', createdAt: at(45), judgedState: 'MERGED' },
      ...overrides,
    };
  }

  it('marks a merge without your review whose glance after the merge looks safe or not yours', () => {
    expect(mergedReadCheck(mergedInput())).toEqual({ kind: 'mark' });
    expect(mergedReadCheck(mergedInput({ glance: { verdict: 'NOT_YOURS', createdAt: at(45), judgedState: 'MERGED' } }))).toEqual({ kind: 'mark' });
    // The bots-only rule still never clears it, also when a bot merged: only this rule does.
    const botMerge = { ...mergeWithoutYou, actor: 'trunk-io[bot]', isBot: true };
    expect(quietReadCheck(mergedInput({ events: [botMerge] }))).toEqual({ kind: 'skip', why: 'unseen_merge' });
    expect(mergedReadCheck(mergedInput({ events: [botMerge] }))).toEqual({ kind: 'mark' });
  });

  it('marks any merged PR glanced after the merge, not only a merge without your review', () => {
    const plainMerge = makeEvent({ id: 'merged-8', prKey: merged.key, kind: 'merged', actor: 'alice', at: at(40) });
    expect(mergedReadCheck(mergedInput({ events: [plainMerge] }))).toEqual({ kind: 'mark' });
  });

  it('never clears with a glance from before the merge, or without one', () => {
    expect(mergedReadCheck(mergedInput({ glance: { verdict: 'LOOKS_SAFE', createdAt: at(30), judgedState: 'OPEN' } }))).toEqual({ kind: 'skip', why: 'pre_merge_glance' });
    expect(mergedReadCheck(mergedInput({ glance: { verdict: 'LOOKS_SAFE', createdAt: at(40), judgedState: 'OPEN' } }))).toEqual({ kind: 'skip', why: 'pre_merge_glance' });
    expect(mergedReadCheck(mergedInput({ glance: null }))).toEqual({ kind: 'skip', why: 'no_glance' });
  });

  it('never clears on a glance that judged the open PR but was stored after the merge (a run that started before it)', () => {
    expect(mergedReadCheck(mergedInput({ glance: { verdict: 'LOOKS_SAFE', createdAt: at(45), judgedState: 'OPEN' } }))).toEqual({ kind: 'skip', why: 'pre_merge_glance' });
  });

  it('never clears on a glance that did not record what it judged, however late it was stored', () => {
    expect(mergedReadCheck(mergedInput({ glance: { verdict: 'LOOKS_SAFE', createdAt: at(45), judgedState: null } }))).toEqual({ kind: 'skip', why: 'pre_merge_glance' });
    expect(mergedReadCheck(mergedInput({ glance: { verdict: 'LOOKS_SAFE', createdAt: at(45) } }))).toEqual({ kind: 'skip', why: 'pre_merge_glance' });
  });

  it('keeps a Look closer after the merge surfaced', () => {
    expect(mergedReadCheck(mergedInput({ glance: { verdict: 'LOOK_CLOSER', createdAt: at(45), judgedState: 'MERGED' } }))).toEqual({ kind: 'skip', why: 'look_closer' });
  });

  it('leaves open, closed and read threads alone', () => {
    expect(mergedReadCheck(mergedInput({ pr: { ...merged, state: 'OPEN', mergedAt: null } }))).toEqual({ kind: 'skip', why: 'not_merged' });
    expect(mergedReadCheck(mergedInput({ pr: { ...merged, state: 'CLOSED', mergedAt: null } }))).toEqual({ kind: 'skip', why: 'not_merged' });
    const read = makeThreadFor(merged, { lastReadAt: at(41), updatedAt: at(41), unread: false });
    expect(mergedReadCheck(mergedInput({ thread: read }))).toEqual({ kind: 'skip', why: 'not_unread' });
  });

  it('waits while a person asked you after the merge', () => {
    const question = makeEvent({ id: 'ask-8', prKey: merged.key, kind: 'mention', actor: 'bob', at: at(42), ruleLoudness: 'loud' });
    expect(mergedReadCheck(mergedInput({ events: [mergeWithoutYou, question] }))).toEqual({ kind: 'skip', why: 'asked_after_merge' });
  });

  it('waits for other unseen loud news, and for a person the events agent has not judged yet', () => {
    const earlyMention = makeEvent({ id: 'ask-early', prKey: merged.key, kind: 'mention', actor: 'bob', at: at(30), ruleLoudness: 'loud' });
    expect(mergedReadCheck(mergedInput({ events: [earlyMention, mergeWithoutYou] }))).toEqual({ kind: 'skip', why: 'unseen_loud' });
    const comment = makeEvent({ id: 'comment-8', prKey: merged.key, kind: 'comment', actor: 'carol', at: at(43) });
    expect(mergedReadCheck(mergedInput({ events: [mergeWithoutYou, comment] }))).toEqual({ kind: 'skip', why: 'not_judged' });
    const judged = { ...comment, override: { loudness: 'quiet' as const, reason: 'a thank-you', by: 'agent' as const } };
    expect(mergedReadCheck(mergedInput({ events: [mergeWithoutYou, judged] }))).toEqual({ kind: 'mark' });
  });

  it('does not count the review request the merge settled as loud news, only a request after the merge', () => {
    const request = makeEvent({ id: 'ask-req', prKey: merged.key, kind: 'review_requested', actor: 'alice', at: at(10), ruleLoudness: 'loud', sourceId: 'ask-req' });
    const withRequest = { ...merged, timeline: [makeTimelineItem({ id: 'ask-req', kind: 'review_requested', actor: 'alice', subject: viewer.login, at: at(10) })] };
    expect(mergedReadCheck(mergedInput({ pr: withRequest, events: [request, mergeWithoutYou] }))).toEqual({ kind: 'mark' });
    const late = { ...request, id: 'ask-late', sourceId: 'ask-late', at: at(42) };
    const lateTimeline = { ...merged, timeline: [makeTimelineItem({ id: 'ask-late', kind: 'review_requested', actor: 'alice', subject: viewer.login, at: at(42) })] };
    expect(mergedReadCheck(mergedInput({ pr: lateTimeline, events: [mergeWithoutYou, late] }))).toEqual({ kind: 'skip', why: 'unseen_loud' });
  });

  it('does not count the merge itself as loud news when the agent raised it', () => {
    const raised = { ...mergeWithoutYou, override: { loudness: 'loud' as const, reason: 'touches your area', by: 'agent' as const } };
    expect(mergedReadCheck(mergedInput({ events: [raised] }))).toEqual({ kind: 'mark' });
  });

  it('leaves it when the snapshot does not cover the thread', () => {
    expect(mergedReadCheck(mergedInput({ prFetchedAt: at(35) }))).toEqual({ kind: 'skip', why: 'stale_snapshot' });
    expect(mergedReadCheck(mergedInput({ prFetchedAt: null }))).toEqual({ kind: 'skip', why: 'stale_snapshot' });
  });

  it('counts for clearableByRule only with the glance given', () => {
    expect(clearableByRule(mergedInput())).toBe(true);
    expect(clearableByRule({ ...mergedInput(), glance: undefined })).toBe(false);
  });
});

describe('closedReadCheck', () => {
  const closed = makePr({ number: 9, author: 'alice', state: 'CLOSED' });
  const closeByAlice = makeEvent({ id: 'close-9', prKey: closed.key, kind: 'closed', actor: 'alice', at: at(40) });
  const comment = makeEvent({ id: 'comment-9', prKey: closed.key, kind: 'comment', actor: 'bob', at: at(30) });

  function closedInput(overrides: Partial<QuietReadInput> = {}): QuietReadInput {
    return {
      thread: makeThreadFor(closed, { lastReadAt: null, updatedAt: at(41), unread: true, reason: 'review_requested' }),
      pr: closed,
      events: [comment, closeByAlice],
      userState: null,
      viewer,
      notYours: false,
      prFetchedAt: at(50),
      ...overrides,
    };
  }

  it('marks a closed PR thread read, also one never read and with people on it', () => {
    expect(closedReadCheck(closedInput())).toEqual({ kind: 'mark' });
    expect(clearableByRule(closedInput())).toBe(true);
  });

  it('leaves open and merged PRs and read threads alone', () => {
    expect(closedReadCheck(closedInput({ pr: { ...closed, state: 'OPEN' } }))).toEqual({ kind: 'skip', why: 'not_closed' });
    expect(closedReadCheck(closedInput({ pr: { ...closed, state: 'MERGED', mergedAt: at(40) } }))).toEqual({ kind: 'skip', why: 'not_closed' });
    const read = makeThreadFor(closed, { lastReadAt: at(41), updatedAt: at(41), unread: false });
    expect(closedReadCheck(closedInput({ thread: read }))).toEqual({ kind: 'skip', why: 'not_unread' });
  });

  it('keeps your own PR unread when someone else closed it, or nobody known did', () => {
    const own = { ...closed, author: viewer.login };
    expect(closedReadCheck(closedInput({ pr: own }))).toEqual({ kind: 'skip', why: 'own_pr_closed' });
    expect(closedReadCheck(closedInput({ pr: own, events: [] }))).toEqual({ kind: 'skip', why: 'own_pr_closed' });
    const closeByYou = { ...closeByAlice, actor: viewer.login };
    expect(closedReadCheck(closedInput({ pr: own, events: [closeByYou] }))).toEqual({ kind: 'mark' });
  });

  it('keeps it unread while a personal ask after the close waits for your answer', () => {
    const after = makeEvent({ id: 'ask-9', prKey: closed.key, kind: 'question_to_user', actor: 'bob', at: at(42), ruleLoudness: 'loud' });
    expect(closedReadCheck(closedInput({ events: [closeByAlice, after] }))).toEqual({ kind: 'skip', why: 'asked_after_close' });
    // An ask from before the close ended with it, and a team mention after it asks nothing personal.
    const before = { ...after, at: at(35) };
    expect(closedReadCheck(closedInput({ events: [before, closeByAlice] }))).toEqual({ kind: 'mark' });
    const team = { ...after, kind: 'team_mention' as const };
    expect(closedReadCheck(closedInput({ events: [closeByAlice, team] }))).toEqual({ kind: 'mark' });
  });

  it('leaves it when the snapshot does not cover the thread', () => {
    expect(closedReadCheck(closedInput({ prFetchedAt: at(35) }))).toEqual({ kind: 'skip', why: 'stale_snapshot' });
  });
});

describe('quiet reason details for merged and closed PRs', () => {
  it('reads the reason back from the log detail', () => {
    expect(quietReasonDetail('merged_safe')).toBe('merged, glance found nothing to follow up');
    expect(quietReasonFromDetail(quietReasonDetail('merged_safe'))).toBe('merged_safe');
    expect(quietReasonDetail('closed')).toBe('closed without merging');
    expect(quietReasonFromDetail(quietReasonDetail('closed'))).toBe('closed');
  });
});
