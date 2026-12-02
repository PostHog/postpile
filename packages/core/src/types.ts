// Domain types shared by every package. No IO, no runtime code.
//
// Timestamps are ISO 8601 strings everywhere. They survive JSON (HTTP API,
// SQLite TEXT columns) without conversion and compare correctly as strings.

export type IsoTime = string;

// ---------------------------------------------------------------------------
// Pull requests
// ---------------------------------------------------------------------------

/** "owner/name#123". The one identifier used across store, API and UI. */
export type PrKey = string;

export interface PrRef {
  /** "owner/name" */
  repo: string;
  number: number;
}

export type PrState = 'OPEN' | 'MERGED' | 'CLOSED';

export type ReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';

export type ReviewDecision = 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | 'NONE';

export interface Review {
  id: string;
  author: string;
  state: ReviewState;
  /**
   * Null: left out of this read. A board read leaves out the body of a bot
   * review no board rule reads (`isBodyReadByRules`); `FullPr` has it.
   */
  body: string | null;
  submittedAt: IsoTime;
  /** Head commit the review was made against. Used for "new commits after approval". */
  commitOid: string | null;
  /** The viewer has a THUMBS_UP reaction on the review. Missing on older snapshots: read as false. */
  viewerReacted?: boolean;
  /**
   * The review's permalink on github.com. Missing on reviews stored before
   * 0.25.0: read as none (its event falls back to the body comment's link).
   */
  url?: string;
}

export interface Commit {
  oid: string;
  headline: string;
  author: string;
  /**
   * Who committed it (GitHub login, else the git name). Differs from the
   * author after someone else's cherry-pick or rebase, and is GitHub's
   * web-flow for commits made in the web UI. Absent in snapshots stored
   * before it was fetched.
   */
  committer?: string;
  committedAt: IsoTime;
}

export type CommentKind = 'comment' | 'review' | 'review_comment';

/** Any authored body on a PR: issue comment, review body, or inline review comment. */
export interface Comment {
  id: string;
  author: string;
  /**
   * Null: left out of this read. A board read loads only the bodies a
   * board rule reads (`isBodyReadByRules`: people's, merge queue bots',
   * ones a person edited last); `FullPr` has every stored body.
   */
  body: string | null;
  createdAt: IsoTime;
  kind: CommentKind;
  url: string;
  /** Only for review_comment. */
  path: string | null;
  /** Only for review_comment: the review thread it belongs to. */
  threadId: string | null;
  /**
   * Only for review_comment: the review it was submitted with (GitHub's
   * pullRequestReview). Missing when GitHub does not say, and on snapshots
   * stored before it was fetched (2026-10-06): never inferred from author or
   * time. Read by `carrier-reviews.ts` (the empty review GitHub makes for a
   * thread reply) and `bot-reviews.ts` (a bot's review folded with its
   * inline comments).
   */
  reviewId?: string;
  /**
   * When the body was last edited, null when never. Bots edit their sticky
   * comments (CI reports, review summaries) instead of posting new ones,
   * and GitHub keeps the thread unread for it (`comment_edited` events).
   * Missing on snapshots stored before it was fetched: read as never.
   */
  lastEditedAt?: IsoTime | null;
  /** Who made that edit (bots with the [bot] suffix); null when GitHub does not say. Missing on older snapshots. */
  editor?: string | null;
  /** GitHub's updatedAt of the comment. Stored for debugging, no rule reads it. Missing on older snapshots. */
  updatedAt?: IsoTime;
  /** The viewer has a THUMBS_UP reaction on it (the detail pane's thumbs up). Missing on older snapshots: read as false. */
  viewerReacted?: boolean;
}

export interface ReviewThread {
  id: string;
  path: string;
  isResolved: boolean;
  comments: Comment[];
}

export type TimelineItemKind =
  | 'review_requested'
  | 'review_request_removed'
  | 'merged'
  | 'closed'
  | 'reopened'
  | 'ready_for_review'
  | 'converted_to_draft'
  | 'head_ref_force_pushed'
  | 'added_to_merge_queue'
  | 'removed_from_merge_queue'
  | 'deployed';

/** Timeline entries that are not comments, reviews or commits. */
export interface TimelineItem {
  id: string;
  kind: TimelineItemKind;
  actor: string;
  at: IsoTime;
  /** review_requested / review_request_removed: login or "org/team-slug". */
  subject: string | null;
}

export interface PrFile {
  path: string;
  additions: number;
  deletions: number;
}

/** A normalized PR snapshot as fetched from GitHub. */
export interface Pr {
  key: PrKey;
  ref: PrRef;
  title: string;
  url: string;
  body: string;
  author: string;
  /**
   * Assigned users' logins. An agent PR a GitHub App opens for a person
   * names that person here; `prOwners` reads it. Missing on snapshots
   * stored before it was fetched: read as none.
   */
  assignees?: string[];
  state: PrState;
  isDraft: boolean;
  baseRef: string;
  headRef: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  files: PrFile[];
  labels: string[];
  reviewDecision: ReviewDecision;
  /** Still-pending review requests: user logins. */
  reviewerUsers: string[];
  /** Still-pending review requests: "org/team-slug". */
  reviewerTeams: string[];
  /**
   * The pending requests CODEOWNERS made (GitHub's `asCodeOwner`): logins
   * and "org/team-slug" from `reviewerUsers` and `reviewerTeams`. GitHub
   * only says so while a request is pending. Missing on PRs stored before
   * it was fetched: not known, which `reviewAsk` reads as routed.
   */
  codeOwnerReviewers?: string[];
  /**
   * The base branch requires a code owner's approval to merge (a ruleset's
   * pull_request rule with `require_code_owner_review`). Never stored with
   * the PR: the engine adds it from its per-branch cache when it loads the
   * board (`BranchRulesKeeper`). Missing: not known, which never counts as
   * required (`isHardCodeOwnerRequest`).
   */
  baseRequiresCodeOwnerReview?: boolean;
  reviews: Review[];
  commits: Commit[];
  /**
   * Every authored body: issue comments, non-empty review bodies and inline
   * review-thread comments, oldest first. Inline comments are also in
   * `threads`, grouped; read this list for "all comments".
   */
  comments: Comment[];
  threads: ReviewThread[];
  timeline: TimelineItem[];
  headOid: string;
  createdAt: IsoTime;
  updatedAt: IsoTime;
  mergedAt: IsoTime | null;
  mergedBy: string | null;
  /**
   * Base branches the PR had before, oldest first. GitHub moves a stacked PR
   * onto the next branch down when the layer below merges and its branch is
   * deleted; this is how the merged layer stays in the stack. Missing on
   * snapshots stored before it existed.
   */
  previousBaseRefs?: string[];
  /**
   * The head branch lives in a fork. Its branch name says nothing about
   * stacks in this repo (forks often use main or patch-1), so it never links
   * to a stack. Missing on snapshots stored before it existed: read as false.
   */
  isCrossRepository?: boolean;
  /**
   * The snapshot was cut off at the query's caps: more reviews, comments,
   * review threads, comments in one thread, commits or timeline items than
   * it asked for. An event past the caps may be missing, so the quiet reads
   * trust it only as far back as `capHits` reaches (`snapshotCoversSince`).
   * Missing on snapshots stored before it existed: read as false.
   */
  truncated?: boolean;
  /**
   * The capped lists that hit their cap, from the raw answer before any
   * node was dropped: the list, how many nodes came back, and the oldest
   * item among them (null where no time applies). Empty when no list hit
   * its cap (a snapshot can be `truncated` because GitHub counts items it
   * never returns). Paging in older items (packages/github `cap-fill.ts`)
   * moves a hit further back or marks it complete. Missing on snapshots
   * stored before it existed: then a truncated snapshot never vouches.
   */
  capHits?: CapHit[];
  /**
   * Every "org/slug" (lowercased) the PR body or a comment body mentions
   * (`prTeamMentions`, over the stored bodies). Set by every store read,
   * from the header column `mentioned_teams` once the discussion is read
   * from rows; `for-whom.ts` reads it. Missing on a PR built in memory
   * (a fetch, a test fixture): read the bodies then.
   */
  mentionedTeams?: string[];
}

/** A comment with its stored body: what a fetch builds and `PrRepo.getFull` reads. */
export type FullComment = Comment & { body: string };

/** A review with its stored body. */
export type FullReview = Review & { body: string };

export interface FullReviewThread extends ReviewThread {
  comments: FullComment[];
}

/**
 * A PR with every stored body: what a fetch builds and what event
 * derivation, the write actions, lessons and "Why?" excerpts read
 * (`PrRepo.getFull` / `getFullMany`). Assignable to `Pr`, the board shape,
 * whose bodies a read may leave out (DESIGN.md "The board diet").
 */
export interface FullPr extends Pr {
  comments: FullComment[];
  threads: FullReviewThread[];
  reviews: FullReview[];
}

/** The PR query's capped activity lists (packages/github `queries.ts`). */
export type CappedList = 'reviews' | 'comments' | 'review_threads' | 'thread_comments' | 'commits' | 'timeline';

/** One capped list that came back full with more on GitHub. */
export interface CapHit {
  list: CappedList;
  /** Nodes GitHub returned, before normalizing dropped any; older pages paged in add theirs. */
  nodes: number;
  /** The oldest of them; null for review threads and a thread's comments. */
  oldestAt: IsoTime | null;
  /**
   * GitHub's cursor for the next page to ask: the start of the oldest page
   * (`before:`), or for a thread's comments the end of the newest page
   * (`after:`). Missing on snapshots stored before it was asked for.
   */
  cursor?: string | null;
  /** thread_comments only: the review thread whose comments hit the cap. */
  threadId?: string;
  /** Paging reached the end of the list: GitHub had no more pages, so nothing of it is missing. */
  complete?: boolean;
}

// ---------------------------------------------------------------------------
// Notifications and the viewer
// ---------------------------------------------------------------------------

export type NotificationReason =
  | 'review_requested'
  | 'mention'
  | 'team_mention'
  | 'author'
  | 'assign'
  | 'comment'
  | 'subscribed'
  | 'manual'
  | 'state_change'
  | 'ci_activity'
  | 'approval_requested'
  | 'other';

/** A trimmed GitHub notification thread. GitHub keeps one thread per PR. */
export interface NotificationThread {
  id: string;
  reason: NotificationReason;
  unread: boolean;
  updatedAt: IsoTime;
  lastReadAt: IsoTime | null;
  /** PullRequest, Issue, Release, ... Only PullRequest threads become tiles for now. */
  subjectType: string;
  repo: string;
  /** Null for subjects without a number (releases, discussions). */
  number: number | null;
  title: string;
}

export interface Viewer {
  login: string;
  /**
   * "org/team-slug" for every team the viewer belongs to, home and routing
   * alike: review requests to any of them are found and shown.
   */
  teams: string[];
  /**
   * The home teams among `teams` (`team-roles.ts`, 2026-09-30): their
   * members are the viewer's teammates. The other teams only route review
   * requests and mentions. Empty is valid (no home team: no teammates).
   * Missing until the roles are first decided; every team then counts as
   * home, like before roles existed.
   */
  homeTeams?: string[];
  /**
   * Every other login on the home teams, fetched at most daily. Missing
   * until the first fetch (or in a viewer stored before it existed); rules
   * then fall back to treating any other reviewer as a teammate.
   */
  teamMembers?: string[];
  /**
   * GitHub's numeric user id, the input to the telemetry identity hash.
   * Never shown in the UI. Missing on a viewer stored before it existed;
   * the next sync backfills it.
   */
  databaseId?: number;
}

// ---------------------------------------------------------------------------
// Events and loudness
// ---------------------------------------------------------------------------

export type EventKind =
  | 'mention'
  | 'team_mention'
  | 'review_requested'
  | 'review_request_removed'
  | 'reply_to_user'
  | 'question_to_user'
  | 'comment'
  | 'review_approved'
  | 'review_changes_requested'
  | 'review_commented'
  | 'commits_pushed'
  | 'commits_after_approval'
  | 'force_pushed'
  | 'merged'
  | 'merged_without_review'
  | 'closed'
  | 'reopened'
  | 'ready_for_review'
  | 'converted_to_draft'
  | 'deploy'
  | 'merge_queue'
  | 'bot_comment'
  /** Someone edited an existing comment, review body or review-thread comment: one event per comment, at its latest edit. */
  | 'comment_edited'
  /** App-made, not from GitHub: the glance said Look closer on a review routed to the viewer's team (see glance-pings.ts). */
  | 'look_closer';

/**
 * How much an event should grab attention.
 * - loud: makes the tile unread
 * - quiet: shown with a dot, no state change
 * - muted: the agent decided it is noise; one click to unmute
 *
 * "seen" is not a classification but a user state (seenAt set). Use
 * EventDisplayState for what the UI renders.
 */
export type Loudness = 'loud' | 'quiet' | 'muted';

export type EventDisplayState = Loudness | 'seen';

export interface LoudnessOverride {
  loudness: Loudness;
  reason: string;
  by: 'agent' | 'user';
}

/** One activity line on a PR. Derived from the PR snapshot, never typed in by hand. */
export interface PrEvent {
  /** Stable across syncs: "<prKey>:<kind>:<sourceId>"; a comment_edited event adds "@<edit time>", so a later edit is a new event. */
  id: string;
  prKey: PrKey;
  kind: EventKind;
  actor: string;
  isBot: boolean;
  at: IsoTime;
  /** One line for the UI, e.g. "alice asked: can you check the migration?" */
  summary: string;
  url: string | null;
  /** Id of the comment, review, commit or timeline item this came from. */
  sourceId: string;
  ruleLoudness: Loudness;
  ruleReason: string;
  /**
   * A person's bot talk (`isBotTalk`: a reply in a bot-only thread, a bot
   * command) that asks the viewer nothing, an edit of it, or the empty
   * review GitHub made to carry thread replies (`isCarrierReview`). No
   * agent reads or judges it: it never starts a dossier update and never
   * goes to the events agent (DESIGN.md "Bot talk leaves agent work").
   */
  chatter: boolean;
  override: LoudnessOverride | null;
  seenAt: IsoTime | null;
}

// ---------------------------------------------------------------------------
// Provenance
// ---------------------------------------------------------------------------

export type PingReason = NotificationReason;

/**
 * How the full sync found a PR that is not in the inbox:
 * own_open: the viewer's own open PR; assigned: an open PR assigned to the
 * viewer, whoever opened it (a bot's is theirs, see `prOwners`);
 * review_requested: a review is asked of the viewer; team_review_requested:
 * of one of their teams; involved_merged: involves the viewer and merged in
 * the last days; scouted: a scout pulled it in from outside the inbox
 * (DESIGN.md "Scouts"), never stored in pr_found: only the scout's glance
 * and its tile carry it, so it never makes a PR tracked; followed: a
 * scouted PR the user followed, stored in pr_found every sync, so it is
 * tracked like any found PR from then on.
 */
export type FoundVia = 'own_open' | 'assigned' | 'review_requested' | 'team_review_requested' | 'involved_merged' | 'scouted' | 'followed';

/**
 * Why a PR is inside a tile.
 * pinged: GitHub notified the user about it.
 * found: not in the inbox; the full sync found it through GitHub search
 *   (own open PRs, review requests, recently merged ones involving the
 *   user). Works like pinged for tiles, topics and queues, but never makes
 *   a tile unread on its own.
 * pulled_in: fetched only to complete a stack of a pinged PR ("stack layer below #N").
 */
export type Provenance =
  | { kind: 'pinged'; reason: PingReason }
  | { kind: 'found'; via: FoundVia; reason: string }
  | { kind: 'pulled_in'; reason: string };

/** A PR the full sync found, stored until the next sync finds a new list. */
export interface FoundPr {
  prKey: PrKey;
  via: FoundVia;
  /** "your open PR", "review requested from you", "review requested from acme/team-platform", "involves you, merged 2026-09-24". */
  reason: string;
  foundAt: IsoTime;
}

/**
 * A PR the sync fetched only to complete a stack, found by branch without
 * the agent. Provenance stays derived: once it gets its own notification it
 * counts as pinged. Until then it gets no glance, no topic assignment and no
 * dossier work; it shows in the topic of its anchor.
 */
export interface PullIn {
  prKey: PrKey;
  /** The pinged PR whose stack it completes. */
  anchorPrKey: PrKey;
  /** "stack layer below #1902" / "stack layer above #1902". */
  reason: string;
  pulledAt: IsoTime;
}

// ---------------------------------------------------------------------------
// Topics, sets, stacks, tiles
// ---------------------------------------------------------------------------

export type UserRole = 'driver' | 'reviewer' | 'stakeholder' | 'watcher';

/**
 * archived: merged away, never comes back. retired: nothing left to do, so
 * it left the sidebar for the Archive drawer; comes back when a new PR joins
 * or a thread turns unread. The app says "Archive" for retired topics; code
 * keeps "retired" because "archived" already means merged away.
 */
export type TopicStatus = 'active' | 'archived' | 'retired';

/**
 * project: one goal with a finish line ("Move CI to a new provider").
 * standing: a standard kept up for months with no finish line ("Migration
 * safety"); PRs arrive in waves. The kind decides how long a retired topic
 * still takes new PRs (`takesNewPrs`).
 */
export type TopicKind = 'project' | 'standing';

export interface Topic {
  /** Stable id, never reused. Renames keep the id. */
  id: string;
  name: string;
  /** Agent-written. */
  summary: string;
  summaryInputHash: string | null;
  /** User-confirmed per-topic instructions. Empty string when none. */
  tailoring: string;
  /** Login of whoever drives the topic, if known. */
  driver: string | null;
  userRole: UserRole;
  status: TopicStatus;
  /** Agent-set when the topic is made or tidied; the user can change it. */
  kind: TopicKind;
  /** When it retired; null unless retired. Only `nextTopicStatus` sets it. */
  retiredAt: IsoTime | null;
  /** Broad area the topic sits in ("CI", "Dev env"), agent-assigned. Null until the first dossier update. */
  area: string | null;
  createdAt: IsoTime;
  updatedAt: IsoTime;
}

export type AssignedBy = 'agent' | 'user';

export interface TopicMembership {
  prKey: PrKey;
  topicId: string;
  assignedBy: AssignedBy;
  reason: string;
  createdAt: IsoTime;
}

/** split: move prKeys out of topicId into a new topic called name. One proposal per new part. */
export type TopicProposalKind = 'new_topic' | 'rename' | 'merge' | 'split' | 'move' | 'area_merge';
/**
 * withdrawn: the app took it back because a topic it names is no longer
 * active. Not the user's decision, so it never reads as a rejection.
 */
export type ProposalStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';
/**
 * Who filed a topic proposal: the consolidation job, an outside agent through
 * the MCP server (propose_topic_change), or the one-time topic tidy after an
 * upgrade, which applies its changes itself and records them as accepted.
 */
export type ProposalSource = 'consolidation' | 'agent' | 'upgrade';

/** Topic changes are never applied silently. The agent proposes, the user decides. */
export interface TopicProposal {
  id: string;
  kind: TopicProposalKind;
  /** new_topic: null. rename/merge/split/move: the topic being changed. */
  topicId: string | null;
  /** new_topic/rename/split: the proposed name. */
  name: string | null;
  /** merge: the topic to merge into. move: the existing topic the PRs go to. */
  intoTopicId: string | null;
  /** area_merge: the area folded into `name`. topicId is null. */
  fromArea: string | null;
  /** new_topic: the PRs that triggered it. split/move: the PRs to move. */
  prKeys: PrKey[];
  reason: string;
  status: ProposalStatus;
  createdAt: IsoTime;
  decidedAt: IsoTime | null;
  source: ProposalSource;
  /** agent: the MCP client's name from its initialize handshake ("claude-code"); null for consolidation. */
  client: string | null;
  /** agent: the session name it passed ("ph3 session"), self-reported; absent or null when it gave none, and for the app's own. */
  by?: string | null;
}

export type PrSetStatus = 'active' | 'dissolved';

export interface PrSetMember {
  prKey: PrKey;
  /** Why the agent thinks this PR belongs to the set. Doubles as the pull-in reason. */
  reason: string;
}

/** Agent-grouped related PRs inside a topic that are not stacked in git. */
export interface PrSet {
  id: string;
  topicId: string;
  title: string;
  /** The agent's combined take on the set. */
  take: string;
  members: PrSetMember[];
  /**
   * PRs the user said are "not related" to this set. Kept so a regroup never
   * puts them back together with the remaining members.
   */
  removedKeys: PrKey[];
  status: PrSetStatus;
  /**
   * When the set closed (`setCloseReason`): every member merged or closed
   * a while ago. A closed set still shows as its tile with the same id and
   * members; it only takes no joins, merges or new members, and a regroup
   * no longer sees it. Written only by the sets repo's `close`, never by
   * `save`. Missing or null: still open to changes.
   */
  closedAt?: IsoTime | null;
  inputHash: string;
  createdAt: IsoTime;
  updatedAt: IsoTime;
}

/**
 * What happened to a set: created, a PR joined or left, merged into another
 * set, title or take rewritten, ended (fewer than two PRs left), closed
 * (finished a while ago, takes nothing new).
 */
export type PrSetChangeKind = 'created' | 'joined' | 'left' | 'merged' | 'updated' | 'ended' | 'closed';

/** agent: a regroup. user: "not related". rules: the PR moved to another topic, or the set finished and closed. */
export type PrSetChangeBy = 'agent' | 'user' | 'rules';

/**
 * One line of a set's history (DESIGN.md "Tiles hold still"). Every change
 * to a set's members is recorded with its reason, so a tile never changes
 * without the user being able to see why. Kept after the set ends.
 */
export interface PrSetChange {
  setId: string;
  topicId: string;
  /** The PR that joined or left; null for a change to the whole set. */
  prKey: PrKey | null;
  kind: PrSetChangeKind;
  reason: string;
  by: PrSetChangeBy;
  at: IsoTime;
}

/** A real stack, derived from base/head refs. Never stored, always recomputed. */
export interface Stack {
  /** "stack:<bottom prKey>" */
  id: string;
  repo: string;
  /** Bottom (closest to the default branch) first. */
  prKeys: PrKey[];
  /**
   * Layers linked to the one below by their body ("Stacked on #12"), not by
   * branches (DESIGN.md "Stacks declared in the body"). Missing when every
   * link is a branch link.
   */
  declaredLinks?: PrKey[];
}

export type TileKind = 'single' | 'stack' | 'set';

export interface TileMember {
  prKey: PrKey;
  provenance: Provenance;
}

/**
 * A stack inside a tile, so the UI can draw it as one: which members form
 * it and in which order. Every key is also in the tile's members.
 */
export interface TileStack {
  /** The Stack id: "stack:<bottom prKey>". */
  id: string;
  /** Bottom (closest to the default branch) first; layer n is prKeys[n]. */
  prKeys: PrKey[];
  /** `Stack.declaredLinks`: layers linked to the one below by their body. Missing when none. */
  declaredLinks?: PrKey[];
}

/**
 * The unit of attention inside a topic. Composition is derived on every read:
 * single = "pr:<prKey>", stack = Stack.id, set = "set:<PrSet.id>".
 * A tile only exists if at least one member is pinged.
 */
export interface Tile {
  id: string;
  topicId: string;
  kind: TileKind;
  title: string;
  /** Stack order for stacks, set order for sets, one entry for singles. */
  members: TileMember[];
  /**
   * The stacks among the members: one for a stack tile, one per stack a set
   * holds (in the order they appear), none for a single.
   */
  stacks: TileStack[];
}

export type TileStateKind = 'unread' | 'open' | 'done' | 'snoozed';

/**
 * Why a tile is unread: one of its PRs' threads is unread on GitHub
 * (DESIGN.md "GitHub unread is PostPile unread"). Each unseen loud event of
 * that PR is a reason; with none, its newest unseen quiet event is; with
 * none either, the thread itself ("new activity on GitHub", `eventId`
 * `thread:<thread id>`, the newest event's kind and actor). A pulled-in
 * layer's loud news and an unseen Look closer event are reasons too.
 */
export interface UnreadReason {
  prKey: PrKey;
  eventId: string;
  kind: EventKind;
  /** Who did it, so the UI can show their avatar. */
  actor: string;
  summary: string;
  /** When the event happened, so the UI can say how long it has waited. */
  at: IsoTime;
  /** Made by automation (core `isAutomation`): the strip never shows NEW on it unless it is loud. */
  automation: boolean;
  loud: boolean;
  /** Headline class, 0 (an ask of you) to 5 (automation): see `headline.ts`. */
  importance: number;
}

/** Derived, never stored. */
export interface TileState {
  kind: TileStateKind;
  /** Non-empty only when kind is unread: which PR and which event, least important first, newest last within a class: the last one is the tile's headline. */
  unreadBecause: UnreadReason[];
  /**
   * Only when kind is open: merges without the user's review they have not
   * seen, oldest first, for the tile's quiet grey strip. Absent means none.
   */
  unseenMerges?: UnreadReason[];
  /**
   * A tracked thread of the tile is unread on GitHub. True on every unread
   * tile, and on a snoozed tile whose thread is unread: it keeps its snooze
   * but sits in the Unread group and counts in the unread counts. A thread
   * the engine holds as read while it checks it does not count (DESIGN.md
   * "Hold until checked").
   */
  unreadOnGitHub: boolean;
  /**
   * Only on a snoozed tile, and only true: every tracked PR is put away by a
   * mute (`muted` snooze). The tile says Muted and offers Unmute.
   */
  muted?: boolean;
  /**
   * Only true, never with `muted`: a tracked PR's mute still holds but not
   * every tracked PR is muted. Shown: a muted stack or set came back through
   * a personal ask on another of its PRs, and the tile offers Unmute for the
   * rest. Snoozed: a mute mixed with ordinary snoozes, so Unsnooze also
   * subscribes again on GitHub and is guarded like Unmute.
   */
  partlyMuted?: boolean;
  /**
   * A member (not a found PR) has an unseen loud event. Pings, the coral
   * "new since you looked", urgency and sections follow loud news, not
   * unread: a tile unread with only quiet news pings nothing.
   */
  loud: boolean;
}

// ---------------------------------------------------------------------------
// Glance
// ---------------------------------------------------------------------------

export type Verdict = 'LOOKS_SAFE' | 'LOOK_CLOSER' | 'NOT_YOURS';

/** A file the agent says a reviewer should open first, with why in a few words. */
export interface KeyFile {
  /** One of the PR's changed files, exactly as GitHub lists it. */
  path: string;
  why: string;
}

/**
 * How the agent says it established one glance claim (2026-10-08).
 * checked: the claim follows from what the prompt gave it (the changed
 * files list, description, reviews, comments), never from reading the code.
 * note: what it was checked against, or why it was not, in a few words.
 */
export interface ClaimBasis {
  checked: boolean;
  note: string;
}

/** The basis of the claims a reader acts on; either side null when the answer left it out. */
export interface GlanceBasis {
  /** The risk line. */
  risk: ClaimBasis | null;
  /** The reason behind the verdict (what forYou and risk give as the reason). */
  verdict: ClaimBasis | null;
}

/** The agent's per-PR "approve at a glance" summary. */
export interface Glance {
  prKey: PrKey;
  verdict: Verdict;
  /** One or two sentences written against the user's own instructions. */
  forYou: string;
  does: string;
  risk: string;
  othersSaid: string;
  /** Up to 3 changed files to open first; empty for trivial PRs and older glances. */
  keyFiles: KeyFile[];
  /** Only for pulled-in PRs. */
  pullInReason: string | null;
  /** Dossier version the glance was read against. Null for v1 glances and Unsorted. */
  dossierVersion: number | null;
  inputHash: string;
  model: string;
  createdAt: IsoTime;
  /**
   * The head commit the glance read. A later review on another commit
   * judged code the glance never saw (lessons.ts). Missing or null on
   * glances stored before it was recorded.
   */
  headOid?: string | null;
  /** Which claims the agent checked. Missing or null on glances written before g3. */
  basis?: GlanceBasis | null;
  /**
   * The PR state the glance judged, from the snapshot in its prompt
   * (2026-12-02). A run that started on the open PR can be stored after the
   * merge, so `createdAt` alone cannot say whether it judged the merged PR.
   * Missing or null on glances stored before it was recorded.
   */
  judgedState?: PrState | null;
}

// ---------------------------------------------------------------------------
// User state, snooze, feedback, chat
// ---------------------------------------------------------------------------

/** What the user did with a PR in this app. Separate from GitHub's read state. */
export interface UserPrState {
  prKey: PrKey;
  approvedAt: IsoTime | null;
  /** Head commit at approval time, so later pushes can be detected. */
  approvedCommitOid: string | null;
  /** Marked read / handled in the app. */
  handledAt: IsoTime | null;
}

/**
 * muted: "Mute until I'm mentioned" (2026-10-05). Only something aimed at the
 * viewer in person ends it (`isPersonalAsk`); other people's and bots' news
 * never does. Muting also unsubscribes the viewer from the GitHub thread.
 * Not the same as an event's `muted` loudness, which is a rule about one
 * event kind.
 */
export type SnoozeCondition =
  | { kind: 'someone_replies' }
  | { kind: 'new_push' }
  | { kind: 'until_time'; until: IsoTime }
  | { kind: 'muted' };

/**
 * One PR put away for later. A tile's snooze is one of these per tracked PR,
 * all with the same condition, so it survives the PR joining a stack or set.
 */
export interface Snooze {
  prKey: PrKey;
  condition: SnoozeCondition;
  /** Events and pushes are compared against this. */
  since: IsoTime;
}

export type FeedbackKind =
  | 'not_mine'
  | 'not_related'
  | 'wrong_topic'
  | 'unmute'
  | 'tailoring_kept'
  | 'tailoring_once'
  /** The user removed a line from the topic's tailoring. The note holds the line. */
  | 'tailoring_removed'
  /** The user removed an accepted standing rule. The note holds the rule. */
  | 'rule_removed'
  /** A fact or dossier line the user marked wrong. The note holds the line. */
  | 'memory_wrong'
  /** A "what you care about" line the user asked to forget. The note holds the line. */
  | 'memory_forget'
  /** The user accepted a recheck that found the line still right: keep it. The note holds the line. */
  | 'memory_confirmed'
  /** The user accepted a recheck's corrected line. The note is fixedClaimNote(). */
  | 'memory_fixed'
  /** A thread of the "what you're working on" digest the user asked to forget. The note holds its title, then its detail. */
  | 'work_context_forget'
  /** A recheck found the PR's glance no longer holds and the user marked it out of date. The note holds the recheck's reason. */
  | 'glance_outdated';

/** A user correction. The newest few per topic go back into prompts. */
export interface Feedback {
  id: number;
  kind: FeedbackKind;
  topicId: string | null;
  tileId: string | null;
  prKey: PrKey | null;
  setId: string | null;
  eventId: string | null;
  note: string;
  createdAt: IsoTime;
}

export type ChatRole = 'user' | 'agent';

export interface ChatMessage {
  id: number;
  tileId: string;
  topicId: string;
  role: ChatRole;
  text: string;
  createdAt: IsoTime;
}

/**
 * A lasting point the agent spotted in the user's chat message. The user
 * picks where it goes: "Keep for this topic" (tailoring), "Keep for all
 * topics" (an instructions proposal from the same message) or "Just this once".
 */
export interface LastingPointProposal {
  /** The tile's topic. Null on Unsorted, which has no tailoring to keep it in. */
  topicId: string | null;
  text: string;
  /** The user's own chat message it came from. Instructions proposals only ever start from one. */
  sourceChatMessageId: number;
}
