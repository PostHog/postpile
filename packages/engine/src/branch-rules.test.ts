import { at, makePr, makeThreadFor, makeTimelineItem } from '@postpile/core/fixtures';
import { describe, expect, it } from 'vitest';
import { UNSORTED_TOPIC_ID } from './board.ts';
import { makeHarness } from './testing/fakes.ts';

const TEAM = 'acme/team-platform';

/** A routed request for the viewer's team that CODEOWNERS made, on a PR against `baseRef`. */
function codeOwnerPr(number: number, baseRef = 'main', codeOwners = [TEAM]) {
  return makePr({
    number,
    author: 'alice',
    baseRef,
    reviewerTeams: [TEAM],
    codeOwnerReviewers: codeOwners,
    timeline: [makeTimelineItem({ id: `rr-${number}`, actor: 'alice', subject: TEAM, at: at(1) })],
    updatedAt: at(2),
  });
}

describe('branch rules', () => {
  function harness() {
    let now = new Date('2026-09-01T10:00:00Z');
    const h = makeHarness({ now: () => now });
    return { h, advance: (hours: number) => (now = new Date(now.getTime() + hours * 3600_000)) };
  }

  async function tileChip(h: ReturnType<typeof makeHarness>, number: number) {
    const view = (await h.engine.getTopic(UNSORTED_TOPIC_ID))?.tiles.find((tile) => tile.prs.some((pr) => pr.key === `acme/app#${number}`));
    return { forWhom: view?.forWhom, reviewAsk: view?.turn.kind === 'you' ? view.turn.reviewAsk : undefined };
  }

  it('reads each base branch once where CODEOWNERS asked a viewer team, and marks the hard request', async () => {
    const { h } = harness();
    h.reader.addPr(codeOwnerPr(1), makeThreadFor(codeOwnerPr(1)));
    h.reader.addPr(codeOwnerPr(2), makeThreadFor(codeOwnerPr(2)));
    h.reader.addPr(codeOwnerPr(3, 'main', ['acme/team-security']), makeThreadFor(codeOwnerPr(3)));
    h.reader.branchRuleAnswers.set('acme/app:main', true);
    await h.engine.sync({ maxAgentCalls: 0 });
    expect(h.reader.branchRulesCalls).toEqual(['acme/app:main -']);
    expect(await tileChip(h, 1)).toEqual({ forWhom: { kind: 'team', team: 'team-platform', codeOwners: true }, reviewAsk: 'code_owner' });
  });

  it('leaves the chip alone when the branch does not require code owner review', async () => {
    const { h } = harness();
    h.reader.addPr(codeOwnerPr(1, 'develop'), makeThreadFor(codeOwnerPr(1)));
    await h.engine.sync({ maxAgentCalls: 0 });
    expect(h.reader.branchRulesCalls).toEqual(['acme/app:develop -']);
    expect(await tileChip(h, 1)).toEqual({ forWhom: { kind: 'team', team: 'team-platform' }, reviewAsk: undefined });
  });

  it('reads a branch at most once a day, then with the stored ETag', async () => {
    const { h, advance } = harness();
    h.reader.addPr(codeOwnerPr(1), makeThreadFor(codeOwnerPr(1)));
    h.reader.branchRuleAnswers.set('acme/app:main', true);
    await h.engine.sync({ maxAgentCalls: 0 });
    advance(2);
    await h.engine.sync({ maxAgentCalls: 0 });
    expect(h.reader.branchRulesCalls).toHaveLength(1);
    advance(23);
    await h.engine.sync({ maxAgentCalls: 0 });
    expect(h.reader.branchRulesCalls).toEqual(['acme/app:main -', 'acme/app:main W/"acme/app:main"']);
    // A 304 keeps what was read.
    expect((await tileChip(h, 1)).reviewAsk).toBe('code_owner');
  });
});
