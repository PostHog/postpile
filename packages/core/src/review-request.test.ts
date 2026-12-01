import { describe, expect, it } from 'vitest';
import { at, makePr, makeReview, makeTimelineItem, makeUserState, viewer } from './fixtures.ts';
import { isApprovedByViewer, isHardCodeOwnerRequest, isPersonalRequest, newestVerdictBy, ownTeamRequests, viewerApproval, reviewAsk, reviewChooser, reviewPending, reviewRequest, teamRequestTakenBy, teamSlug, viewerReviewStand } from './review-request.ts';
import type { Viewer } from './types.ts';

const me = viewer.login;
const withTeam: Viewer = { ...viewer, teamMembers: ['lyra', 'rowan'] };
const team = ['acme/team-platform'];

describe('reviewRequest', () => {
  it('is personal when the viewer is requested, whoever wrote it', () => {
    expect(reviewRequest(makePr({ author: 'ada', reviewerUsers: [me] }), withTeam)).toBe('you');
    expect(reviewRequest(makePr({ author: 'lyra', reviewerUsers: [me], reviewerTeams: team }), withTeam)).toBe('you');
  });

  it('counts a team request on a teammate\'s PR like a personal one until another teammate approves or asks for changes', () => {
    const pr = makePr({ author: 'lyra', reviewerTeams: team });
    expect(reviewRequest(pr, withTeam)).toBe('team_for_you');
    expect(reviewRequest({ ...pr, reviews: [makeReview({ author: 'rowan', state: 'COMMENTED' })] }, withTeam)).toBe('team_for_you');
    expect(reviewRequest({ ...pr, reviews: [makeReview({ author: 'rowan', state: 'CHANGES_REQUESTED' })] }, withTeam)).toBe('team_taken');
    expect(reviewRequest({ ...pr, reviews: [makeReview({ author: 'rowan', state: 'APPROVED' })] }, withTeam)).toBe('team_taken');
    // The author's own review and outsiders do not cover it.
    expect(reviewRequest({ ...pr, reviews: [makeReview({ author: 'lyra', state: 'COMMENTED' }), makeReview({ author: 'mira' })] }, withTeam)).toBe('team_for_you');
  });

  it('keeps a team request on an outsider\'s PR routed, taken by any teammate review', () => {
    const pr = makePr({ author: 'ada', reviewerTeams: team });
    expect(reviewRequest(pr, withTeam)).toBe('team');
    expect(reviewRequest({ ...pr, reviews: [makeReview({ author: 'rowan', state: 'COMMENTED' })] }, withTeam)).toBe('team_taken');
    expect(teamRequestTakenBy({ ...pr, reviews: [makeReview({ author: 'rowan', state: 'COMMENTED' })] }, withTeam)).toEqual(['rowan']);
  });

  it('cannot tell a teammate\'s PR before the member list is fetched', () => {
    expect(reviewRequest(makePr({ author: 'lyra', reviewerTeams: team }), viewer)).toBe('team');
  });

  it('is null without a request for the viewer or their teams', () => {
    expect(reviewRequest(makePr({ reviewerUsers: ['sol'], reviewerTeams: ['acme/team-other'] }), withTeam)).toBeNull();
  });

  it('treats personal and teammate team requests as personal', () => {
    expect(isPersonalRequest('you')).toBe(true);
    expect(isPersonalRequest('team_for_you')).toBe(true);
    expect(isPersonalRequest('team')).toBe(false);
    expect(isPersonalRequest('team_taken')).toBe(false);
  });
});

describe('reviewPending', () => {
  it('holds until the viewer reviewed the head or approved any commit', () => {
    const pr = makePr({ author: 'ada', reviewerUsers: [me] });
    expect(reviewPending(pr, withTeam)).toBe(true);
    expect(reviewPending({ ...pr, reviews: [makeReview({ author: me, state: 'COMMENTED' })] }, withTeam)).toBe(false);
    expect(reviewPending({ ...pr, reviews: [makeReview({ author: me, commitOid: 'old' })] }, withTeam)).toBe(false);
  });

  it('is off for drafts, own PRs, closed PRs and taken team requests', () => {
    expect(reviewPending(makePr({ author: 'ada', reviewerUsers: [me], isDraft: true }), withTeam)).toBe(false);
    expect(reviewPending(makePr({ author: me, reviewerTeams: team }), withTeam)).toBe(false);
    expect(reviewPending(makePr({ author: 'ada', reviewerUsers: [me], state: 'MERGED' }), withTeam)).toBe(false);
    const taken = makePr({ author: 'ada', reviewerTeams: team, reviews: [makeReview({ author: 'rowan' })] });
    expect(reviewPending(taken, withTeam)).toBe(false);
  });
});

describe('isApprovedByViewer', () => {
  const pr = makePr({ author: 'ada', headOid: 'c1' });
  const inApp = makeUserState({ prKey: pr.key, approvedAt: at(30), approvedCommitOid: 'c1' });

  it('trusts the in-app approval until GitHub shows the review', () => {
    expect(isApprovedByViewer(pr, inApp, me)).toBe(true);
  });

  it('lets a dismissal win once GitHub shows the review, even with the old submittedAt', () => {
    const dismissed = { ...pr, reviews: [makeReview({ author: me, state: 'DISMISSED', commitOid: 'c1', submittedAt: at(20) })] };
    expect(isApprovedByViewer(dismissed, inApp, me)).toBe(false);
  });

  it('lets a newer change request win once GitHub shows the approval', () => {
    const reviews = [
      makeReview({ id: 'r1', author: me, state: 'APPROVED', commitOid: 'c1', submittedAt: at(20) }),
      makeReview({ id: 'r2', author: me, state: 'CHANGES_REQUESTED', commitOid: 'c2', submittedAt: at(25) }),
    ];
    expect(isApprovedByViewer({ ...pr, reviews }, inApp, me)).toBe(false);
  });
});

describe('viewerApproval', () => {
  const pr = makePr({ author: 'ada', headOid: 'head' });

  it('reads the newest approving review, with its commit', () => {
    const reviews = [makeReview({ author: me, commitOid: 'old', submittedAt: at(10) })];
    expect(viewerApproval({ ...pr, reviews }, null, me)).toEqual({ at: at(10), commitOid: 'old' });
  });

  it('reads the app record while GitHub does not show it yet', () => {
    const state = makeUserState({ prKey: pr.key, approvedAt: at(5), approvedCommitOid: 'old' });
    expect(viewerApproval(pr, state, me)).toEqual({ at: at(5), commitOid: 'old' });
  });

  it('follows the newest verdict: a later change request undoes an approval, a later approval stands', () => {
    const undone = [makeReview({ id: 'a', author: me, commitOid: 'a', submittedAt: at(10) }), makeReview({ id: 'b', author: me, state: 'CHANGES_REQUESTED', submittedAt: at(20) })];
    expect(viewerApproval({ ...pr, reviews: undone }, null, me)).toBeNull();
    const redone = [makeReview({ id: 'a', author: me, state: 'CHANGES_REQUESTED', submittedAt: at(10) }), makeReview({ id: 'b', author: me, commitOid: 'b', submittedAt: at(20) })];
    expect(viewerApproval({ ...pr, reviews: redone }, null, me)).toEqual({ at: at(20), commitOid: 'b' });
    // A change request newer than the app record undoes that record too.
    const state = makeUserState({ prKey: pr.key, approvedAt: at(10), approvedCommitOid: 'x' });
    expect(viewerApproval({ ...pr, reviews: [makeReview({ author: me, state: 'CHANGES_REQUESTED', submittedAt: at(20) })] }, state, me)).toBeNull();
  });

  it('is null after a dismissal or without a verdict', () => {
    expect(viewerApproval({ ...pr, reviews: [makeReview({ author: me, state: 'DISMISSED' })] }, null, me)).toBeNull();
    expect(viewerApproval({ ...pr, reviews: [makeReview({ author: me, state: 'COMMENTED' })] }, null, me)).toBeNull();
  });
});

describe('newestVerdictBy', () => {
  it('skips comment reviews and other authors', () => {
    const reviews = [
      makeReview({ id: 'a', author: me, state: 'CHANGES_REQUESTED', submittedAt: at(10) }),
      makeReview({ id: 'b', author: me, state: 'COMMENTED', submittedAt: at(20) }),
      makeReview({ id: 'c', author: 'lyra', state: 'APPROVED', submittedAt: at(30) }),
    ];
    expect(newestVerdictBy(reviews, me)?.id).toBe('a');
  });
});

describe('ownTeamRequests and teamSlug', () => {
  it('lists the viewer teams with a pending request on an open PR', () => {
    const pr = makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform', 'acme/team-web'] });
    expect(ownTeamRequests(pr, viewer)).toEqual(['acme/team-platform']);
    expect(ownTeamRequests({ ...pr, state: 'MERGED' }, viewer)).toEqual([]);
    expect(ownTeamRequests(makePr({ reviewerUsers: [me] }), viewer)).toEqual([]);
  });

  it('turns "org/slug" into the slug GitHub takes', () => {
    expect(teamSlug('acme/team-platform')).toBe('team-platform');
    expect(teamSlug('team-platform')).toBe('team-platform');
  });
});

describe('viewerReviewStand', () => {
  const me = viewer.login;

  it('puts a change request first, then a review request, then the own PR', () => {
    const changes = makeReview({ author: me, state: 'CHANGES_REQUESTED', submittedAt: at(20) });
    expect(viewerReviewStand(makePr({ reviews: [changes], reviewerUsers: [me] }), viewer)).toBe('changes_requested');
    expect(viewerReviewStand(makePr({ reviewerUsers: [me.toUpperCase()] }), viewer)).toBe('requested');
    expect(viewerReviewStand(makePr({ author: me }), viewer)).toBe('own_pr');
    expect(viewerReviewStand(makePr(), viewer)).toBeNull();
    expect(viewerReviewStand(makePr({ author: me }), null)).toBeNull();
  });

  it('lets a dismissal end the change request', () => {
    const reviews = [makeReview({ author: me, state: 'CHANGES_REQUESTED', submittedAt: at(10) }), makeReview({ author: me, state: 'DISMISSED', submittedAt: at(20) })];
    expect(viewerReviewStand(makePr({ reviews }), viewer)).toBeNull();
  });
});

describe('reviewAsk', () => {
  const asked = (actor: string, minute = 1, id = 't1') => makeTimelineItem({ id, actor, subject: me, at: at(minute) });
  const personal = (actor: string) => makePr({ author: 'alice', reviewerUsers: [me], codeOwnerReviewers: [], timeline: [asked(actor)] });

  it('is picked when the human author chose the viewer by hand', () => {
    expect(reviewAsk(personal('alice'), viewer)).toBe('picked');
    expect(reviewChooser(personal('alice'), viewer)).toBe('alice');
  });

  it('is pulled in when another person chose the viewer', () => {
    expect(reviewAsk(personal('ben'), viewer)).toBe('pulled_in');
    expect(reviewChooser(personal('ben'), viewer)).toBe('ben');
  });

  it('counts the assignee of a bot PR as its owner, and the agent that opened it as routing', () => {
    const botPr = makePr({ author: 'posthog[bot]', assignees: ['alice'], reviewerUsers: [me], codeOwnerReviewers: [], timeline: [asked('posthog[bot]')] });
    expect(reviewAsk(botPr, viewer)).toBe('routed');
    expect(reviewAsk({ ...botPr, timeline: [asked('alice')] }, viewer)).toBe('picked');
    expect(reviewAsk({ ...botPr, timeline: [asked('ben')] }, viewer)).toBe('pulled_in');
  });

  it('is routed when a bot, CODEOWNERS or the viewer made the request', () => {
    expect(reviewAsk(personal('github-actions[bot]'), viewer)).toBe('routed');
    expect(reviewAsk(personal(''), viewer)).toBe('routed');
    expect(reviewAsk({ ...personal('alice'), codeOwnerReviewers: [me] }, viewer)).toBe('routed');
    expect(reviewAsk(personal(me), viewer)).toBe('routed');
    expect(reviewChooser(personal('github-actions[bot]'), viewer)).toBeNull();
  });

  it('is routed when it is not known: no request event, or no code owner data', () => {
    expect(reviewAsk({ ...personal('alice'), timeline: [] }, viewer)).toBe('routed');
    const { codeOwnerReviewers: _codeOwners, ...older } = personal('alice');
    expect(reviewAsk(older, viewer)).toBe('routed');
  });

  it('reads the newest request for the viewer, not one for their team or someone else', () => {
    const timeline = [
      asked('ben', 1, 't1'),
      asked('github-actions[bot]', 2, 't2'),
      makeTimelineItem({ id: 't3', actor: 'carol', subject: 'acme/team-platform', at: at(3) }),
      makeTimelineItem({ id: 't4', actor: 'carol', subject: 'dan', at: at(4) }),
    ];
    expect(reviewAsk({ ...personal('alice'), timeline }, viewer)).toBe('routed');
    expect(reviewAsk({ ...personal('alice'), timeline: [timeline[1]!, { ...timeline[0]!, at: at(5) }] }, viewer)).toBe('pulled_in');
  });

  it('is routed for a team request and null without any request', () => {
    expect(reviewAsk(makePr({ author: 'alice', reviewerTeams: team, codeOwnerReviewers: [], timeline: [makeTimelineItem({ actor: 'alice', subject: team[0]! })] }), viewer)).toBe('routed');
    expect(reviewAsk(makePr({ author: 'alice', codeOwnerReviewers: [] }), viewer)).toBeNull();
  });
});

describe('isHardCodeOwnerRequest', () => {
  const teamAsk = (extra: Partial<Parameters<typeof makePr>[0]> = {}) =>
    makePr({ author: 'alice', reviewerTeams: team, codeOwnerReviewers: team, baseRequiresCodeOwnerReview: true, ...extra });

  it('is hard when the team was asked as code owner and the branch requires code owner review', () => {
    expect(isHardCodeOwnerRequest(teamAsk(), withTeam)).toBe(true);
    expect(reviewAsk(teamAsk(), withTeam)).toBe('code_owner');
  });

  it('is not hard when the branch does not require code owner review', () => {
    expect(isHardCodeOwnerRequest(teamAsk({ baseRequiresCodeOwnerReview: false }), withTeam)).toBe(false);
    expect(reviewAsk(teamAsk({ baseRequiresCodeOwnerReview: false }), withTeam)).toBe('routed');
  });

  it('is not hard while the branch requirement is unknown', () => {
    const { baseRequiresCodeOwnerReview: _known, ...unknown } = teamAsk();
    expect(isHardCodeOwnerRequest(unknown, withTeam)).toBe(false);
    expect(reviewAsk(unknown, withTeam)).toBe('routed');
  });

  it('is not hard for a request a bot or an owners file made, not CODEOWNERS', () => {
    const byBot = teamAsk({ codeOwnerReviewers: [], timeline: [makeTimelineItem({ actor: 'owners-bot[bot]', subject: team[0]! })] });
    expect(isHardCodeOwnerRequest(byBot, withTeam)).toBe(false);
    const { codeOwnerReviewers: _codeOwners, ...older } = teamAsk();
    expect(isHardCodeOwnerRequest(older, withTeam)).toBe(false);
  });

  it('is not hard once a teammate took it, or on a teammate\'s PR, which is for you already', () => {
    expect(isHardCodeOwnerRequest(teamAsk({ reviews: [makeReview({ author: 'rowan', state: 'COMMENTED' })] }), withTeam)).toBe(false);
    expect(isHardCodeOwnerRequest(teamAsk({ author: 'lyra' }), withTeam)).toBe(false);
  });

  it('leaves a personal request to the person who chose the viewer', () => {
    const personal = teamAsk({ reviewerUsers: [me], codeOwnerReviewers: team, timeline: [makeTimelineItem({ actor: 'alice', subject: me })] });
    expect(isHardCodeOwnerRequest(personal, withTeam)).toBe(false);
    expect(reviewAsk(personal, withTeam)).toBe('picked');
  });

  it('follows the team the request is for: a home team next to a routing code owner team is not hard', () => {
    const twoTeams: Viewer = { ...withTeam, teams: ['acme/team-platform', 'acme/approvers'], homeTeams: ['acme/team-platform'] };
    const pr = teamAsk({ reviewerTeams: ['acme/team-platform', 'acme/approvers'], codeOwnerReviewers: ['acme/approvers'] });
    expect(isHardCodeOwnerRequest(pr, twoTeams)).toBe(false);
    expect(reviewAsk(pr, twoTeams)).toBe('routed');
    // Only the routing team asked: it is the request, and hard.
    const routingOnly = teamAsk({ reviewerTeams: ['acme/approvers'], codeOwnerReviewers: ['acme/approvers'] });
    expect(isHardCodeOwnerRequest(routingOnly, twoTeams)).toBe(true);
  });

  it('only counts the viewer\'s own teams as code owners', () => {
    expect(isHardCodeOwnerRequest(teamAsk({ codeOwnerReviewers: ['acme/team-security'] }), withTeam)).toBe(false);
  });
});
