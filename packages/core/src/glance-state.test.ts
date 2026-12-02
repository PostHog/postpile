import { describe, expect, it } from 'vitest';
import { glanceRefreshBlockOf, glanceStateOf, isPreMergeGlance, shownGlance, type GlanceStateInput } from './glance-state.ts';

const AT = '2026-09-29T10:00:00.000Z';

function input(overrides: Partial<GlanceStateInput> = {}): GlanceStateInput {
  return { hasGlance: false, stale: false, wanted: true, gap: null, agentOff: false, catchUp: null, ...overrides };
}

describe('glanceStateOf', () => {
  it('is ready with a current glance, whatever else is going on', () => {
    expect(glanceStateOf(input({ hasGlance: true, catchUp: 'running', agentOff: true }))).toBe('ready');
  });

  it('is none for a PR that gets no glance, ready when an old one is left', () => {
    expect(glanceStateOf(input({ wanted: false }))).toBe('none');
    expect(glanceStateOf(input({ wanted: false, hasGlance: true, stale: true }))).toBe('ready');
  });

  it('says writing or queued while a catch-up run covers the topic', () => {
    expect(glanceStateOf(input({ catchUp: 'running' }))).toBe('writing');
    expect(glanceStateOf(input({ catchUp: 'queued', gap: { reason: 'failed', detail: 'x', at: AT } }))).toBe('queued');
    expect(glanceStateOf(input({ hasGlance: true, stale: true, catchUp: 'running' }))).toBe('writing');
  });

  it('keeps a stale glance ready when nothing rewrites it', () => {
    expect(glanceStateOf(input({ hasGlance: true, stale: true, agentOff: true }))).toBe('ready');
  });

  it('names why a glance is missing', () => {
    expect(glanceStateOf(input({ agentOff: true, gap: { reason: 'failed', detail: 'x', at: AT } }))).toBe('agent_off');
    expect(glanceStateOf(input({ gap: { reason: 'failed', detail: 'x', at: AT } }))).toBe('failed');
    expect(glanceStateOf(input({ gap: { reason: 'call_cap', detail: 'x', at: AT } }))).toBe('capped');
    expect(glanceStateOf(input({ gap: { reason: 'daily_cap', detail: 'x', at: AT } }))).toBe('capped');
    expect(glanceStateOf(input())).toBe('queued');
  });
});

describe('glanceRefreshBlockOf', () => {
  const open = { wanted: true, agentOff: false, catchUpOff: false, dailyCapSpent: false };

  it('lets a look refresh the glance unless the PR gets none, the agent or catch-up is off, or the cap is spent', () => {
    expect(glanceRefreshBlockOf(open)).toBeNull();
    expect(glanceRefreshBlockOf({ ...open, wanted: false, agentOff: true })).toBe('no_glance');
    expect(glanceRefreshBlockOf({ ...open, agentOff: true, catchUpOff: true })).toBe('agent_off');
    expect(glanceRefreshBlockOf({ ...open, catchUpOff: true, dailyCapSpent: true })).toBe('catch_up_off');
    expect(glanceRefreshBlockOf({ ...open, dailyCapSpent: true })).toBe('daily_cap');
  });
});

describe('isPreMergeGlance, shownGlance (2026-12-02)', () => {
  const merged = { state: 'MERGED' as const, mergedAt: '2026-09-29T12:00:00.000Z' };

  it('is a glance written at or before the merge, on a merged PR only', () => {
    expect(isPreMergeGlance(merged, { createdAt: '2026-09-29T11:00:00.000Z' })).toBe(true);
    expect(isPreMergeGlance(merged, { createdAt: merged.mergedAt })).toBe(true);
    expect(isPreMergeGlance(merged, { createdAt: '2026-09-29T13:00:00.000Z' })).toBe(false);
    expect(isPreMergeGlance({ state: 'OPEN', mergedAt: null }, { createdAt: AT })).toBe(false);
    expect(isPreMergeGlance({ state: 'CLOSED', mergedAt: null }, { createdAt: AT })).toBe(false);
    expect(isPreMergeGlance(merged, {})).toBe(false);
  });

  it('reads the state the glance judged when it is recorded, whatever the write time', () => {
    const late = '2026-09-29T13:00:00.000Z';
    expect(isPreMergeGlance(merged, { createdAt: late, judgedState: 'OPEN' })).toBe(true);
    expect(isPreMergeGlance(merged, { createdAt: late, judgedState: 'MERGED' })).toBe(false);
    expect(isPreMergeGlance(merged, { createdAt: late, judgedState: null })).toBe(false);
    expect(shownGlance(merged, { verdict: 'LOOKS_SAFE', createdAt: late, judgedState: 'OPEN' })).toBeNull();
  });

  it('shows none in place of a pre-merge glance', () => {
    const before = { verdict: 'LOOKS_SAFE', createdAt: '2026-09-29T11:00:00.000Z' };
    const after = { verdict: 'LOOKS_SAFE', createdAt: '2026-09-29T13:00:00.000Z' };
    expect(shownGlance(merged, before)).toBeNull();
    expect(shownGlance(merged, after)).toBe(after);
    expect(shownGlance(merged, null)).toBeNull();
  });
});
