import { describe, expect, it } from 'vitest';
import { at, makeComment, makeCommit, makeEvent, makePr, makeReview, makeThread, makeTimelineItem, makeUserState, singleTile, viewer } from './fixtures.ts';
import type { Pr, PrEvent, Tile, UserPrState, Viewer } from './types.ts';
import { mergeQueueFailureAt, mergeQueueState } from './merge-queue.ts';
import { prStatus } from './pr-status.ts';
import { codeOwnersParts, isMergeApprovedMove, prWhoseTurn, whoseTurn, YOUR_MOVE_ORDER, type WhoseTurn } from './whose-turn.ts';

const me = viewer.login;

function turnOf(tile: Tile, prs: Pr[], events: PrEvent[] = [], userStates: UserPrState[] = [], who: Viewer = viewer): WhoseTurn {
  const eventMap = new Map<string, PrEvent[]>();
  for (const event of events) {
    eventMap.set(event.prKey, [...(eventMap.get(event.prKey) ?? []), event]);
  }
  return whoseTurn({
    tile,
    prs: new Map(prs.map((pr) => [pr.key, pr])),
    events: eventMap,
    userStates: new Map(userStates.map((state) => [state.prKey, state])),
    viewer: who,
  });
}

function single(pr: Pr, events: PrEvent[] = [], userStates: UserPrState[] = []): WhoseTurn {
  return turnOf(singleTile(pr), [pr], events, userStates);
}

describe('whoseTurn: your move', () => {
  it('asks for a review requested of you, naming who asked', () => {
    const pr = makePr({ author: 'rowan', reviewerUsers: [me], timeline: [makeTimelineItem({ actor: 'rowan', subject: me })] });
    const request = pr.timeline[0]!;
    expect(single(pr)).toEqual({ kind: 'you', move: 'review', who: null, what: 'Review, rowan asked', prKey: pr.key, since: request.at });
    expect(single({ ...pr, timeline: [] }).what).toBe('Review');
  });

  it('says who picked you or pulled you in to review, and keeps routed wording otherwise', () => {
    const asked = (actor: string) => [makeTimelineItem({ actor, subject: me })];
    const pr = makePr({ author: 'alice', reviewerUsers: [me], codeOwnerReviewers: [], timeline: asked('alice') });
    const since = pr.timeline[0]!.at;
    expect(single(pr)).toEqual({ kind: 'you', move: 'review', who: null, what: 'alice picked you to review', prKey: pr.key, reviewAsk: 'picked', since });
    expect(single({ ...pr, timeline: asked('ben') })).toMatchObject({ what: 'ben pulled you in to review', reviewAsk: 'pulled_in' });
    // Routed: CODEOWNERS or a bot made it; the words stay as before and no reviewAsk is set.
    expect(single({ ...pr, codeOwnerReviewers: [me] })).toEqual({ kind: 'you', move: 'review', who: null, what: 'Review, alice asked', prKey: pr.key, since });
    expect(single({ ...pr, timeline: asked('posthog[bot]') })).toEqual({ kind: 'you', move: 'review', who: null, what: 'Review', prKey: pr.key, since });
  });

  it('marks a hard code owner team request for the order, keeping the team words', () => {
    const team = 'acme/team-platform';
    const pr = makePr({ author: 'alice', reviewerTeams: [team], codeOwnerReviewers: [team], baseRequiresCodeOwnerReview: true });
    expect(single(pr)).toMatchObject({ kind: 'you', move: 'review', what: 'Review for team-platform', reviewAsk: 'code_owner' });
    expect(single({ ...pr, baseRequiresCodeOwnerReview: false })).not.toHaveProperty('reviewAsk');
  });

  it('keeps a re-request after your changes request a re-review, picked or not', () => {
    const changes = makeReview({ author: me, state: 'CHANGES_REQUESTED', submittedAt: at(5), commitOid: 'old' });
    const pr = makePr({ author: 'alice', reviewerUsers: [me], codeOwnerReviewers: [], reviews: [changes], timeline: [makeTimelineItem({ actor: 'alice', subject: me, at: at(10) })] });
    expect(single(pr)).toEqual({ kind: 'you', move: 're_review', who: null, what: 'Re-review, alice asked', prKey: pr.key, since: at(10) });
  });

  it('names who asked you, not whoever requested someone else later', () => {
    const timeline = [
      makeTimelineItem({ id: 't1', actor: 'rowan', subject: me, at: at(1) }),
      makeTimelineItem({ id: 't2', actor: 'ada', subject: 'sol', at: at(2) }),
    ];
    const pr = makePr({ author: 'rowan', reviewerUsers: [me, 'sol'], timeline });
    expect(single(pr).what).toBe('Review, rowan asked');
  });

  it("waits on the author while an outsider's change request stands on a routed team request", () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra'] };
    const pr = makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'], reviews: [makeReview({ author: 'ada', state: 'CHANGES_REQUESTED' })] });
    expect(turnOf(singleTile(pr), [pr], [], [], withTeam)).toMatchObject({ kind: 'them', who: 'rowan', what: "to address ada's changes" });
    // Asked personally, the review is still yours.
    const personal = { ...pr, reviewerUsers: [me] };
    expect(turnOf(singleTile(personal), [personal], [], [], withTeam)).toMatchObject({ kind: 'you' });
  });

  it('names the requester once the author pushed and asked them to re-review, on a routed team request', () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra'] };
    const changes = makeReview({ author: 'ada', state: 'CHANGES_REQUESTED', submittedAt: at(10) });
    const pr = makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'], reviews: [changes] });
    const turn = (p: Pr) => turnOf(singleTile(p), [p], [], [], withTeam);
    const pushed = { ...pr, commits: [makeCommit({ author: 'rowan', committedAt: at(20) })] };
    // Pushed but not asked again: still the author's move.
    expect(turn(pushed)).toMatchObject({ kind: 'them', who: 'rowan', what: "to address ada's changes" });
    // Asked again but no push: the author has not moved yet.
    expect(turn({ ...pr, reviewerUsers: ['ada'] })).toMatchObject({ kind: 'them', who: 'rowan', what: "to address ada's changes" });
    expect(turn({ ...pushed, reviewerUsers: ['ada'] })).toEqual({ kind: 'them', who: 'ada', what: 'to re-review', prKey: pr.key });
    // A force push counts as a push too.
    const forced = { ...pr, reviewerUsers: ['ada'], timeline: [makeTimelineItem({ kind: 'head_ref_force_pushed', actor: 'rowan', at: at(20), subject: null })] };
    expect(turn(forced)).toMatchObject({ kind: 'them', who: 'ada', what: 'to re-review' });
  });

  it('waits on the author while any outsider change request lacks a re-review, on a routed team request', () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra'] };
    const reviews = [
      makeReview({ id: 'r-bob', author: 'bob', state: 'CHANGES_REQUESTED', submittedAt: at(10) }),
      makeReview({ id: 'r-carol', author: 'carol', state: 'CHANGES_REQUESTED', body: 'Please split the migration.', submittedAt: at(12) }),
    ];
    const pr = makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'], reviews, commits: [makeCommit({ author: 'rowan', committedAt: at(20) })] });
    const turn = (p: Pr) => turnOf(singleTile(p), [p], [], [], withTeam);
    expect(turn({ ...pr, reviewerUsers: ['bob'] })).toMatchObject({ kind: 'them', who: 'rowan', what: "to address carol's changes" });
    expect(turn({ ...pr, reviewerUsers: ['bob', 'carol'] })).toMatchObject({ kind: 'them', who: 'bob', what: 'to re-review' });
  });

  it('names the re-reviewer on a team request a teammate picked up with a change request', () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra'] };
    const changes = makeReview({ author: 'lyra', state: 'CHANGES_REQUESTED', submittedAt: at(10) });
    const pr = makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'], reviews: [changes] });
    const turn = (p: Pr) => turnOf(singleTile(p), [p], [], [], withTeam);
    expect(turn(pr)).toMatchObject({ kind: 'them', who: 'lyra', what: 'is reviewing' });
    const again = { ...pr, reviewerUsers: ['lyra'], commits: [makeCommit({ author: 'rowan', committedAt: at(20) })] };
    expect(turn(again)).toMatchObject({ kind: 'them', who: 'lyra', what: 'to re-review' });
  });

  it('gives no move on a routed team request when the glance says not yours', () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra'] };
    const turn = (pr: Pr) =>
      whoseTurn({ tile: singleTile(pr), prs: new Map([[pr.key, pr]]), events: new Map(), userStates: new Map(), viewer: withTeam, notYours: new Set([pr.key]) });
    expect(turn(makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'] })).kind).toBe('none');
    // A teammate's PR and a personal request stay yours, whatever the glance says.
    expect(turn(makePr({ author: 'lyra', reviewerTeams: ['acme/team-platform'] })).kind).toBe('you');
    expect(turn(makePr({ author: 'rowan', reviewerUsers: [me] })).kind).toBe('you');
  });

  it('asks for a team review only while no one else reviewed', () => {
    const pr = makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'] });
    expect(single(pr)).toMatchObject({ kind: 'you', what: 'Review for team-platform' });
    const taken = { ...pr, reviews: [makeReview({ author: 'lyra', state: 'COMMENTED' })] };
    expect(single(taken)).toMatchObject({ kind: 'them', who: 'lyra', what: 'is reviewing' });
    const approved = { ...taken, reviewDecision: 'APPROVED' as const };
    expect(single(approved)).toMatchObject({ kind: 'them', who: 'rowan', what: 'to merge' });
  });

  it('counts only teammates as picking up a team review once team members are known', () => {
    const withTeam: Viewer = { ...viewer, teams: ['acme/team-platform'], teamMembers: ['lyra'] };
    const pr = makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'] });
    const outsider = { ...pr, reviews: [makeReview({ author: 'mira', state: 'COMMENTED' })] };
    expect(turnOf(singleTile(outsider), [outsider], [], [], withTeam)).toMatchObject({ kind: 'you', what: 'Review for team-platform' });
    const teammate = { ...pr, reviews: [makeReview({ author: 'mira', state: 'COMMENTED' }), makeReview({ author: 'lyra', state: 'COMMENTED' })] };
    expect(turnOf(singleTile(teammate), [teammate], [], [], withTeam)).toMatchObject({ kind: 'them', who: 'lyra', what: 'is reviewing' });
  });

  it('asks for a team review on a teammate\'s PR like a personal one, naming the author', () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra', 'rowan'] };
    const pr = makePr({ author: 'lyra', reviewerTeams: ['acme/team-platform'] });
    const turn = (p: Pr) => turnOf(singleTile(p), [p], [], [], withTeam);
    expect(turn(pr)).toMatchObject({ kind: 'you', what: "Review for team-platform: lyra's PR" });
    // A teammate's comment alone does not cover it.
    const commented = { ...pr, reviews: [makeReview({ author: 'rowan', state: 'COMMENTED' })] };
    expect(turn(commented)).toMatchObject({ kind: 'you', what: "Review for team-platform: lyra's PR" });
    const changes = { ...pr, reviews: [makeReview({ author: 'rowan', state: 'CHANGES_REQUESTED' })] };
    expect(turn(changes)).toMatchObject({ kind: 'them', who: 'rowan', what: 'is reviewing' });
    const approved = { ...pr, reviewDecision: 'APPROVED' as const, reviews: [makeReview({ author: 'rowan', state: 'APPROVED' })] };
    expect(turn(approved)).toMatchObject({ kind: 'them', who: 'lyra', what: 'to merge' });
  });

  it('keeps the routed team request wording on a PR from outside the team', () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra', 'rowan'] };
    const pr = makePr({ author: 'ada', reviewerTeams: ['acme/team-platform'] });
    expect(turnOf(singleTile(pr), [pr], [], [], withTeam)).toMatchObject({ kind: 'you', what: 'Review for team-platform' });
    const commented = { ...pr, reviews: [makeReview({ author: 'rowan', state: 'COMMENTED' })] };
    expect(turnOf(singleTile(commented), [commented], [], [], withTeam)).toMatchObject({ kind: 'them', who: 'rowan', what: 'is reviewing' });
  });

  it('adds the review to an ask on a teammate\'s PR with a team request', () => {
    const withTeam: Viewer = { ...viewer, teamMembers: ['lyra'] };
    const pr = makePr({ author: 'lyra', reviewerTeams: ['acme/team-platform'] });
    const mention = makeEvent({ kind: 'mention', ruleLoudness: 'loud', actor: 'lyra', at: at(30) });
    expect(turnOf(singleTile(pr), [pr], [mention], [], withTeam)).toMatchObject({ kind: 'you', what: 'Review, lyra mentioned you' });
  });

  it('never asks to re-check commits that landed after your approval', () => {
    const pr = makePr({
      author: 'rowan',
      reviewerUsers: [me],
      headOid: 'c3',
      commits: [makeCommit({ oid: 'c1' }), makeCommit({ oid: 'c2' }), makeCommit({ oid: 'c3' })],
    });
    const approved = makeUserState({ prKey: pr.key, approvedAt: at(1), approvedCommitOid: 'c1' });
    expect(single(pr, [], [approved])).toMatchObject({ kind: 'them', who: 'rowan', what: 'to merge' });
  });

  it('counts a github.com approval of an older head as standing', () => {
    const pr = makePr({ author: 'rowan', headOid: 'c2', commits: [makeCommit({ oid: 'c1' }), makeCommit({ oid: 'c2' })] });
    const withReview = { ...pr, reviews: [makeReview({ author: me, commitOid: 'c1' })] };
    expect(single(withReview)).toMatchObject({ kind: 'them', who: 'rowan', what: 'to merge' });
  });

  it('asks you to answer a mention or question you have not replied to', () => {
    const pr = makePr({ author: 'rowan' });
    const question = makeEvent({ kind: 'question_to_user', ruleLoudness: 'loud', actor: 'lyra', at: at(10) });
    expect(single(pr, [question])).toMatchObject({ kind: 'you', what: "Answer lyra's question" });
    const answered = { ...pr, comments: [makeComment({ author: me, createdAt: at(11) })] };
    const reply = makeEvent({ id: 'own-reply', kind: 'comment', actor: me, at: at(11) });
    expect(single(answered, [question, reply]).kind).toBe('none');
  });

  it('says what a mention or reply did instead of presuming a reply; a question still asks for an answer', () => {
    const pr = makePr({ author: 'rowan' });
    expect(single(pr, [makeEvent({ kind: 'mention', ruleLoudness: 'loud', actor: 'lyra', at: at(10) })])).toMatchObject({ kind: 'you', move: 'reply', what: 'lyra mentioned you' });
    expect(single(pr, [makeEvent({ kind: 'team_mention', ruleLoudness: 'loud', actor: 'lyra', at: at(10) })])).toMatchObject({ move: 'reply', what: 'lyra mentioned your team' });
    expect(single(pr, [makeEvent({ kind: 'reply_to_user', ruleLoudness: 'loud', actor: 'lyra', at: at(10) })])).toMatchObject({ move: 'reply', what: 'lyra replied to you' });
  });

  it('says a team mention clears on read only when nothing else waits on you once it is read', () => {
    const pr = makePr({ author: 'rowan' });
    const team = makeEvent({ id: 'team', kind: 'team_mention', ruleLoudness: 'loud', actor: 'lyra', at: at(20) });
    expect(single(pr, [team])).toMatchObject({ move: 'reply', teamAsk: true });
    // An older personal question survives the read.
    const question = makeEvent({ id: 'question', kind: 'question_to_user', ruleLoudness: 'loud', actor: 'ada', at: at(10) });
    expect(single(pr, [question, team])).toMatchObject({ move: 'reply', what: 'lyra mentioned your team' });
    expect(single(pr, [question, team]).teamAsk).toBeUndefined();
    // So does a team review request: after the read it is a review move.
    const requested = makePr({ author: 'rowan', reviewerTeams: viewer.teams.slice(0, 1) });
    expect(single(requested, [team]).teamAsk).toBeUndefined();
  });

  it('counts your push on your own PR as the answer to a mention ("needs a merge-in from master")', () => {
    const own = makePr({ author: me, commits: [makeCommit({ oid: 'c-own', author: me, committedAt: at(20) })] });
    const mention = makeEvent({ kind: 'mention', ruleLoudness: 'loud', actor: 'lyra', at: at(10) });
    const push = makeEvent({ id: 'own-push', kind: 'commits_pushed', actor: me, at: at(20), sourceId: 'c-own' });
    expect(single(own, [mention])).toMatchObject({ kind: 'you', move: 'reply', what: 'lyra mentioned you' });
    expect(single(own, [mention, push]).kind).not.toBe('you');
    // A push on someone else's PR is no touch.
    const others = { ...own, author: 'rowan' };
    expect(single(others, [mention, push])).toMatchObject({ kind: 'you', move: 'reply' });
  });

  it('folds a mention into the review ask', () => {
    const pr = makePr({ author: 'rowan', reviewerUsers: [me] });
    const mention = makeEvent({ kind: 'mention', ruleLoudness: 'loud', actor: 'lyra' });
    expect(single(pr, [mention]).what).toBe('Review, lyra mentioned you');
  });

  it('ignores mentions by bots and by yourself', () => {
    const pr = makePr({ author: 'rowan' });
    const bot = makeEvent({ kind: 'mention', ruleLoudness: 'loud', actor: 'github-actions', isBot: true });
    const self = makeEvent({ kind: 'mention', ruleLoudness: 'loud', actor: me });
    expect(single(pr, [bot, self]).kind).toBe('none');
  });

  it('asks nothing for a reply the events agent lowered, like a plain thanks', () => {
    const pr = makePr({ author: 'rowan' });
    const thanks = makeEvent({ kind: 'reply_to_user', ruleLoudness: 'loud', actor: 'rowan', summary: "rowan replied to you: thanks, that's fine" });
    expect(single(pr, [thanks])).toMatchObject({ kind: 'you', move: 'reply', what: 'rowan replied to you' });
    const lowered: PrEvent = { ...thanks, override: { loudness: 'quiet', reason: 'Only says thanks.', by: 'agent' } };
    expect(single(pr, [lowered])).toEqual({ kind: 'none', who: null, what: '', prKey: null });
    const muted: PrEvent = { ...thanks, override: { loudness: 'muted', reason: 'Noise.', by: 'agent' } };
    expect(single(pr, [muted]).kind).toBe('none');
  });

  it('falls through to the rest of the rules once the agent lowered the ask', () => {
    // You reviewed with a comment, the author said thanks: waiting on the author, not on you.
    const pr = makePr({ author: 'rowan', reviews: [makeReview({ author: me, state: 'COMMENTED', submittedAt: at(5) })] });
    const thanks = makeEvent({ kind: 'reply_to_user', ruleLoudness: 'loud', actor: 'rowan', at: at(10) });
    expect(single(pr, [thanks]).kind).toBe('you');
    const lowered: PrEvent = { ...thanks, override: { loudness: 'quiet', reason: 'Only says thanks.', by: 'agent' } };
    expect(single(pr, [lowered])).toMatchObject({ kind: 'them', who: 'rowan', what: 'to reply' });
    // On a draft the lowered reply is not a move either.
    expect(single({ ...pr, isDraft: true }, [lowered]).kind).toBe('none');
  });
});

describe('whoseTurn: on your own PR', () => {
  const own = makePr({ author: me });

  it('asks you to answer threads from others', () => {
    const threads = [
      makeThread('t1', [makeComment({ author: 'mira' })]),
      makeThread('t2', [makeComment({ author: me }), makeComment({ id: 'c2', author: 'mira' })]),
      makeThread('t3', [makeComment({ author: 'mira' }), makeComment({ id: 'c3', author: me })]),
    ];
    expect(single({ ...own, threads })).toMatchObject({ kind: 'you', what: 'Answer 2 threads from mira' });
  });

  it('asks you to address requested changes', () => {
    const changes = { ...own, reviews: [makeReview({ author: 'ada', state: 'CHANGES_REQUESTED' })] };
    expect(single(changes).what).toBe("Address ada's changes");
    const cleared = { ...changes, reviews: [...changes.reviews, makeReview({ id: 'r2', author: 'ada', submittedAt: at(30) })] };
    expect(single(cleared).what).not.toBe("Address ada's changes");
  });

  it('waits on the requester once you pushed and asked them to re-review', () => {
    const changes = { ...own, reviews: [makeReview({ author: 'ada', state: 'CHANGES_REQUESTED', submittedAt: at(10) })] };
    const pushed = { ...changes, commits: [makeCommit({ author: me, committedAt: at(20) })] };
    expect(single(pushed)).toMatchObject({ kind: 'you', what: "Address ada's changes" });
    expect(single({ ...pushed, reviewerUsers: ['ada', 'sol'] })).toEqual({ kind: 'them', who: 'ada', what: 'to re-review', prKey: own.key });
    // A push from before the change request does not count.
    const early = { ...changes, reviewerUsers: ['ada'], commits: [makeCommit({ author: me, committedAt: at(5) })] };
    expect(single(early)).toMatchObject({ kind: 'you', what: "Address ada's changes" });
  });

  it('keeps the move yours while any change request has no re-review asked since your push', () => {
    const reviews = [
      makeReview({ id: 'r-bob', author: 'bob', state: 'CHANGES_REQUESTED', submittedAt: at(10) }),
      // Carol asked for changes in the review body alone: no thread waits on you.
      makeReview({ id: 'r-carol', author: 'carol', state: 'CHANGES_REQUESTED', body: 'Please split the migration.', submittedAt: at(12) }),
    ];
    const pushed = { ...own, reviews, commits: [makeCommit({ author: me, committedAt: at(20) })] };
    expect(single({ ...pushed, reviewerUsers: ['bob'] })).toMatchObject({ kind: 'you', move: 'address_changes', what: "Address carol's changes" });
    expect(single(pushed)).toMatchObject({ kind: 'you', what: "Address bob's changes" });
    expect(single({ ...pushed, reviewerUsers: ['bob', 'carol'] })).toEqual({ kind: 'them', who: 'bob', what: 'to re-review', prKey: own.key });
  });

  it('says it waits on the first requested reviewer', () => {
    expect(single({ ...own, reviewerUsers: ['sol', 'lyra'] })).toEqual({ kind: 'them', who: 'sol', what: 'and 1 more', prKey: own.key, lead: 'Waiting on' });
    expect(single({ ...own, reviewerTeams: ['acme/team-platform'] })).toEqual({ kind: 'them', who: 'acme/team-platform', what: '', prKey: own.key, lead: 'Waiting on' });
    expect(single({ ...own, reviewerUsers: ['sol'], reviewerTeams: ['acme/team-platform'] })).toMatchObject({ who: 'sol', what: 'and 1 more' });
  });

  it('names a hard code owner first and marks it, without a Blocked lead', () => {
    const security = 'acme/team-security';
    const hard = { ...own, reviewerUsers: ['sol'], reviewerTeams: ['acme/team-platform', security], codeOwnerReviewers: [security], baseRequiresCodeOwnerReview: true };
    expect(single(hard)).toEqual({ kind: 'them', who: security, whoName: 'team-security', what: '(CODEOWNERS) and 2 more', prKey: own.key, lead: 'Waiting on', codeOwners: true });
    expect(single({ ...hard, reviewerUsers: [], reviewerTeams: [security] })).toMatchObject({ who: security, whoName: 'team-security', what: '(CODEOWNERS)', lead: 'Waiting on' });
    // Another org's team or a user keeps its full name.
    const otherOrg = { ...hard, reviewerTeams: ['partner/security'], codeOwnerReviewers: ['partner/security'] };
    expect(single(otherOrg)).toMatchObject({ who: 'partner/security', whoName: 'partner/security', what: '(CODEOWNERS) and 1 more' });
    expect(single({ ...hard, reviewerTeams: [], codeOwnerReviewers: ['sol'] })).toMatchObject({ who: 'sol', whoName: 'sol', what: '(CODEOWNERS)' });
    // Not hard: no whoName, the other footers stay as they were.
    expect(single({ ...hard, baseRequiresCodeOwnerReview: false })).not.toHaveProperty('whoName');
    expect(single({ ...hard, baseRequiresCodeOwnerReview: false })).not.toHaveProperty('codeOwners');
    // Soft branch or unknown: users first as before.
    expect(single({ ...hard, baseRequiresCodeOwnerReview: false })).toMatchObject({ who: 'sol', what: 'and 2 more' });
    const { baseRequiresCodeOwnerReview: _known, ...unknown } = hard;
    expect(single(unknown)).toMatchObject({ who: 'sol', what: 'and 2 more' });
  });

  it('splits the CODEOWNERS mark from the rest so the footer keeps it whole', () => {
    const security = 'acme/team-security';
    const hard = { ...own, reviewerUsers: ['sol'], reviewerTeams: [security], codeOwnerReviewers: [security], baseRequiresCodeOwnerReview: true };
    expect(codeOwnersParts(single(hard))).toEqual({ mark: '(CODEOWNERS)', rest: 'and 1 more' });
    expect(codeOwnersParts(single({ ...hard, reviewerUsers: [] }))).toEqual({ mark: '(CODEOWNERS)', rest: '' });
    expect(codeOwnersParts(single({ ...hard, baseRequiresCodeOwnerReview: false }))).toBeNull();
    expect(codeOwnersParts({ kind: 'them', who: 'sol', what: '(CODEOWNERS) lookalike', prKey: own.key })).toBeNull();
  });

  it('names the PR on a multi-PR tile while waiting', () => {
    const second = makePr({ number: 2, author: me, reviewerUsers: ['sol'] });
    const tile: Tile = {
      id: 'set:x',
      topicId: 'topic-1',
      kind: 'set',
      title: 'set',
      members: [{ prKey: second.key, provenance: { kind: 'pinged', reason: 'author' } }, { prKey: 'acme/app#9', provenance: { kind: 'pinged', reason: 'author' } }],
      stacks: [],
    };
    expect(turnOf(tile, [second])).toMatchObject({ kind: 'them', who: 'sol', what: 'on #2', lead: 'Waiting on' });
  });

  it('never asks you to review your own PR, even when your team is requested', () => {
    const teamAsked = { ...own, reviewerTeams: ['acme/team-platform'] };
    const requested = makeEvent({ prKey: own.key, kind: 'review_requested', actor: 'github-actions', isBot: true, ruleLoudness: 'loud' });
    const turn = single(teamAsked, [requested]);
    expect(turn.kind).toBe('them');
    expect(turn.what).not.toContain('Review');
  });

  it('asks nothing of you after a bot comment or a finished review', () => {
    const botComment = makeEvent({ prKey: own.key, kind: 'bot_comment', actor: 'greptile-apps[bot]', isBot: true, ruleLoudness: 'loud' });
    const reviewed = { ...own, reviews: [makeReview({ author: 'lyra', state: 'COMMENTED' })] };
    const review = makeEvent({ prKey: own.key, kind: 'review_commented', actor: 'lyra', ruleLoudness: 'loud' });
    expect(single(own, [botComment]).kind).toBe('none');
    expect(single(reviewed, [review]).kind).toBe('none');
  });

  it('asks you to merge once it is approved', () => {
    expect(single({ ...own, reviewDecision: 'APPROVED' }).what).toBe('Merge, it is approved');
    expect(isMergeApprovedMove(single({ ...own, reviewDecision: 'APPROVED' }))).toBe(true);
    expect(single({ ...own, reviewDecision: 'APPROVED', isDraft: true }).kind).toBe('none');
  });

  describe('in the merge queue', () => {
    const trunk = (body: string, minutes: number) => makeComment({ id: `t${minutes}`, author: 'trunk-io[bot]', body, createdAt: at(minutes) });
    const testing = trunk('🧪\u2002Running tests on this pull request - [details](https://trunk.example/1).', 5);
    const failed = trunk('Stacked PR [12](https://github.com/acme/app/pull/12) failed testing in the merge queue. Please investigate the failure and re-submit the stack.', 9);
    const approved = { ...own, reviewDecision: 'APPROVED' as const };

    it('waits on the queue, not on you, while it is queued', () => {
      const turn = single({ ...approved, comments: [testing] });
      expect(turn).toEqual({ kind: 'them', who: null, what: 'Waiting on the merge queue', prKey: own.key });
      expect(isMergeApprovedMove(turn)).toBe(false);
      // GitHub's own merge queue too.
      const queued = { ...approved, timeline: [makeTimelineItem({ id: 'q1', kind: 'added_to_merge_queue', subject: null })] };
      expect(single(queued).what).toBe('Waiting on the merge queue');
    });

    it('asks you to re-submit once the queue took it out, with the reason', () => {
      const turn = single({ ...approved, comments: [testing, failed] });
      expect(turn).toEqual({ kind: 'you', move: 'merge', who: null, what: 'Re-submit to the merge queue: tests failed', prKey: own.key });
      expect(isMergeApprovedMove(turn)).toBe(true);
    });

    it('ignores a stale queue failure once the PR is converted to draft', () => {
      const draft = { ...approved, isDraft: true, comments: [testing, failed] };
      expect(single(draft).what).not.toContain('merge queue');
      expect(prStatus(draft)).toMatchObject({ lifecycle: 'draft', mergeQueue: null, icon: 'draft' });
      expect(mergeQueueState(draft)).toBeNull();
      expect(mergeQueueFailureAt(draft, at(9))).toBeNull();
    });

    it("waits on the queue on someone else's PR too, even after you approved it", () => {
      const theirs = makePr({ author: 'sol', comments: [testing], reviews: [makeReview({ author: me, commitOid: 'head' })] });
      expect(single(theirs)).toEqual({ kind: 'them', who: null, what: 'Waiting on the merge queue', prKey: theirs.key });
      const queued = { ...theirs, comments: [], timeline: [makeTimelineItem({ id: 'q1', kind: 'added_to_merge_queue', subject: null })] };
      expect(single(queued).what).toBe('Waiting on the merge queue');
    });

    it("leaves the re-submit to the author on someone else's PR, with the reason", () => {
      const theirs = makePr({ author: 'sol', comments: [testing, failed], reviews: [makeReview({ author: me, commitOid: 'head' })] });
      expect(single(theirs)).toEqual({ kind: 'them', who: 'sol', what: 'to re-submit to the merge queue: tests failed', prKey: theirs.key });
    });
  });
});

describe('whoseTurn: waiting on them', () => {
  it('waits on the author to merge after you approved the head', () => {
    const pr = makePr({ author: 'sol', reviews: [makeReview({ author: me, commitOid: 'head' })] });
    expect(single(pr)).toEqual({ kind: 'them', who: 'sol', what: 'to merge', prKey: pr.key });
  });

  it('waits on the author to address your threads or changes', () => {
    const reviewed = makePr({ author: 'rowan', reviews: [makeReview({ author: me, state: 'COMMENTED' })] });
    expect(single(reviewed).what).toBe('to reply');
    const threads = [makeThread('t1', [makeComment({ author: me })]), makeThread('t2', [makeComment({ author: me })])];
    expect(single({ ...reviewed, threads }).what).toBe('to address 2 threads');
    const changes = makePr({ author: 'rowan', reviews: [makeReview({ author: me, state: 'CHANGES_REQUESTED' })] });
    expect(single(changes).what).toBe('to address your changes');
  });
});

describe('whoseTurn: nobody', () => {
  it('has no turn on merged or closed PRs, or when you only follow', () => {
    expect(single(makePr({ state: 'MERGED', reviewerUsers: [me] })).kind).toBe('none');
    expect(single(makePr({ state: 'CLOSED' })).kind).toBe('none');
    expect(single(makePr({ author: 'mae' }))).toEqual({ kind: 'none', who: null, what: '', prKey: null });
  });

  it('has no turn without a viewer', () => {
    const pr = makePr({ reviewerUsers: [me] });
    const turn = whoseTurn({ tile: singleTile(pr), prs: new Map([[pr.key, pr]]), events: new Map(), userStates: new Map(), viewer: null });
    expect(turn.kind).toBe('none');
  });
});

describe('whoseTurn: multi-PR tiles', () => {
  it('picks the most urgent pinged member and names the PR', () => {
    const approved = makePr({ number: 1, author: 'rowan', reviews: [makeReview({ author: me })] });
    const asked = makePr({ number: 2, author: 'rowan', reviewerUsers: [me] });
    const pulled = makePr({ number: 3, author: me });
    const tile: Tile = {
      id: 'stack:x',
      topicId: 'topic-1',
      kind: 'stack',
      title: 'stack',
      members: [
        { prKey: approved.key, provenance: { kind: 'pinged', reason: 'review_requested' } },
        { prKey: asked.key, provenance: { kind: 'pinged', reason: 'review_requested' } },
        { prKey: pulled.key, provenance: { kind: 'pulled_in', reason: 'stack layer above #2' } },
      ],
      stacks: [{ id: 'stack:x', prKeys: [approved.key, asked.key, pulled.key] }],
    };
    expect(turnOf(tile, [approved, asked, pulled])).toEqual({ kind: 'you', move: 'review', who: null, what: 'Review on #2', prKey: asked.key });
    const pushedOnFirst = { ...approved, headOid: 'c2', commits: [makeCommit({ oid: 'head' }), makeCommit({ oid: 'c2' })] };
    const news = makeEvent({ prKey: approved.key, kind: 'commits_after_approval', ruleLoudness: 'loud', at: at(50) });
    // A push after the approval (even one the agent raised) is not a re-check move; the review on #2 is.
    expect(turnOf(tile, [pushedOnFirst, asked, pulled], [news])).toMatchObject({ what: 'Review on #2' });
    // The layer above still needs an approval, so the stack cannot land yet ("Blocked:" on every stack, 2026-10-11).
    expect(turnOf(tile, [approved, { ...asked, state: 'MERGED' }, pulled])).toEqual({
      kind: 'them',
      who: null,
      what: 'Blocked: #3 needs an approving review',
      prKey: pulled.key,
    });
    expect(turnOf(tile, [approved, { ...asked, state: 'MERGED' }, { ...pulled, reviewDecision: 'APPROVED' }])).toEqual({
      kind: 'them',
      who: 'rowan',
      what: 'to merge on #1',
      prKey: approved.key,
    });
  });
});

describe('whoseTurn: stacks land together', () => {
  const bottom = makePr({ number: 1, author: me, reviewDecision: 'APPROVED' });
  const top = makePr({ number: 2, author: me, reviewDecision: 'REVIEW_REQUIRED', reviewerTeams: ['acme/team-security'] });

  function stackTile(layers: Pr[], tracked: Pr[] = layers): Tile {
    return {
      id: `stack:${layers[0]!.key}`,
      topicId: 'topic-1',
      kind: 'stack',
      title: 'stack',
      members: layers.map((pr) => ({
        prKey: pr.key,
        provenance: tracked.includes(pr) ? { kind: 'pinged', reason: 'author' } : { kind: 'pulled_in', reason: 'stack layer above #1' },
      })),
      stacks: [{ id: `stack:${layers[0]!.key}`, prKeys: layers.map((pr) => pr.key) }],
    };
  }

  it('names the layer above that holds the stack instead of "Merge, it is approved"', () => {
    expect(turnOf(stackTile([bottom, top]), [bottom, top])).toEqual({
      kind: 'them',
      who: 'acme/team-security',
      what: 'to review #2',
      lead: 'Blocked:',
      prKey: top.key,
    });
    // Also when the held layer is only pulled in.
    expect(turnOf(stackTile([bottom, top], [bottom]), [bottom, top])).toMatchObject({ kind: 'them', who: 'acme/team-security', what: 'to review #2' });
  });

  it('keeps the merge once every layer can land, or the upper layer merged', () => {
    const approvedTop = { ...top, reviewDecision: 'APPROVED' as const, reviewerTeams: [] };
    expect(turnOf(stackTile([bottom, approvedTop]), [bottom, approvedTop])).toMatchObject({ kind: 'you', move: 'merge', what: 'Merge, it is approved on #1' });
    const mergedTop = { ...top, state: 'MERGED' as const };
    expect(turnOf(stackTile([bottom, mergedTop]), [bottom, mergedTop])).toMatchObject({ kind: 'you', move: 'merge' });
  });

  it('lets a lower layer merge alone on its own row, but never an upper layer whose base still waits', () => {
    expect(prWhoseTurn({ pr: bottom, events: [], userState: null, viewer, layersBelow: [] })).toMatchObject({ kind: 'you', move: 'merge' });
    const heldBottom = { ...bottom, reviewDecision: 'REVIEW_REQUIRED' as const, reviewerUsers: ['ada'] };
    const approvedTop = { ...top, reviewDecision: 'APPROVED' as const, reviewerTeams: [] };
    expect(prWhoseTurn({ pr: approvedTop, events: [], userState: null, viewer, layersBelow: [heldBottom] })).toEqual({
      kind: 'them',
      who: 'ada',
      what: 'to review #1',
      lead: 'Blocked:',
      prKey: heldBottom.key,
    });
    expect(prWhoseTurn({ pr: approvedTop, events: [], userState: null, viewer, layersBelow: [] })).toMatchObject({ kind: 'you', move: 'merge' });
  });

  it("makes the holding layer the viewer's move when it is theirs to fix", () => {
    const draftTop = { ...top, isDraft: true, reviewerTeams: [] };
    expect(turnOf(stackTile([bottom, draftTop], [bottom]), [bottom, draftTop])).toEqual({ kind: 'you', move: 'merge', who: null, what: 'Mark #2 ready for review', prKey: draftTop.key });
    const changesTop = { ...top, reviewerTeams: [], reviewDecision: 'CHANGES_REQUESTED' as const, reviews: [makeReview({ author: 'ada', state: 'CHANGES_REQUESTED' })] };
    expect(turnOf(stackTile([bottom, changesTop], [bottom]), [bottom, changesTop])).toMatchObject({ kind: 'you', move: 'address_changes', what: "Address ada's changes on #2" });
  });

  // Owner, 2026-10-11 (B-A-12): "Blocked:" on every stack, not only the viewer's.
  it("says Blocked on someone else's stack too, instead of the author's merge", () => {
    const solBottom = makePr({ number: 1, author: 'sol', reviewDecision: 'APPROVED', reviews: [makeReview({ author: me, state: 'APPROVED' })] });
    const solTop = makePr({ number: 2, author: 'sol', reviewDecision: 'REVIEW_REQUIRED', reviewerTeams: ['acme/team-security'] });
    expect(turnOf(stackTile([solBottom, solTop], [solBottom]), [solBottom, solTop])).toEqual({
      kind: 'them',
      who: 'acme/team-security',
      what: 'to review #2',
      lead: 'Blocked:',
      prKey: solTop.key,
    });
    const approvedTop = { ...solTop, reviewDecision: 'APPROVED' as const, reviewerTeams: [], reviews: [makeReview({ author: me, state: 'APPROVED' })] };
    expect(prWhoseTurn({ pr: approvedTop, events: [], userState: null, viewer, layersBelow: [{ ...solBottom, reviewDecision: 'REVIEW_REQUIRED', reviewerUsers: ['ada'] }] })).toMatchObject({
      kind: 'them',
      who: 'ada',
      what: 'to review #1',
      lead: 'Blocked:',
    });
    const hardBottom = { ...solBottom, reviewDecision: 'REVIEW_REQUIRED' as const, reviewerUsers: ['ada'], reviewerTeams: ['acme/team-security'], codeOwnerReviewers: ['acme/team-security'], baseRequiresCodeOwnerReview: true };
    expect(prWhoseTurn({ pr: approvedTop, events: [], userState: null, viewer, layersBelow: [hardBottom] })).toMatchObject({
      kind: 'them',
      who: 'acme/team-security',
      whoName: 'team-security',
      what: '(CODEOWNERS) and 1 more to review #1',
      lead: 'Blocked:',
      codeOwners: true,
    });
    expect(turnOf(stackTile([solBottom, approvedTop]), [solBottom, approvedTop])).toMatchObject({ kind: 'them', who: 'sol', what: 'to merge on #1' });
  });

  it('says a layer needs an approval when nobody is asked', () => {
    const unasked = { ...top, reviewerTeams: [] };
    expect(turnOf(stackTile([bottom, unasked], [bottom]), [bottom, unasked])).toEqual({ kind: 'them', who: null, what: 'Blocked: #2 needs an approving review', prKey: unasked.key });
  });
});

describe('whoseTurn: drafts', () => {
  const draft = makePr({ author: 'rowan', isDraft: true, reviewerUsers: [me] });

  it('never asks for a review, a re-check or a merge on a draft', () => {
    const requested = makeEvent({ kind: 'review_requested', actor: 'rowan' });
    expect(single(draft, [requested]).kind).toBe('none');
    const approvedOld = { ...draft, headOid: 'c2', reviews: [makeReview({ author: me, commitOid: 'head' })], commits: [makeCommit({ oid: 'head' }), makeCommit({ oid: 'c2' })] };
    expect(single(approvedOld).kind).toBe('none');
    const ownApproved = makePr({ author: me, isDraft: true, reviewDecision: 'APPROVED' });
    expect(single(ownApproved).kind).toBe('none');
  });

  it('is your move only for a personal question or mention', () => {
    const question = makeEvent({ kind: 'question_to_user', ruleLoudness: 'loud', actor: 'ada', at: at(30) });
    const team = makeEvent({ kind: 'team_mention', ruleLoudness: 'loud', actor: 'ada', at: at(30) });
    expect(single(draft, [question])).toMatchObject({ kind: 'you', what: "Answer ada's question on draft" });
    expect(single(draft, [team]).kind).toBe('none');
  });

  it('asks you to address comments on your own draft', () => {
    const own = makePr({ author: me, isDraft: true, threads: [makeThread('t1', [makeComment({ author: 'mira' })]), makeThread('t2', [makeComment({ author: 'mira' })])] });
    expect(single(own)).toMatchObject({ kind: 'you', what: 'Address 2 comments on your draft' });
    expect(single({ ...own, threads: [] }).kind).toBe('none');
  });

  it('turns back to a review once the draft is ready', () => {
    const timeline = [makeTimelineItem({ actor: 'rowan', subject: me })];
    expect(single({ ...draft, isDraft: false, timeline })).toMatchObject({ kind: 'you', what: 'Review, rowan asked' });
  });
});

describe('whoseTurn: the kind of move', () => {
  const own = makePr({ author: me });
  const move = (turn: WhoseTurn) => (turn.kind === 'you' ? turn.move : null);

  it('calls every ask a reply, a team mention and one folded into a review included', () => {
    const others = makePr({ author: 'rowan' });
    expect(move(single(others, [makeEvent({ kind: 'question_to_user', ruleLoudness: 'loud', actor: 'lyra' })]))).toBe('reply');
    expect(move(single(others, [makeEvent({ kind: 'team_mention', ruleLoudness: 'loud', actor: 'lyra' })]))).toBe('reply');
    expect(move(single({ ...others, reviewerUsers: [me] }, [makeEvent({ kind: 'mention', ruleLoudness: 'loud', actor: 'lyra' })]))).toBe('reply');
  });

  it('calls a review request, personal or for the team, a review', () => {
    expect(move(single(makePr({ author: 'rowan', reviewerUsers: [me] })))).toBe('review');
    expect(move(single(makePr({ author: 'rowan', reviewerTeams: ['acme/team-platform'] })))).toBe('review');
  });

  it('calls an answered change request a re-review', () => {
    const changes = makeReview({ author: me, state: 'CHANGES_REQUESTED', submittedAt: at(20), commitOid: 'c0' });
    const pr = makePr({ author: 'rowan', headOid: 'c1', reviews: [changes], commits: [makeCommit({ oid: 'c1', author: 'rowan', committedAt: at(30) })] });
    expect(move(single(pr))).toBe('re_review');
  });

  it('calls threads and change requests on your own PR or draft addressing changes', () => {
    const threads = [makeThread('t1', [makeComment({ author: 'mira' })])];
    const changes = [makeReview({ author: 'ada', state: 'CHANGES_REQUESTED' })];
    expect(move(single({ ...own, threads }))).toBe('address_changes');
    expect(move(single({ ...own, reviews: changes }))).toBe('address_changes');
    expect(move(single({ ...own, isDraft: true, threads }))).toBe('address_changes');
    expect(move(single({ ...own, isDraft: true, reviews: changes }))).toBe('address_changes');
  });

  it('calls an approved PR merge, and has no CI move', () => {
    expect(move(single({ ...own, reviewDecision: 'APPROVED' }))).toBe('merge');
    expect(YOUR_MOVE_ORDER).toEqual(['reply', 're_review', 'review', 'address_changes', 'merge']);
  });

  it('calls a personal ask on a draft a reply', () => {
    const draft = makePr({ author: 'rowan', isDraft: true });
    expect(move(single(draft, [makeEvent({ kind: 'question_to_user', ruleLoudness: 'loud', actor: 'ada' })]))).toBe('reply');
  });
});
