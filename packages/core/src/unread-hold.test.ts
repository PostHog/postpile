import { describe, expect, it } from 'vitest';
import { deriveEvents } from './events.ts';
import { at, makeCommit, makeEvent, makePr, makeReview, makeThreadFor, viewer } from './fixtures.ts';
import { UNREAD_HOLD_MINUTES, unreadHold, unreadHoldText, type UnreadHoldInput } from './unread-hold.ts';
import type { FullPr as Pr, PrEvent } from './types.ts';

// The owner's two cases of 2026-12-02 (names invented): their own PR
// flickered unread with every bot burst until the quiet read caught up, and
// a team review PR came back unread on the author rebasing.

const teamPr = makePr({ number: 40, author: 'silas', updatedAt: at(31) });
const ownPr = makePr({ number: 41, author: viewer.login, updatedAt: at(31) });
const judgedQuiet = { loudness: 'quiet' as const, reason: 'nothing here needs you', by: 'agent' as const };

function botComment(pr: Pr, minute: number): PrEvent {
  return makeEvent({ id: `${pr.key}:bot:${minute}`, prKey: pr.key, kind: 'bot_comment', actor: 'trunk-io[bot]', isBot: true, at: at(minute) });
}

function push(pr: Pr, minute: number, kind: PrEvent['kind'] = 'commits_pushed'): PrEvent {
  return makeEvent({ id: `${pr.key}:push:${minute}`, prKey: pr.key, kind, actor: pr.author, isBot: false, at: at(minute), summary: `${pr.author} pushed 14 commits` });
}

function comment(pr: Pr, minute: number, overrides: Partial<PrEvent> = {}): PrEvent {
  return makeEvent({ id: `${pr.key}:comment:${minute}`, prKey: pr.key, kind: 'comment', actor: 'lyra', isBot: false, at: at(minute), ...overrides });
}

function held(pr: Pr, events: PrEvent[], overrides: Partial<UnreadHoldInput> = {}): UnreadHoldInput {
  return {
    thread: makeThreadFor(pr, { lastReadAt: at(20), updatedAt: at(31), unread: true, reason: pr === ownPr ? 'author' : 'review_requested' }),
    pr,
    events,
    userState: null,
    viewer,
    notYours: false,
    prFetchedAt: at(32),
    glance: null,
    now: at(35),
    writesLocked: false,
    judgementComing: true,
    quietWriteFailedAt: null,
    ...overrides,
  };
}

describe('unreadHold: held while PostPile checks the thread', () => {
  it('holds the own PR through a bot burst the quiet read is about to clear', () => {
    expect(unreadHold(held(ownPr, [botComment(ownPr, 30), botComment(ownPr, 31)]))).toEqual({ hold: true, why: 'clearing', since: at(30) });
  });

  it('holds a thread whose PR was not fetched since its newest activity, counting from the last chance to check it', () => {
    // GitHub says the thread moved at 31; the stored snapshot is from 25 and knows nothing after the read at 20.
    expect(unreadHold(held(ownPr, [], { prFetchedAt: at(25) }))).toEqual({ hold: true, why: 'unchecked', since: at(25) });
    expect(unreadHold(held(ownPr, [], { prFetchedAt: null }))).toEqual({ hold: true, why: 'unchecked', since: at(20) });
    const neverRead = makeThreadFor(ownPr, { lastReadAt: null, updatedAt: at(31), unread: true, reason: 'author' });
    expect(unreadHold(held(ownPr, [], { thread: neverRead, prFetchedAt: null }))).toEqual({ hold: true, why: 'unchecked', since: at(31) });
  });

  it('keeps the unchecked deadline when new notifications keep moving the thread and no fetch lands', () => {
    const bumped = (minute: number) => held(ownPr, [], { prFetchedAt: at(25), thread: makeThreadFor(ownPr, { lastReadAt: at(20), updatedAt: at(minute), unread: true, reason: 'author' }), now: at(minute + 1) });
    expect(unreadHold(bumped(40)).hold).toBe(true);
    expect(unreadHold(bumped(25 + UNREAD_HOLD_MINUTES - 2)).hold).toBe(true);
    expect(unreadHold(bumped(25 + UNREAD_HOLD_MINUTES))).toEqual({ hold: false, why: 'too_long' });
    expect(unreadHold(bumped(25 + 3 * UNREAD_HOLD_MINUTES))).toEqual({ hold: false, why: 'too_long' });
  });

  it('holds a team review PR the author rebased: a push counts like a bot (2026-12-02)', () => {
    expect(unreadHold(held(teamPr, [push(teamPr, 30), push(teamPr, 31, 'force_pushed')]))).toEqual({ hold: true, why: 'clearing', since: at(30) });
  });

  it("holds a teammate's quiet comment while the events agent has yet to judge it", () => {
    expect(unreadHold(held(teamPr, [comment(teamPr, 30)]))).toEqual({ hold: true, why: 'judging', since: at(30) });
  });

  it('clears the judging hold into a mark once the agent left it quiet, and shows it once the agent raised it', () => {
    expect(unreadHold(held(teamPr, [comment(teamPr, 30, { override: judgedQuiet })])).why).toBe('clearing');
    const raised = { loudness: 'loud' as const, reason: 'asks the team for a decision', by: 'agent' as const };
    expect(unreadHold(held(teamPr, [comment(teamPr, 30, { override: raised })]))).toEqual({ hold: false, why: 'loud' });
  });
});

describe('unreadHold: shown unread right away', () => {
  it('shows a thread GitHub has read as read, never held', () => {
    const thread = makeThreadFor(ownPr, { lastReadAt: at(31), updatedAt: at(31), unread: false });
    expect(unreadHold(held(ownPr, [botComment(ownPr, 30)], { thread }))).toEqual({ hold: false, why: 'not_unread' });
  });

  it('shows it while GitHub writes are locked: nothing would clear it', () => {
    expect(unreadHold(held(ownPr, [botComment(ownPr, 30)], { writesLocked: true }))).toEqual({ hold: false, why: 'writes_locked' });
  });

  it('shows it when the last quiet mark-read since the read failed, not for a failure before the read', () => {
    expect(unreadHold(held(ownPr, [botComment(ownPr, 30)], { quietWriteFailedAt: at(32) }))).toEqual({ hold: false, why: 'write_failed' });
    expect(unreadHold(held(ownPr, [botComment(ownPr, 30)], { quietWriteFailedAt: at(15) })).hold).toBe(true);
  });

  it('shows a mention since the last look, even before the PR was fetched again', () => {
    const mention = comment(teamPr, 30, { kind: 'mention', ruleLoudness: 'loud' });
    expect(unreadHold(held(teamPr, [mention]))).toEqual({ hold: false, why: 'asks_you' });
    expect(unreadHold(held(teamPr, [mention], { prFetchedAt: at(25) }))).toEqual({ hold: false, why: 'asks_you' });
  });

  it('shows unseen loud news', () => {
    const loud = { ...botComment(teamPr, 30), ruleLoudness: 'loud' as const };
    expect(unreadHold(held(teamPr, [loud]))).toEqual({ hold: false, why: 'loud' });
  });

  it("shows people's quiet activity when no judgement will come: agent off or limited, catch-up off or spent", () => {
    expect(unreadHold(held(teamPr, [comment(teamPr, 30)], { judgementComing: false }))).toEqual({ hold: false, why: 'no_judgement' });
  });

  it('shows a thread no rule would clear, judged or not: a comment on a thread never read', () => {
    const thread = makeThreadFor(teamPr, { lastReadAt: null, updatedAt: at(31), unread: true, reason: 'subscribed' });
    expect(unreadHold(held(teamPr, [comment(teamPr, 30)], { thread }))).toEqual({ hold: false, why: 'needs_you' });
  });

  it(`shows it once held longer than ${UNREAD_HOLD_MINUTES} minutes from the oldest unread activity`, () => {
    const events = [botComment(ownPr, 30), botComment(ownPr, 31)];
    expect(unreadHold(held(ownPr, events, { now: at(30 + UNREAD_HOLD_MINUTES) })).hold).toBe(true);
    expect(unreadHold(held(ownPr, events, { now: at(31 + UNREAD_HOLD_MINUTES) }))).toEqual({ hold: false, why: 'too_long' });
    expect(unreadHold(held(ownPr, [], { prFetchedAt: null, now: at(32 + UNREAD_HOLD_MINUTES) }))).toEqual({ hold: false, why: 'too_long' });
  });
});

// ada's PR: the viewer asked for changes at 15, read the thread at 20, ada pushed at 30.
describe('unreadHold: a push answering the viewer changes request', () => {
  const adaPr = makePr({
    number: 212,
    author: 'ada',
    reviewDecision: 'CHANGES_REQUESTED',
    commits: [makeCommit({ oid: 'c1', author: 'ada', committedAt: at(10) }), makeCommit({ oid: 'c2', author: 'ada', committedAt: at(30) })],
    reviews: [makeReview({ id: 'mine', author: viewer.login, state: 'CHANGES_REQUESTED', submittedAt: at(15), commitOid: 'c1' })],
    updatedAt: at(30),
  });
  const events = deriveEvents(adaPr, viewer, null);

  it('is shown unread at once: the push is loud news', () => {
    expect(unreadHold(held(adaPr, events))).toEqual({ hold: false, why: 'loud' });
  });

  it('stays unread on the re-review move alone, also with the push left quiet', () => {
    const quiet = events.map((event) => (event.sourceId === 'c2' ? { ...event, override: judgedQuiet } : event));
    expect(unreadHold(held(adaPr, quiet))).toEqual({ hold: false, why: 'your_move' });
  });
});

describe('unreadHoldText', () => {
  it('says why, for the notifications debug view', () => {
    expect(unreadHoldText({ hold: true, why: 'unchecked', since: at(31) })).toBe('held as read: not fetched since its newest activity');
    expect(unreadHoldText({ hold: false, why: 'asks_you' })).toBe('shown unread: asks you');
    expect(unreadHoldText({ hold: false, why: 'not_unread' })).toBe('read on GitHub');
  });
});
