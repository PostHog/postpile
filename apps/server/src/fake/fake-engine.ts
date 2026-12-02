import type {
  ReadCause,
  ReadScope,
  ActionLogEntry,
  ActionResult,
  AgentRefreshOptions,
  AgentRefreshResult,
  AgentRefreshTarget,
  TopicChangeRequest,
  TopicChangeResult,
  ChatMessage,
  ChatReply,
  ConsolidationReport,
  EventView,
  FactQuery,
  FactView,
  Feedback,
  FeedbackInput,
  FeedbackKind,
  FinishedTopic,
  GitHubWritesChange,
  CleanupRequest,
  SafeCleanupRequest,
  CleanupGlance,
  CleanupThread,
  InboxCleanupView,
  PendingWritesResult,
  GitHubWritesStatus,
  GlanceGap,
  InstructionsChatReply,
  InstructionsDecision,
  InstructionsProposalReply,
  InstructionsSaveResult,
  InstructionsView,
  LessonView,
  TeachLessonResult,
  WorkContextSweepResult,
  WorkContextView,
  WorkThreadForget,
  LivePollStatus,
  McpConnectionView,
  SyncPhase,
  ScoutListItem,
  ScoutIntroState,
  ScoutDraftResult,
  ScoutCheckResult,
  ScoutCheckRequest,
  ScoutRefineRequest,
  ScoutRefineResult,
  ScoutTurnOnRequest,
  SyncPhaseTimings,
  SyncProgress,
  RecordedSyncProgress,
  MemoryCorrection,
  MemoryCorrectionKind,
  MemoryRecheckRequest,
  MemoryRestore,
  Glance,
  MemoryRecheckResult,
  MemorySources,
  MemoryTarget,
  NotificationDebugRow,
  NotificationThread,
  NotificationLanding,
  PendingProposals,
  PrDetail,
  PrNoteRequest,
  AgentMarkReadPr,
  AgentMarkReadRequest,
  AgentMarkReadResult,
  PrNoteResult,
  PrNotesView,
  PrEvent,
  PrKey,
  RepoOverview,
  RepoSettings,
  Snooze,
  SnoozeCondition,
  SnoozeWrites,
  SyncReport,
  SetupAcceptRequest,
  SetupAcceptResult,
  SetupChecksView,
  SetupFitRequest,
  SetupFitResult,
  SetupRefineRequest,
  SetupRefineResult,
  SetupStatus,
  SetupSweepView,
  Tile,
  TileRepoLabels,
  TileState,
  TileView,
  PrSummaryInput,
  AgentActionFrom,
  ApprovePrRequest,
  BatchApproveResult,
  PrApproveResult,
  FullComment,
  ReviewNoteKind,
  ToolsView,
  ClaudeAccountsView,
  Topic,
  TopicArchiveBox,
  TopicDetail,
  TopicListItem,
  TopicQueues,
  UserPrState,
  TeamRole,
  PrOverlapsView,
  TeamMembersView,
  TeamRolesView,
  ViewerView,
  BoardShapeEvent,
  BusyInboxView,
} from '@postpile/core';
import {
  scoutIdOfTopic,
  agentMarkReadCheck,
  unreadSinceLooked,
  parseSeenThrough,
  seenThroughToken,
  unreadIdsHash,
  agentMarkReadLogDetail,
  AgentReadNotices,
  appendTailoring,
  CLEARED_BY_USER,
  busyInboxView,
  lessonTailoringLine,
  removeTailoringLine,
  hotFactsOf,
  hotTier,
  findComment,
  findReactable,
  quotedReplyBody,
  replyTarget,
  activityList,
  whatsNew,
  agentDeclineView,
  agentVerdictView,
  agentOnlyApprovers,
  botFindings,
  standingApprovals,
  UNDO_WINDOW_MS,
  viewerApproval,
  viewerReviewStand,
  waitingThreads,
  parseCodeowners,
  reviewOwnership,
  viewerOpenThreads,
  type ReviewOwnership,
  agentPrFacts,
  askAfterMerge,
  agentApproveRefusal,
  agentApproveSkip,
  agentMarkReadRefusal,
  approvalsSummary,
  tileReadScope,
  tilesReadScope,
  buildPrSummary,
  buildTileView,
  topicAgentOffers,
  planRead,
  prReadScope,
  deriveTileState,
  takesNewPrs,
  archiveEndsAt,
  snoozeWrites,
  eventView,
  compareTileViews,
  compareTopics,
  actionTrail,
  isUnseenMergeWithoutReview,
  prWantsGlance,
  shownGlance,
  DEFAULT_REPO_SETTINGS,
  isPrInQuietRepo,
  isQuietTile,
  isTopicInScope,
  scopedSettings,
  type ListScope,
  isTracked,
  glanceRefreshBlockOf,
  glanceStateOf,
  type GlanceLookResult,
  type GlanceRefreshBlock,
  type GlanceState,
  labelBaseRepo,
  tileRepoLabels,
  topicRepoLine,
  viewerOrgs,
  normalizeRepoScope,
  repoOverview,
  withQuietRepo,
  debugEventLines,
  emptyAgentCallStats,
  fixedClaimNote,
  urgencyTileOf,
  OFF_POLL_STATUS,
  systemTimers,
  ownerRelation,
  pingedPrKeys,
  prTier,
  prPaneView,
  prStatus,
  prWhoseTurn,
  stackLayersAround,
  findOverlaps,
  isReReviewMove,
  driverPickRefusal,
  searchTopics,
  setIdFromTileId,
  threadPrKey,
  topicFaces,
  topicPeople,
  openInDealtWith,
  topicPrRollup,
  topicDriverView,
  topicQuiet,
  topicSectionOf,
  topicQueues,
  topicUrgency,
  topicYourMoves,
  yourMovesByGroup,
  type AgentCallStats,
  type FullPr,
  type PrTier,
  type TileMember,
  type SearchableTopic,
  type SearchResult,
  type Viewer,
  type OpenedReadInput,
  actorsFromQuietDetail,
  openedReadCheck,
  prAfterMarkRead,
  ownTeamRequests,
  teamSlug,
  quietReasonFromDetail,
  HANDLED_QUIETLY_DAYS,
  parsePrKey,
  pingDecisionsByThread,
  pingClickTarget,
  interruptionsView,
  DEFAULT_INTERRUPTIONS,
  type InterruptionsMode,
  type InterruptionsView,
  type MacNotification,
  type PingDecision,
  type PingTarget,
  type OpenedReadResult,
  type QuietReadView,
  withViewerReaction,
} from '@postpile/core';
import { AgentRefresher, approveNoteBody, AutoSyncSchedule, LivePoller, MemoryPingHold, muteMessage, NEW_COMMITS_SINCE_LOOKED, nextApproveOpener, NoteCoverReader, PingDelivery, readMessage, topicChatId, unmuteMessage, UNSORTED_TOPIC_ID, type AutoSyncOptions, type EngineService, type GitHubQuota, type LivePollOptions, type PollCycle } from '@postpile/engine';
import { FakeCatchUp } from './fake-catch-up.ts';
import { FakeInstructions } from './fake-instructions.ts';
import { FakeLessons } from './fake-lessons.ts';
import { FakeSetup } from './fake-setup.ts';
import { FakeTeamRoles } from './fake-team-roles.ts';
import { FakeMcp } from './fake-mcp.ts';
import { FakeTopicChanges } from './fake-topic-changes.ts';
import { FakeNoteCover, FAKE_COVER_WAIT_MS } from './fake-note-cover.ts';
import { FakePrNotes } from './fake-pr-notes.ts';
import type { FakeExtra } from './fake-extras.ts';
import { fakeQuota, type FakeQuotaLevel } from './fake-quota.ts';
import { FakeTools, type FakeToolProblem } from './fake-tools.ts';
import { FakeClaudeAccounts } from './fake-claude-accounts.ts';
import { FakeWorkContext } from './fake-work-context.ts';
import { FakeTileFeedback } from './fake-tile-feedback.ts';
import { FakeScouts, sampleScouts } from './fake-scouts.ts';
import { FakeScoutIntro } from './fake-scout-intro.ts';
import { FakeLivePoll } from './fake-live.ts';
import { FakeMemory } from './fake-memory.ts';
import { sampleRecheckAnswer } from './fake-recheck.ts';
import { FakeCleanup } from './fake-cleanup.ts';
import { isSampleMergedThread, sampleMergedVerdict, sampleThreads } from './fake-notifications.ts';
import { samplePingDecisions, sampleQuietReads } from './fake-quiet.ts';
import { derivedEvent, withComment, withReview } from './fake-pr-changes.ts';
import type { FakeFaults } from './fake-faults.ts';
import { FakeScript, type FakeStepName } from './fake-script.ts';
import { FakeWrites, type FakeLocalChange, type FakeSubscription } from './fake-writes.ts';
import { buildSampleData, type SampleData } from './sample-data.ts';

interface MarkReadBatch {
  token: string;
  batchId: string;
  eventIds: string[];
  handledPrKeys: PrKey[];
  queuedAt: number;
}

/** What a fake mark-read queued: enough for the engine's toast helpers (readMessage, muteMessage, unmuteMessage). */
interface FakeReadBatch {
  token: string;
  writesOn: boolean;
  threadIds: string[];
  subscription: FakeSubscription | null;
}

export interface FakeEngineOptions {
  now?: () => Date;
  /** How long a canned recheck "thinks". Tests pass 0. */
  recheckDelayMs?: number;
  /** How long each step of a fake sync takes, so the title bar progress moves. Tests pass 0. */
  syncStepMs?: number;
  /** How long a work context Refresh "thinks". Tests pass 0. */
  sweepDelayMs?: number;
  /** POSTPILE_FAKE_SETUP=1: no instructions yet, the setup flow shows until accepted or skipped, and nothing is synced until the first sync. */
  forceSetup?: boolean;
  /** Base delay of the canned setup checks, sweep lines and refine. Tests pass 0. */
  setupStepMs?: number;
  /** POSTPILE_FAKE_MISSING: gh or claude problems to simulate (see FakeTools). */
  missingTools?: FakeToolProblem[];
  /** How long each step of the sample glance catch-up (queued, then writing) takes. Tests pass 0. */
  catchUpStepMs?: number;
  /** How long each call of a sample inbox cleanup takes, so its progress can be watched. Tests pass 0. */
  cleanupStepMs?: number;
  /** Hold the fake sync for the inbox catch-up dialog, as the app does (engineFromEnv). Off by default, like the engine. */
  catchUpGate?: boolean;
  /** POSTPILE_FAKE_QUOTA: a GitHub quota that is low or nearly used (see fake-quota.ts). */
  quota?: FakeQuotaLevel | null;
  /** POSTPILE_FAKE_TIDY=1: the first sync runs the one-time topic tidy, so the overlay shows. */
  tidyOnFirstSync?: boolean;
  /** POSTPILE_FAKE_BUSY=1: the busy inbox card shows, with invented numbers (see `busyInbox`). */
  busy?: boolean;
  /** POSTPILE_FAKE_LOCKED=1: GitHub writes start locked. Off by default: the sample starts with writes on, like the packaged app. */
  writesLocked?: boolean;
  /** POSTPILE_FAKE_EXTRA: opt-in sample packs on top of the default sample (see fake-extras.ts). */
  extras?: Set<FakeExtra>;
  /** POSTPILE_FAKE_FAIL_WRITES, POSTPILE_FAKE_FAIL_SEND and POSTPILE_FAKE_DELAY_MS (see fake-faults.ts). None by default. */
  faults?: FakeFaults;
  /** POSTPILE_FAKE_DELIVER: scripted steps, one per sync (see fake-script.ts). None by default: a sync brings nothing. */
  deliver?: FakeStepName[];
  /** The renderer's start sync takes no step (POSTPILE_SYNC_ON_START is not 0), so the first "Sync now" brings the first one. */
  skipFirstSyncDelivery?: boolean;
  /**
   * POSTPILE_FAKE_INTERRUPTIONS=unchosen: start like an older install that
   * never picked a mode, so the interruptions prompt shows. Off by default:
   * the sample starts like an install that finished setup (the pick made).
   * POSTPILE_FAKE_SETUP=1 also starts unchosen; its Accept sends the pick.
   */
  interruptionsUnchosen?: boolean;
}

/** The invented busy inbox of POSTPILE_FAKE_BUSY=1: a heavy install over the cap. */
const FAKE_BUSY_INBOX = { busy: true, inboxPrs: 6140, keptByTier: { you: 940, team: 560, others: 0 } };
const FAKE_BUSY_UPDATES_LAST_HOUR = 300;

/** One step of the fake sync: what runs, calls it plans, calls that come back by its end. */
interface FakeSyncStep {
  running: SyncPhase[];
  plan: number;
  done: number;
}

/**
 * Walks like a real sync (DESIGN.md › Sync flow › Scheduling): the glance is
 * planned only once a dossier landed, so the total grows mid-run. Adds up to
 * the 4 calls in sampleSyncStats.
 */
const FAKE_SYNC_STEPS: FakeSyncStep[] = [
  { running: ['fetch'], plan: 0, done: 0 },
  { running: ['dossiers', 'events'], plan: 3, done: 1 },
  { running: ['dossiers', 'events'], plan: 0, done: 1 },
  { running: ['dossiers', 'glances'], plan: 1, done: 1 },
  { running: ['glances'], plan: 0, done: 1 },
];

const FAKE_FEEDBACK_KINDS: Record<MemoryCorrectionKind, FeedbackKind> = {
  wrong: 'memory_wrong',
  forget: 'memory_forget',
  confirm: 'memory_confirmed',
  fix: 'memory_fixed',
};

const FAKE_LINE_MESSAGES: Record<MemoryCorrectionKind, string> = {
  wrong: 'Noted. The next sync rewrites the topic memory without it.',
  forget: 'Noted. The next sync rewrites the topic memory without it.',
  confirm: 'Kept. The next sync keeps that line.',
  fix: 'Fixed. The next sync writes the corrected line into the topic memory.',
};

/** Sample glances that read as older than the PR (its last push came after), for the stale verdict box. */
const STALE_SAMPLE_GLANCES = new Set<PrKey>(['acme/app#1904']);

/** What a GitHub request fails with under POSTPILE_FAKE_MISSING=gh-offline, like fetch without a network. */
const FAKE_OFFLINE_ERROR = 'fetch failed (sample data: GitHub cannot be reached)';

/** How long before start the sample PRs count as fetched. */
const SAMPLE_FETCH_AGE_MS = 4 * 60_000;

const NOT_OPENED: OpenedReadResult = { marked: false, undoToken: null, undoUntil: null };

function ok(message: string, undoToken: string | null = null): ActionResult {
  return { ok: true, message, undoToken };
}

function fail(message: string): ActionResult {
  return { ok: false, message, undoToken: null };
}

/** Stand-in for a draft written from the user's gist: their words, capitalised and finished. */
function fromGist(gist: string): string {
  const text = gist.trim();
  const sentence = `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

/** Stand-in for the agent spotting a lasting point in chat. Where it applies is the user's pick. */
const LASTING = /\b(always|never|from now on|in general|every topic|all topics)\b/i;

/**
 * The interruptions pick in memory. Like an install that finished setup, the
 * sample starts with the default mode chosen, so the prompt for older installs
 * stays away; `unchosen` starts without a pick, like a new or older install.
 */
function fakePingHold(unchosen: boolean): MemoryPingHold {
  const hold = new MemoryPingHold();
  if (!unchosen) {
    hold.setMode(DEFAULT_INTERRUPTIONS);
  }
  return hold;
}

/** Canned numbers so the footer has something to show; the fake never calls the agent. */
function sampleSyncStats(): AgentCallStats {
  const stats = emptyAgentCallStats();
  const count = (calls: number, durationMs: number, costUsd: number) => ({
    calls, failed: 0, retries: 0, skippedUnchanged: 0, skippedByBudget: 0, durationMs, costUsd,
  });
  stats.byKind.dossier_update = count(2, 38000, 0.12);
  stats.byKind.glance_batch = count(1, 9000, 0.01);
  stats.byKind.event_classification = count(1, 6000, 0.01);
  stats.total = 4;
  return stats;
}

/** How long the sample's last full sync before start took. */
const SAMPLE_SYNC_MS = 4000;

/**
 * The full sync the sample's PRs were fetched by, SAMPLE_FETCH_AGE_MS before
 * start: like the report a real app keeps in its database across restarts,
 * so the MCP header and the "fetched … ago" lines agree.
 */
function sampleLastSync(startedAt: Date): SyncReport {
  const finishedAt = startedAt.getTime() - SAMPLE_FETCH_AGE_MS;
  return {
    startedAt: new Date(finishedAt - SAMPLE_SYNC_MS).toISOString(),
    finishedAt: new Date(finishedAt).toISOString(),
    notificationsNotModified: false,
    threads: 0,
    prsFetched: 0,
    prsSkipped: 0,
    prsPulledIn: 0,
    prsFound: 0,
    newEvents: 0,
    agentCalls: 4,
    agentCallStats: sampleSyncStats(),
    dossiersUpdated: 2,
    facts: { added: 0, updated: 0, invalidated: 0, confirmed: 0, stale: 0 },
    errors: [],
    phaseMs: { fetch: 800, dossiers: 2400, events: 1600, glances: 1600 },
    agentOff: null,
  };
}

/**
 * In-memory EngineService over the Depot sample data. Lets the server, CLI and
 * desktop app run before the real engine exists. Never talks to GitHub or the
 * agent; actions only change the in-memory copy. Tile state, rows and tile
 * views come from the same core rules as the engine.
 */
export class FakeEngine implements EngineService {
  private readonly data: SampleData;
  private readonly memory: FakeMemory;
  private readonly instructions: FakeInstructions;
  private readonly lessons: FakeLessons;
  private readonly live: FakeLivePoll;
  /** Scripted news: POSTPILE_FAKE_DELIVER and the /api/fake routes. */
  readonly script: FakeScript;
  /** The last approve note opener, so the canned drafts rotate like the engine's. */
  private lastApproveOpener: string | null = null;
  private readonly workContext: FakeWorkContext;
  private readonly tileFeedback: FakeTileFeedback;
  private readonly setup: FakeSetup;
  private readonly teamRoles: FakeTeamRoles;
  private readonly toolStatus: FakeTools;
  private readonly claudeAccountsStatus: FakeClaudeAccounts;
  private readonly mcp: FakeMcp;
  private readonly topicChanges: FakeTopicChanges;
  private readonly prNotes: FakePrNotes;
  private readonly agentReads: AgentReadNotices;
  private readonly agentRefresher: AgentRefresher;
  private readonly checkDelayMs: number;
  private lastSync: SyncReport | null = null;
  private livePoller: LivePoller | null = null;
  /** The real interruptions rules over a memory hold: the pick and the Dock badge are forgotten on restart. */
  private readonly pingDelivery: PingDelivery;
  private notifyMac: ((notifications: MacNotification[]) => boolean) | null = null;
  private interruptionsListener: ((mode: InterruptionsMode) => void) | null = null;
  private autoSync: AutoSyncSchedule | null = null;
  private readonly catchUp: FakeCatchUp;
  private readonly quota: GitHubQuota;
  private readonly now: () => Date;
  private readonly startedAt: Date;
  /** Snoozes by PR, as in the store. */
  private readonly snoozes = new Map<PrKey, Snooze>();
  /** The header's driver picks by topic id, like the engine's topic_driver_pick table. */
  private readonly driverPicks = new Map<string, string>();
  private readonly chats = new Map<string, ChatMessage[]>();
  private readonly feedback: Feedback[];
  private readonly batches: MarkReadBatch[] = [];
  private readonly writes: FakeWrites;
  /** The Scouted section's sample: scouted PRs outside the main sample, Follow, Dismiss and seen. */
  private readonly scouts: FakeScouts;
  /** The Scouts intro card: canned draft, check and Turn on. */
  private readonly scoutIntro: FakeScoutIntro;
  /** Sample decisions plus the fake poll's own, oldest sample first. */
  private readonly pingDecisions: PingDecision[];
  private readonly memoryUndos = new Map<string, { until: number; undo: () => void }>();
  /** Glances a recheck found no longer hold: stale until a new glance replaces that one, like the engine's feedback hash. */
  private readonly outdatedGlances = new Set<Glance>();
  /** What a mute or unmute replaced, by its undo token (like TileActions). */
  private readonly snoozeUndos = new Map<string, { remove: PrKey[]; restore: Snooze[] }>();
  private readonly recheckDelayMs: number;
  private readonly syncStepMs: number;
  private tidyPending: boolean;
  private syncing: Promise<SyncReport> | null = null;
  private progress: SyncProgress | null = null;
  // The repo menu's choices; in memory like the lock, gone on restart.
  private repoSettings: RepoSettings = DEFAULT_REPO_SETTINGS;
  // Inbox catch-up, in memory: every fake start counts as a first run, so the start dialog shows.
  private readonly cleanup: FakeCleanup;
  /** The fake sync stopped after its fetch step until the start dialog is answered. */
  private heldSync = false;
  /** The next fake sync continues a held one: its fetch already ran, so it brings no scripted news. */
  private resumingHeldSync = false;
  private readonly catchUpGate: boolean;
  private readonly busy: boolean;
  // Starts above the ids of the seeded feedback.
  private nextId = 100;
  /** When each sample PR was last "fetched": a few minutes before start, moved by a fake agent refresh. */
  private readonly fetchedAt = new Map<PrKey, string>();
  /** POSTPILE_FAKE_SETUP=1: a first run, with nothing synced until its first sync. */
  private readonly firstRun: boolean;
  /** Set once a fake sync fetched: a first run shows the sample board from then on. */
  private syncedOnce = false;


  constructor(options: FakeEngineOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.startedAt = this.now();
    this.recheckDelayMs = options.recheckDelayMs ?? 1500;
    this.syncStepMs = options.syncStepMs ?? 800;
    this.tidyPending = options.tidyOnFirstSync ?? false;
    this.firstRun = options.forceSetup ?? false;
    this.busy = options.busy ?? false;
    this.catchUpGate = options.catchUpGate ?? false;
    this.data = buildSampleData(this.now(), options.extras);
    this.pingDelivery = new PingDelivery({
      hold: fakePingHold(options.forceSetup === true || options.interruptionsUnchosen === true),
      unreadPrKeys: () => this.unreadKeysNow(),
      onNotify: (notifications) => this.notifyMac?.(notifications) ?? false,
    });
    for (const snooze of this.data.snoozes ?? []) {
      this.snoozes.set(snooze.prKey, snooze);
    }
    const catchUpStepMs = options.catchUpStepMs ?? 4000;
    this.catchUp = new FakeCatchUp(this.data, this.now, { queuedMs: catchUpStepMs, writingMs: catchUpStepMs * 1.5 });
    this.toolStatus = new FakeTools(options.missingTools ?? [], this.now);
    this.claudeAccountsStatus = new FakeClaudeAccounts(this.now, (options.missingTools ?? []).includes('claude-account-limit'));
    // A first run has no report yet; otherwise the one the sample PRs were fetched by, as a restart finds it.
    this.lastSync = this.firstRun || this.toolStatus.neverSynced() ? null : sampleLastSync(this.startedAt);
    this.quota = fakeQuota(options.quota ?? null, this.now);
    this.mcp = new FakeMcp(() => this.toolStatus.view().claude.state, this.now, options.setupStepMs ?? 700);
    this.checkDelayMs = options.setupStepMs ?? 700;
    this.memory = new FakeMemory(this.data, this.now, options.extras);
    this.tileFeedback = new FakeTileFeedback(this.data, this.now);
    this.topicChanges = new FakeTopicChanges(this.data, this.now);
    const noteCover = new FakeNoteCover(this.data, this.now, (key) => this.fetchedAt.set(key, this.timestamp()));
    // The engine's own reader: its hourly cap, quota check and pending answer, over the sample's stand-in for GitHub.
    const coverReader = new NoteCoverReader({
      now: this.now,
      quota: this.quota,
      pausedReason: () => this.githubPausedReason(),
      read: (cover, notedKey) => noteCover.read(cover, notedKey),
      waitMs: FAKE_COVER_WAIT_MS,
    });
    this.agentReads = new AgentReadNotices((undoToken) => this.batches.some((batch) => batch.token === undoToken && this.now().getTime() - batch.queuedAt <= UNDO_WINDOW_MS), this.now);
    this.prNotes = new FakePrNotes(this.data, this.now, (key) => this.fetchedAtOf(key), coverReader);
    this.prNotes.seed();
    this.agentRefresher = new AgentRefresher({
      now: this.now,
      quota: this.quota,
      pr: (key) => {
        const pr = this.data.prs.find((candidate) => candidate.key === key);
        return pr ? { fetchedAt: this.fetchedAtOf(key), updatedAt: pr.updatedAt, state: pr.state } : null;
      },
      topic: (topicId) => this.getTopic(topicId),
      eventCounts: (keys) => new Map(keys.map((key) => [key, this.eventsOf(key).length])),
      read: async (keys) => {
        for (const key of keys) {
          this.fetchedAt.set(key, this.timestamp());
        }
        return { kind: 'ran' };
      },
      log: (outcome, detail) => this.writes.record({ action: 'agent_refresh', origin: 'agent', outcome, detail }),
    });
    this.feedback = [...this.memory.seedFeedback()];
    this.live = new FakeLivePoll(this.data, this.now, (prKey) => isPrInQuietRepo(prKey, this.repoSettings));
    this.writes = new FakeWrites(this.now, {
      revert: (local) => this.revertLocal(local.eventIds, local.handledPrKeys),
      readHere: (scope, clickedAt) => this.readSample(scope, { kind: 'pending_completion', clickedAt }),
      title: (prKeys, threadId) => this.pendingTitle(prKeys, threadId),
      startCatchUp: (picks) => this.cleanup.startFromPending(picks, this.cleanupThreads()),
      followed: (prKey) => this.scouts.followed(prKey),
    }, options.writesLocked !== true, options.faults);
    this.scouts = new FakeScouts(sampleScouts(this.now()), this.data, this.writes, this.now);
    this.scoutIntro = new FakeScoutIntro(this.scouts, () => this.data.prs.map((pr) => pr.key), this.checkDelayMs);
    this.script = new FakeScript(
      {
        data: this.data,
        now: this.now,
        viewer: () => this.viewer(),
        userState: (key) => this.data.userStates.find((state) => state.prKey === key) ?? null,
        notYours: (key) => this.notYours().has(key),
        writesOn: () => this.writes.isEnabled(),
        fetchedAt: (key) => this.fetchedAtOf(key),
        markFetched: (key, at) => this.fetchedAt.set(key, at),
        thread: (key) => this.prThreads().get(key) ?? null,
        touchThread: (thread, at) => this.writes.activity(thread, at),
        quietRead: (thread, key, detail, at) => {
          this.writes.quietRead(thread, key, detail, at);
          this.readSample(prReadScope(key, false), { kind: 'quiet', readAt: at });
        },
      },
      options.deliver ?? [],
      options.skipFirstSyncDelivery ?? false,
    );
    this.cleanup = new FakeCleanup({
      now: this.now,
      writes: this.writes,
      prKeyOf: (threadId) => {
        const thread = this.threadsOnGitHub().find((candidate) => candidate.id === threadId);
        return thread ? threadPrKey(thread) : null;
      },
      afterRun: () => this.resumeHeldSync(),
      stepMs: options.cleanupStepMs ?? 150,
    });
    // "Handled quietly" samples, logged like the real sync's quiet mark-reads.
    for (const entry of sampleQuietReads(this.now())) {
      this.writes.record(entry);
    }
    this.pingDecisions = samplePingDecisions(this.now());
    this.workContext = new FakeWorkContext(this.data.topics, this.now, options.sweepDelayMs ?? 2000);
    this.lessons = new FakeLessons({ data: this.data, now: this.now, newId: () => this.newId() });
    this.instructions = new FakeInstructions({
      now: this.now,
      newId: () => this.newId(),
      dossiersToRefresh: () => this.memory.topicsWithDossier(),
      findTileMessage: (id) => [...this.chats.values()].flat().find((message) => message.id === id),
      findLesson: (id) => this.lessons.find(id),
      lessonKept: (id) => this.lessons.close(id),
      empty: options.forceSetup ?? false,
    });
    this.teamRoles = new FakeTeamRoles(this.data, this.now);
    this.setup = new FakeSetup({
      instructions: this.instructions,
      viewer: () => this.viewer(),
      teamRoles: () => this.teamRoles.view(),
      setQuiet: (repo) => {
        this.repoSettings = withQuietRepo(this.repoSettings, repo, true);
      },
      setScope: (repo) => {
        this.repoSettings = { ...this.repoSettings, scope: normalizeRepoScope(repo) };
      },
      now: this.now,
      forced: options.forceSetup ?? false,
      stepMs: options.setupStepMs ?? 700,
      agentOff: () => this.toolStatus.agentOff(),
    });
  }

  // -------------------------------------------------------------------------
  // Lookups and derived state
  // -------------------------------------------------------------------------

  private timestamp(): string {
    return this.now().toISOString();
  }

  private newId(): number {
    const id = this.nextId;
    this.nextId += 1;
    return id;
  }

  /** Sample PRs without a glance read as skipped by the call cap, one as failed (FakeCatchUp). */
  private glanceGapOf(prKey: PrKey): GlanceGap | null {
    return this.catchUp.gapOf(prKey);
  }

  /** One sample glance reads as written before the PR's last push, so the stale verdict box can be seen, until refresh on look rewrites it. */
  private isGlanceStale(prKey: PrKey): boolean {
    const glance = this.data.glances.find((candidate) => candidate.prKey === prKey);
    if (glance && this.outdatedGlances.has(glance)) {
      return true;
    }
    return STALE_SAMPLE_GLANCES.has(prKey) && !this.catchUp.wrote(prKey) && this.data.glances.some((glance) => glance.prKey === prKey);
  }

  /** Open and tracked in a tile: the PR should have a glance. */
  private wantsGlance(prKey: PrKey): boolean {
    const pr = this.data.prs.find((candidate) => candidate.key === prKey);
    const tracked = this.data.tiles.some((tile) => tile.members.some((member) => member.prKey === prKey && isTracked(member.provenance)));
    return pr?.state === 'OPEN' && tracked;
  }

  /** Same rule as the engine. */
  private glanceStateOfPr(prKey: PrKey): GlanceState {
    return glanceStateOf({
      hasGlance: this.data.glances.some((glance) => glance.prKey === prKey),
      stale: this.isGlanceStale(prKey),
      wanted: this.wantsGlance(prKey),
      gap: this.glanceGapOf(prKey),
      agentOff: this.toolStatus.agentOff() !== null,
      catchUp: this.catchUp.stateOf(prKey),
    });
  }

  /** Same rule as the engine; sample data has no daily cap, so catch-up is always on. */
  private glanceRefreshBlockOfPr(prKey: PrKey): GlanceRefreshBlock | null {
    return glanceRefreshBlockOf({ wanted: this.wantsGlance(prKey), agentOff: this.toolStatus.agentOff() !== null, catchUpOff: false, dailyCapSpent: false });
  }

  /** Sample PRs count as fetched SAMPLE_FETCH_AGE_MS before the engine started, until a fake refresh moves them. */
  /** Like the engine's: why nothing is read from GitHub now (setup open, gh not usable), or null. */
  private githubPausedReason(): string | null {
    if (this.setup.status().needed) {
      return 'setup not finished';
    }
    return this.toolStatus.view().canSync ? null : 'gh is not usable (sample data)';
  }

  private fetchedAtOf(prKey: PrKey): string {
    return this.fetchedAt.get(prKey) ?? new Date(this.startedAt.getTime() - SAMPLE_FETCH_AGE_MS).toISOString();
  }

  private findTile(tileId: string): Tile | undefined {
    return this.data.tiles.find((tile) => tile.id === tileId);
  }

  private eventsOf(prKey: PrKey): PrEvent[] {
    return this.data.events.filter((event) => event.prKey === prKey);
  }

  private userStateOf(prKey: PrKey): UserPrState {
    let state = this.data.userStates.find((candidate) => candidate.prKey === prKey);
    if (!state) {
      state = { prKey, approvedAt: null, approvedCommitOid: null, handledAt: null };
      this.data.userStates.push(state);
    }
    return state;
  }

  private viewer(): Viewer {
    return { login: this.data.viewer, teams: this.data.viewerTeams, homeTeams: this.data.viewerHomeTeams, teamMembers: this.data.viewerTeamMembers };
  }

  /** The main sample's PRs and the ones only a scout holds, like the engine's prs table. */
  private prsByKey(): Map<PrKey, FullPr> {
    const scouted = this.scouts.prKeys().flatMap((key) => this.scouts.pr(key) ?? []);
    return new Map([...scouted, ...this.data.prs].map((pr) => [pr.key, pr]));
  }

  private glanceOf(prKey: PrKey): Glance | null {
    return this.data.glances.find((glance) => glance.prKey === prKey) ?? this.scouts.glance(prKey) ?? null;
  }

  private userStatesByKey(): Map<PrKey, UserPrState> {
    return new Map(this.data.userStates.map((state) => [state.prKey, state]));
  }

  private eventsByKey(keys: PrKey[]): Map<PrKey, PrEvent[]> {
    return new Map(keys.map((key) => [key, this.eventsOf(key)]));
  }

  /** Sample PRs whose glance says NOT_YOURS, as the engine's Board keeps them. */
  private notYours(): Set<PrKey> {
    return new Set(this.data.glances.filter((glance) => glance.verdict === 'NOT_YOURS').map((glance) => glance.prKey));
  }

  /** The sample PR threads by PR, with their GitHub unread flag as the fake queue left it. */
  private prThreads(): Map<PrKey, NotificationThread> {
    const threads = new Map<PrKey, NotificationThread>();
    for (const thread of this.threadsOnGitHub()) {
      const key = threadPrKey(thread);
      if (key !== null && !threads.has(key)) {
        threads.set(key, thread);
      }
    }
    return threads;
  }

  /** Core's tile state rule over the sample data, snoozes and GitHub unread included. */
  private tileState(tile: Tile): TileState {
    return deriveTileState({
      tile,
      prs: this.prsByKey(),
      events: this.eventsByKey(tile.members.map((member) => member.prKey)),
      threads: this.prThreads(),
      userStates: this.userStatesByKey(),
      snoozes: this.snoozes,
      now: this.timestamp(),
      viewer: this.viewer(),
      notYours: this.notYours(),
    });
  }

  /** Same tier rule as the engine; the sample has no threads, so a pinged member's reason stands in. */
  private tierOf(pr: FullPr, member: TileMember | undefined): PrTier {
    const reason = member?.provenance.kind === 'pinged' ? member.provenance.reason : null;
    const userState = this.data.userStates.find((entry) => entry.prKey === pr.key) ?? null;
    return prTier({ pr, events: this.eventsOf(pr.key), viewer: this.viewer(), userState, reason });
  }

  /** Same as the engine: the PR's move is a re-review, which sorts it first under Changes you requested. */
  private isReReview(pr: FullPr): boolean {
    const userState = this.data.userStates.find((entry) => entry.prKey === pr.key) ?? null;
    const turn = prWhoseTurn({ pr, events: this.eventsOf(pr.key), userState, viewer: this.viewer(), notYours: this.notYours().has(pr.key) });
    return isReReviewMove(turn);
  }

  /**
   * What the "opened in PostPile" rule reads of a PR, like the engine's
   * OpenedReadInputs. Sample snapshots are always as fresh as their threads.
   */
  private openedReadInput(prKey: PrKey): OpenedReadInput {
    const thread = this.prThreads().get(prKey) ?? null;
    const tiles = this.tilesHolding(prKey);
    const pr = this.prsByKey().get(prKey);
    const tracked = tiles.some((tile) => tile.members.some((member) => member.prKey === prKey && isTracked(member.provenance)));
    const nothingAskedAfterRead =
      pr !== undefined &&
      prAfterMarkRead({
        pr,
        events: this.eventsOf(prKey),
        userState: this.data.userStates.find((entry) => entry.prKey === prKey) ?? null,
        viewer: this.viewer(),
        notYours: this.notYours().has(prKey),
        tracked,
        readAt: this.timestamp(),
      }).nothingAsked;
    return {
      thread,
      prFetchedAt: thread?.updatedAt ?? null,
      pr: pr ?? null,
      tiles: tiles.map((tile) => ({ snoozed: this.tileState(tile).kind === 'snoozed' })),
      nothingAskedAfterRead,
    };
  }

  /**
   * Gathers the sample's inputs for core's buildPrSummary / buildTileView,
   * the same rules as the engine. The sample has no threads, so a pinged
   * member's reason stands in for the thread reason. `labels` are the repo
   * labels of the opened topic; none where they do not show (the sidebar counts).
   */
  private tileView(tile: Tile, labels: TileRepoLabels | null = null): TileView {
    const viewer = this.viewer();
    const pending = this.writes.pendingByPrKey();
    const state = this.tileState(tile);
    const prsByKey = this.prsByKey();
    const events = this.eventsByKey(tile.members.map((member) => member.prKey));
    const userStates = this.userStatesByKey();
    const threads = this.prThreads();
    const rows = tile.members.flatMap((member, index): PrSummaryInput[] => {
      const pr = prsByKey.get(member.prKey);
      if (!pr) {
        return [];
      }
      return [
        {
          pr,
          member,
          viewer,
          userState: userStates.get(pr.key) ?? null,
          events: events.get(pr.key) ?? [],
          reason: member.provenance.kind === 'pinged' ? member.provenance.reason : null,
          glance: this.glanceOf(pr.key),
          glanceStale: this.isGlanceStale(pr.key),
          glanceGap: this.glanceGapOf(pr.key),
          glanceState: this.glanceStateOfPr(pr.key),
          glanceRefreshBlock: this.glanceRefreshBlockOfPr(pr.key),
          quietRepo: isPrInQuietRepo(pr.key, this.repoSettings),
          repoLabel: labels?.prs[index] ?? null,
          tileUnread: state.kind === 'unread',
          unreadOnGitHub: threads.get(pr.key)?.unread === true,
          lastReadAt: threads.get(pr.key)?.lastReadAt ?? null,
          now: this.timestamp(),
          pendingWrite: pending.get(pr.key) ?? null,
          opened: this.openedReadInput(pr.key),
          layersBelow: stackLayersAround(tile.stacks, pr.key, prsByKey).below,
        },
      ];
    });
    return buildTileView({
      tile,
      state,
      prs: rows.map(buildPrSummary),
      agentPrs: rows.map(agentPrFacts),
      prsByKey,
      events,
      userStates,
      viewer,
      notYours: this.notYours(),
      pendingWrite: tile.members.map((member) => pending.get(member.prKey)).find((mark) => mark !== undefined) ?? null,
      quietRepo: isQuietTile(tile.members.map((member) => member.prKey), this.repoSettings),
      repoLabel: labels?.tile ?? null,
      now: this.timestamp(),
    });
  }

  private tilesOfTopic(topicId: string): Tile[] {
    return this.data.tiles.filter((tile) => tile.topicId === topicId);
  }

  private topicPrKeys(topicId: string): PrKey[] {
    return this.tilesOfTopic(topicId).flatMap((tile) => tile.members.map((member) => member.prKey));
  }

  /**
   * Like an empty database: a first run (POSTPILE_FAKE_SETUP=1 until its
   * first sync, or gh missing or logged out, which never syncs) has no board,
   * proposals or counts yet.
   */
  private beforeFirstSync(): boolean {
    return this.toolStatus.neverSynced() || (this.firstRun && !this.syncedOnce);
  }

  /** Active topics the sidebar lists: with a PR in the chosen repo, like the engine. Their tiles are never narrowed. */
  private listedTopics(scope?: ListScope): Topic[] {
    if (this.beforeFirstSync()) {
      return [];
    }
    const settings = scopedSettings(this.repoSettings, scope);
    return this.data.topics.filter((topic) => {
      const keys = this.topicPrKeys(topic.id);
      return topic.status === 'active' && keys.length > 0 && isTopicInScope(keys, settings);
    });
  }

  /** An opened topic: every tile, the ones from another repo labelled, in the engine's order (`compareTileViews`). */
  private topicTileViews(topicId: string): TileView[] {
    const baseRepo = labelBaseRepo(this.topicPrKeys(topicId), this.repoSettings);
    const orgs = viewerOrgs(this.data.viewerTeams);
    const views = this.tilesOfTopic(topicId).map((tile) => {
      const keys = tile.members.map((member) => member.prKey);
      return this.tileView(tile, tileRepoLabels(keys, baseRepo, orgs));
    });
    return views.sort(compareTileViews);
  }

  /** Same landing rules as the engine's debug view, over the sample data. */
  private landingOf(key: PrKey | null): NotificationLanding {
    if (key === null) {
      return { kind: 'not_pr' };
    }
    if (!this.data.prs.some((pr) => pr.key === key)) {
      return { kind: 'pr_not_synced' };
    }
    const holds = (tile: Tile) => tile.members.some((member) => member.prKey === key);
    // Pulled-in layers have no membership and show in their anchor's topic.
    const topicId = this.data.membership.get(key) ?? this.data.tiles.find(holds)?.topicId ?? null;
    const topic = this.data.topics.find((candidate) => candidate.id === topicId);
    if (topicId === null || !topic) {
      return { kind: 'no_topic' };
    }
    if (topic.status !== 'active') {
      return { kind: 'topic_hidden', topicId, topicName: topic.name };
    }
    // Some sample PRs keep their own topic but sit in another topic's set tile.
    const tile = this.tilesOfTopic(topicId).find(holds) ?? this.data.tiles.find(holds);
    const tileTopic = this.data.topics.find((candidate) => candidate.id === tile?.topicId);
    if (!tile || !tileTopic) {
      return { kind: 'no_tile', topicId, topicName: topic.name };
    }
    return {
      kind: 'tile',
      topicId: tileTopic.id,
      topicName: tileTopic.name,
      tileId: tile.id,
      tileTitle: tile.title,
      tileState: this.tileState(tile).kind,
      unsorted: false,
    };
  }

  private recordFeedback(input: Omit<Feedback, 'id' | 'createdAt'>): void {
    this.feedback.push({ ...input, id: this.newId(), createdAt: this.timestamp() });
  }

  // -------------------------------------------------------------------------
  // EngineService: reads
  // -------------------------------------------------------------------------

  async lastSyncReport(): Promise<SyncReport | null> {
    return this.lastSync;
  }

  /** Sample data has no database, so no app ever recorded a version. */
  async recordedAppVersion(): Promise<string | null> {
    return null;
  }

  async databaseSchemaVersion(): Promise<number | null> {
    return null;
  }

  async syncProgress(): Promise<SyncProgress | null> {
    return this.progress ? { ...this.progress, running: [...this.progress.running] } : null;
  }

  /** The sample sync's progress as the app would store it, written just now. */
  async recordedSyncProgress(): Promise<RecordedSyncProgress | null> {
    if (!this.progress) {
      return null;
    }
    const { startedAt, running, agentCallsDone, agentCallsPlanned, fromGitHub, prsRead } = this.progress;
    return { startedAt, running: [...running], agentCallsDone, agentCallsPlanned, fromGitHub, prsRead, savedAt: this.timestamp() };
  }

  /** A sync report with nothing fetched and no agent work. */
  private emptySyncReport(startedAt: string): SyncReport {
    return {
      startedAt,
      finishedAt: this.timestamp(),
      notificationsNotModified: false,
      threads: 0,
      prsFetched: 0,
      prsSkipped: 0,
      prsPulledIn: 0,
      prsFound: 0,
      newEvents: 0,
      agentCalls: 0,
      agentCallStats: emptyAgentCallStats(),
      dossiersUpdated: 0,
      facts: { added: 0, updated: 0, invalidated: 0, confirmed: 0, stale: 0 },
      errors: [],
    };
  }

  /** Like the engine: without gh the sync is skipped with the reason and nothing is stored. */
  private blockedSync(reason: string): SyncReport {
    return { ...this.emptySyncReport(this.timestamp()), blockedBy: reason };
  }

  /** Like the engine: a sync while one runs joins it. */
  sync(): Promise<SyncReport> {
    const ghOff = this.toolStatus.ghOff();
    if (ghOff !== null) {
      return Promise.resolve(this.blockedSync(ghOff));
    }
    if (!this.syncing) {
      this.syncing = this.runFakeSync().finally(() => {
        this.syncing = null;
        this.progress = null;
        this.autoSync?.reschedule();
      });
    }
    return this.syncing;
  }

  /**
   * One step of the fake sync: shows its phases as running for `ms`, then
   * adds the time it took to each of them, like the engine's PhaseClock, so
   * the reported phases fit inside the run (they overlap, as in a real run).
   */
  private async fakeSyncStep(progress: SyncProgress, running: SyncPhase[], ms: number, phaseMs: SyncPhaseTimings): Promise<void> {
    progress.running = running;
    const before = this.now().getTime();
    await new Promise((resolve) => setTimeout(resolve, ms));
    const took = this.now().getTime() - before;
    for (const phase of running) {
      phaseMs[phase] = (phaseMs[phase] ?? 0) + took;
    }
  }

  private async runFakeSync(): Promise<SyncReport> {
    const resumed = this.resumingHeldSync;
    this.resumingHeldSync = false;
    const startedAt = this.timestamp();
    const phaseMs: SyncPhaseTimings = {};
    const progress: SyncProgress = { startedAt, running: [], agentCallsDone: 0, agentCallsPlanned: 0, fromGitHub: null, prsRead: null, agentCallStats: emptyAgentCallStats() };
    this.progress = progress;
    // Without claude only the fetch runs, like the engine skipping its agent jobs.
    const agentOff = this.toolStatus.agentOff();
    if (agentOff === null && this.tidyPending) {
      // The tidy is one long agent call; long enough here to look at the overlay.
      this.tidyPending = false;
      progress.agentCallsPlanned += 1;
      await this.fakeSyncStep(progress, ['tidy', 'topics'], this.syncStepMs * 6, phaseMs);
      progress.agentCallsDone += 1;
    }
    let news = { prsFetched: 0, newEvents: 0 };
    for (const step of agentOff === null ? FAKE_SYNC_STEPS : FAKE_SYNC_STEPS.slice(0, 1)) {
      progress.agentCallsPlanned += step.plan;
      await this.fakeSyncStep(progress, step.running, this.syncStepMs, phaseMs);
      progress.agentCallsDone += step.done;
      if (step.running.includes('fetch') && this.toolStatus.offline()) {
        // Like the engine: the notifications request throws, the run stops and its report keeps the error.
        this.lastSync = { ...this.emptySyncReport(startedAt), errors: [`sync: ${FAKE_OFFLINE_ERROR}`], phaseMs };
        return this.lastSync;
      }
      if (step.running.includes('fetch')) {
        this.syncedOnce = true;
        // Sample data never changes, like a sync right after the live poll caught up, unless POSTPILE_FAKE_DELIVER has a step left.
        const delivered = resumed ? null : this.script.deliverOnSync();
        news = { prsFetched: delivered?.prsFetched ?? 0, newEvents: delivered?.newEvents ?? 0 };
        progress.fromGitHub = news;
      }
      // Like the engine: after the fetch the start dialog may hold the agent work until it is answered.
      if (step.running.includes('fetch') && this.catchUpGate && this.cleanup.holds(this.cleanupThreads())) {
        this.heldSync = true;
        this.lastSync = { ...this.emptySyncReport(startedAt), ...news, heldForCatchUp: true };
        return this.lastSync;
      }
    }
    this.heldSync = false;
    if (agentOff === null) {
      // Like the engine's delta: corrections since a topic's dossier make the sync rewrite it.
      this.memory.rewriteAfterFeedback(this.feedback);
    }
    this.lastSync = {
      startedAt,
      finishedAt: this.timestamp(),
      notificationsNotModified: news.prsFetched === 0,
      threads: this.data.tiles.length,
      prsFetched: news.prsFetched,
      prsSkipped: 0,
      prsPulledIn: 0,
      prsFound: 0,
      newEvents: news.newEvents,
      agentCalls: agentOff === null ? 4 : 0,
      agentCallStats: agentOff === null ? sampleSyncStats() : emptyAgentCallStats(),
      dossiersUpdated: agentOff === null ? 2 : 0,
      facts: { added: 0, updated: 0, invalidated: 0, confirmed: 0, stale: 0 },
      errors: [],
      phaseMs,
      agentOff,
    };
    return this.lastSync;
  }

  /** Each PR of the tiles once, with the tile member it came from (for the tier's reason). */
  /** Same as the engine: the topic's PRs per tier and by author, for the list row and the opened topic alike. */
  private topicQueuesOf(tiles: Tile[]): TopicQueues {
    const viewer = this.viewer();
    const pinged = pingedPrKeys(tiles);
    return topicQueues(
      this.topicPrs(tiles).map(({ pr, member }) => ({
        tier: this.tierOf(pr, member),
        author: ownerRelation(pr, viewer),
        state: pr.state,
        pulledIn: !pinged.has(pr.key),
        quiet: isPrInQuietRepo(pr.key, this.repoSettings),
        changesAddressed: this.isReReview(pr),
      })),
    );
  }

  private topicPrs(tiles: Tile[]): { pr: FullPr; member: TileMember }[] {
    const found = new Map<PrKey, { pr: FullPr; member: TileMember }>();
    const prs = this.prsByKey();
    for (const member of tiles.flatMap((tile) => tile.members)) {
      const pr = prs.get(member.prKey);
      if (pr && !found.has(pr.key)) {
        found.set(pr.key, { pr, member });
      }
    }
    return [...found.values()];
  }

  onSyncCompleted(): void {}

  async boardShape(): Promise<BoardShapeEvent[]> {
    return [];
  }

  private unreadKeysNow(): PrKey[] {
    if (this.beforeFirstSync()) {
      return [];
    }
    this.writes.settle();
    const unread = this.data.tiles.filter((tile) => this.tileState(tile).kind === 'unread');
    return [...new Set(unread.flatMap((tile) => tile.members.map((member) => member.prKey)))];
  }

  async unreadPrKeys(): Promise<PrKey[]> {
    return this.unreadKeysNow();
  }

  async interruptions(): Promise<InterruptionsView> {
    return interruptionsView(this.pingDelivery.mode(), this.pingDelivery.chosen());
  }

  async setInterruptions(mode: InterruptionsMode): Promise<InterruptionsView> {
    this.pingDelivery.setMode(mode);
    this.interruptionsListener?.(mode);
    return interruptionsView(mode, true);
  }

  onInterruptionsChange(listener: (mode: InterruptionsMode) => void): void {
    this.interruptionsListener = listener;
  }

  /** Like the engine: tiles holding a pinged PR not handled yet. */
  async pingBadge(): Promise<number> {
    const keys = this.pingDelivery.shownPrKeys();
    const tileIds = keys.map((key) => this.data.tiles.find((tile) => tile.members.some((member) => member.prKey === key))?.id ?? `pr:${key}`);
    return new Set(tileIds).size;
  }

  async pingsVisited(prKeys: PrKey[]): Promise<void> {
    this.pingDelivery.visited(prKeys);
  }

  /** Same lookup as the engine, over the sample tiles. */
  async pingClickTarget(notification: Pick<MacNotification, 'target' | 'prKeys'>): Promise<PingTarget | null> {
    return pingClickTarget(
      notification,
      (key) => {
        const tile = this.data.tiles.find((candidate) => candidate.members.some((member) => member.prKey === key));
        return tile ? { topicId: tile.topicId, tileId: tile.id } : null;
      },
      (topicId) => this.data.topics.some((topic) => topic.id === topicId && topic.status !== 'archived'),
    );
  }

  /** Same sections and order as the engine; ties keep the sample's order. */
  async listTopics(scope?: ListScope): Promise<TopicListItem[]> {
    // A first run: nothing synced yet, so the empty state shows.
    if (this.beforeFirstSync()) {
      return [];
    }
    this.writes.settle();
    const viewer = this.viewer();
    const items = this.listedTopics(scope).map((topic): TopicListItem => {
      const tiles = this.tilesOfTopic(topic.id);
      const views = tiles.map((tile) => this.tileView(tile));
      const urgency = topicUrgency(views.map(urgencyTileOf));
      const prs = this.topicPrs(tiles);
      const queues = this.topicQueuesOf(tiles);
      const prRollup = topicPrRollup(tiles, prs.map(({ pr }) => pr));
      const placement = this.memory.placement(topic);
      const section = topicSectionOf({ topic, driverPick: this.driverPicks.get(topic.id) ?? null, queues, moves: urgency.yourMoves.length, placement, viewer });
      const unseenMergeTiles = views.filter((view) => (view.state.unseenMerges?.length ?? 0) > 0).length;
      return {
        topic,
        statusLine: this.memory.statusLine(topic.id),
        placement,
        group: urgency.needsYou ? 'needs_you' : 'quiet',
        unreadTiles: urgency.unreadTiles,
        unreadPrs: urgency.unreadPrs,
        unreadPrKeys: urgency.unreadPrKeys,
        urgentUnreadTiles: urgency.urgentUnreadTiles,
        openTiles: views.filter((view) => view.state.kind === 'open').length,
        totalTiles: views.length,
        yourMoves: urgency.yourMoves,
        unseenMergeTiles,
        queues,
        quiet: topicQuiet({ section, unreadTiles: urgency.unreadTiles, moves: urgency.yourMoves.length, unseenMergeTiles }),
        section,
        people: topicFaces(topicPeople(prs.map(({ pr }) => pr), viewer)),
        prState: prRollup.state,
        prStateCounts: prRollup.counts,
      };
    });
    return items.sort(compareTopics);
  }

  async listRepos(): Promise<RepoOverview> {
    const active = this.data.topics.filter((topic) => topic.status === 'active');
    return repoOverview(active.map((topic) => this.topicPrKeys(topic.id)), this.repoSettings);
  }

  async setRepoScope(repo: string | null): Promise<RepoOverview> {
    this.repoSettings = { ...this.repoSettings, scope: normalizeRepoScope(repo) };
    return this.listRepos();
  }

  async setRepoQuiet(repo: string, quiet: boolean): Promise<RepoOverview> {
    this.repoSettings = withQuietRepo(this.repoSettings, repo, quiet);
    return this.listRepos();
  }

  /** Sample PRs the coming sync would glance: open ones in tiles, and merged ones with an unseen merge without your review or an unread thread naming you. */
  private glanceTargets(): Set<PrKey> {
    const keys = new Set(this.data.tiles.flatMap((tile) => tile.members.filter((member) => isTracked(member.provenance)).map((member) => member.prKey)));
    const threads = new Map(this.threadsOnGitHub().map((thread) => [threadPrKey(thread), thread]));
    return new Set(
      this.data.prs
        .filter((pr) => keys.has(pr.key))
        .filter((pr) => prWantsGlance(pr, this.eventsOf(pr.key), threads.get(pr.key) ?? null))
        .map((pr) => pr.key),
    );
  }

  /** A merged sample PR's glance for the "look safe" item: a stored sample glance like the engine reads it, else the thread-only samples' verdicts. */
  private cleanupGlanceOf(threadId: string, key: PrKey | null): CleanupGlance | null {
    const glance = key === null ? undefined : this.data.glances.find((candidate) => candidate.prKey === key);
    if (glance !== undefined && key !== null) {
      return { verdict: glance.verdict, stale: this.isGlanceStale(key), writing: this.catchUp.stateOf(key) === 'running' };
    }
    const verdict = sampleMergedVerdict(threadId);
    return verdict === null ? null : { verdict, stale: false, writing: false };
  }

  /** The sample's unread threads as the catch-up sees them. Without gh nothing is known about the GitHub inbox. */
  private cleanupThreads(): CleanupThread[] {
    if (this.toolStatus.ghOff() !== null) {
      return [];
    }
    const glanced = this.glanceTargets();
    return this.threadsOnGitHub()
      .filter((thread) => thread.unread)
      .map((thread) => {
        const key = threadPrKey(thread);
        const pr = key === null ? undefined : this.data.prs.find((candidate) => candidate.key === key);
        const merged = pr?.state === 'MERGED' || isSampleMergedThread(thread.id);
        return {
          id: thread.id,
          repo: thread.repo,
          updatedAt: thread.updatedAt,
          merged,
          withoutReview: merged && key !== null && this.eventsOf(key).some(isUnseenMergeWithoutReview),
          yourMove: merged && pr !== undefined && askAfterMerge(pr, this.eventsOf(pr.key), this.viewer()) !== null,
          glanced: key !== null && glanced.has(key),
          glance: merged ? this.cleanupGlanceOf(thread.id, key) : null,
        };
      });
  }

  /** Like the engine: a fake sync runs and is not held for the start dialog, so the "look safe" item waits. */
  private fullSyncRunning(): boolean {
    return this.syncing !== null && !this.heldSync;
  }

  /** Like the engine: an answer (or the end of a run) lets the held fake sync go on. */
  private resumeHeldSync(): void {
    if (this.heldSync) {
      this.heldSync = false;
      this.resumingHeldSync = true;
      void this.sync();
    }
  }

  async inboxCleanup(): Promise<InboxCleanupView> {
    this.writes.settle();
    return this.cleanup.view(this.cleanupThreads(), this.glanceTargets().size, this.heldSync, this.fullSyncRunning());
  }

  async clearInbox(request: CleanupRequest): Promise<ActionResult> {
    this.writes.settle();
    const result = this.cleanup.clear(request, this.cleanupThreads());
    if (!this.cleanup.isRunning()) {
      this.resumeHeldSync();
    }
    return result;
  }

  async clearSafeMerged(request: SafeCleanupRequest): Promise<ActionResult> {
    this.writes.settle();
    return this.cleanup.clearSafe(request, this.cleanupThreads(), this.fullSyncRunning());
  }

  async startAsUsual(): Promise<ActionResult> {
    const result = this.cleanup.startAsUsual();
    this.resumeHeldSync();
    return result;
  }

  /**
   * Not busy: every sample PR is hot and kept, counted by the engine's tier
   * rule. POSTPILE_FAKE_BUSY=1: a heavy install over the cap, so the card
   * can be built and checked on sample data.
   */
  async busyInbox(): Promise<BusyInboxView> {
    if (this.busy) {
      return busyInboxView(FAKE_BUSY_INBOX, { updatesLastHour: FAKE_BUSY_UPDATES_LAST_HOUR });
    }
    const threads = this.prThreads();
    const keptByTier = { you: 0, team: 0, others: 0 };
    for (const pr of this.data.prs) {
      const thread = threads.get(pr.key) ?? null;
      const facts = hotFactsOf(
        { ...pr, assignees: pr.assignees ?? [], lastEventAt: null },
        { thread, found: null, personalAsk: false, askAfterMerge: false },
      );
      keptByTier[hotTier(facts, this.viewer())] += 1;
    }
    return busyInboxView({ busy: false, inboxPrs: this.data.prs.length, keptByTier }, { updatesLastHour: 0 });
  }

  /** The Archive's sample topics that still take new PRs, newest first, like the engine. Samples keep no join times. */
  async listFinishedTopics(): Promise<FinishedTopic[]> {
    if (this.beforeFirstSync()) {
      return [];
    }
    const now = this.now();
    const memberTopicIds = [...this.data.membership.values()];
    return this.data.topics
      .filter((topic) => takesNewPrs(topic, null, now))
      .filter((topic) => topic.status === 'retired')
      .map((topic) => ({
        id: topic.id,
        name: topic.name,
        area: topic.area,
        retiredAt: topic.retiredAt ?? topic.updatedAt,
        prCount: memberTopicIds.filter((topicId) => topicId === topic.id).length,
      }))
      .sort((a, b) => b.retiredAt.localeCompare(a.retiredAt));
  }

  async getViewer(): Promise<ViewerView> {
    return { login: this.data.viewer, teamMembers: this.data.viewerTeamMembers, homeTeams: this.data.viewerHomeTeams };
  }

  async getTeamRoles(): Promise<TeamRolesView> {
    return this.teamRoles.view();
  }

  /** Like the engine's prs table: the sample's PRs and the ones only a scout holds, so mark_read resolves a bare number. */
  async storedPrKeys(): Promise<PrKey[]> {
    return [...this.prsByKey().keys()].sort();
  }

  /** Like the engine: open PRs' diffs only, stack mates left out. The default sample has no diffs; POSTPILE_FAKE_EXTRA=mcp adds some. */
  async prOverlaps(): Promise<PrOverlapsView> {
    const open = new Set(this.data.prs.filter((pr) => pr.state === 'OPEN').map((pr) => pr.key));
    const edits = this.data.prEdits.filter((entry) => open.has(entry.prKey));
    const sameStack = (a: PrKey, b: PrKey) => this.data.tiles.some((tile) => tile.stacks.some((stack) => stack.prKeys.includes(a) && stack.prKeys.includes(b)));
    return {
      overlaps: Object.fromEntries(findOverlaps(edits, sameStack)),
      capped: edits.filter((entry) => entry.capped).map((entry) => entry.prKey),
    };
  }

  async getTeamMembers(): Promise<TeamMembersView> {
    return this.teamRoles.membersView();
  }

  async setTeamRole(team: string, role: TeamRole): Promise<TeamRolesView> {
    return this.teamRoles.setRole(team, role);
  }

  async getTopic(topicId: string): Promise<TopicDetail | null> {
    this.writes.settle();
    const scoutId = scoutIdOfTopic(topicId);
    if (scoutId !== null) {
      return this.scoutTopic(scoutId);
    }
    const topic = this.data.topics.find((candidate) => candidate.id === topicId);
    if (!topic || this.beforeFirstSync()) {
      return null;
    }
    const tiles = this.topicTileViews(topicId);
    const topicTiles = this.tilesOfTopic(topicId);
    const prKeys = this.topicPrKeys(topicId);
    const placement = this.memory.placement(topic);
    const yourMoves = topicYourMoves(tiles);
    const sectionSource = {
      topic,
      driverPick: this.driverPicks.get(topicId) ?? null,
      queues: this.topicQueuesOf(topicTiles),
      moves: yourMoves.length,
      placement,
      viewer: this.viewer(),
    };
    return {
      topic,
      driver: topicDriverView(sectionSource),
      placement,
      repoLine: topicRepoLine(prKeys, this.repoSettings, viewerOrgs(this.data.viewerTeams)),
      tiles,
      yourMoves,
      groupYourMoves: yourMovesByGroup(tiles),
      sets: this.data.sets.filter((set) => set.topicId === topicId && set.status === 'active'),
      setChanges: [],
      pendingProposals: this.topicChanges.pendingForTopic(topicId),
      decidedProposals: this.topicChanges.decidedForTopic(topicId),
      dossier: this.memory.dossierView(topicId, this.feedback),
      agent: topicAgentOffers(tiles),
      archive: this.archiveBox(topic, tiles),
      openInDealtWith: openInDealtWith(tiles),
      prRollup: topicPrRollup(topicTiles, this.topicPrs(topicTiles).map(({ pr }) => pr)),
      section: topicSectionOf(sectionSource),
      memoryUpdating: this.catchUp.memoryUpdating(prKeys),
    };
  }

  /**
   * A scout's pseudo-topic, like the engine's ReadModels.scoutTopic: its
   * tiles (each with the scout part) and nothing a topic carries beyond
   * them, since nothing here is the user's work until they follow it.
   */
  private scoutTopic(scoutId: string): TopicDetail | null {
    this.scouts.settle();
    const topic = this.scouts.topic(scoutId);
    const listed = this.scouts.list().find((row) => row.id === scoutId);
    if (!topic || !listed || this.beforeFirstSync()) {
      return null;
    }
    const topicTiles = this.scouts.tilesOf(scoutId);
    const keys = topicTiles.flatMap((tile) => tile.members.map((member) => member.prKey));
    const baseRepo = labelBaseRepo(keys, this.repoSettings);
    const orgs = viewerOrgs(this.data.viewerTeams);
    const tiles = topicTiles
      .map((tile) => {
        const view = this.tileView(tile, tileRepoLabels(tile.members.map((member) => member.prKey), baseRepo, orgs));
        const scout = this.scouts.tileScout(tile);
        if (!scout) {
          return view;
        }
        // Like the engine: an unseen find never sits collapsed in Dealt with.
        const group = scout.unseen && view.group === 'dealt_with' ? 'open' : view.group;
        return { ...view, scout, group };
      })
      .sort(compareTileViews);
    return {
      topic,
      driver: null,
      placement: null,
      repoLine: null,
      tiles,
      yourMoves: [],
      groupYourMoves: yourMovesByGroup([]),
      sets: [],
      setChanges: [],
      pendingProposals: [],
      decidedProposals: [],
      dossier: null,
      agent: topicAgentOffers([]),
      archive: null,
      openInDealtWith: [],
      prRollup: topicPrRollup(topicTiles, this.topicPrs(topicTiles).map(({ pr }) => pr)),
      section: 'other_topics',
      memoryUpdating: false,
      scout: listed,
    };
  }

  /** Like the engine's, simpler: samples keep no join times or events, so "ready" means every tile is done, no tracked PR is open (pulled-in layers aside, like the gate) and it would go in a day. */
  private archiveBox(topic: Topic, tiles: TileView[]): TopicArchiveBox | null {
    if (topic.status === 'retired') {
      const until = archiveEndsAt(topic, null);
      return until !== null && topic.retiredAt !== null ? { state: 'archived', at: topic.retiredAt, until } : null;
    }
    const nothingLeft =
      topic.status === 'active' &&
      tiles.length > 0 &&
      tiles.every((view) => view.state.kind === 'done') &&
      tiles.every((view) => view.prs.every((pr) => pr.state !== 'OPEN' || pr.provenance.kind === 'pulled_in'));
    return nothingLeft ? { state: 'ready', at: new Date(this.now().getTime() + 24 * 3_600_000).toISOString() } : null;
  }

  /** Same matcher as the engine, over the sample topics the sidebar lists. */
  async search(query: string, scope?: ListScope): Promise<SearchResult> {
    const prs = this.prsByKey();
    const searchable = (tiles: Tile[]) =>
      tiles.map((tile) => ({
        tileId: tile.id,
        prs: tile.members.flatMap((member) => {
          const pr = prs.get(member.prKey);
          return pr ? [{ key: pr.key, title: pr.title, author: pr.author, headRef: pr.headRef }] : [];
        }),
      }));
    const topics: SearchableTopic[] = this.listedTopics(scope).map((topic) => ({ topicId: topic.id, name: topic.name, area: topic.area, tiles: searchable(this.tilesOfTopic(topic.id)) }));
    // Like the engine: the scouts' tiles too when asked (MCP search_prs), each under its scout's name.
    if (scope?.withScouts) {
      this.scouts.settle();
      for (const scout of this.scouts.list()) {
        topics.push({ topicId: scout.topicId, name: scout.name, area: null, tiles: searchable(this.scouts.tilesOf(scout.id)) });
      }
    }
    return searchTopics(topics, query);
  }

  /** The sample threads with their GitHub unread flag as the fake queue left it. */
  private threadsOnGitHub(): NotificationThread[] {
    return sampleThreads(this.data, this.now()).map((thread) => this.writes.onGitHub(thread));
  }

  async debugNotifications(limit: number): Promise<NotificationDebugRow[]> {
    this.writes.settle();
    const actions = this.writes.index();
    const decisions = pingDecisionsByThread(this.pingDecisions);
    return this.threadsOnGitHub()
      .slice(0, limit)
      .map((thread) => {
        const key = threadPrKey(thread);
        return {
          thread,
          prKey: key,
          landing: this.landingOf(key),
          recentEvents: key === null ? [] : debugEventLines(this.eventsOf(key)),
          ...actionTrail(actions, thread.id, key),
          pingDecisions: decisions.get(thread.id) ?? [],
          // The sample holds nothing back: its tiles show GitHub's unread state as the fake queue left it.
          unreadHold: null,
          unreadHoldText: null,
        };
      });
  }

  async handledQuietly(): Promise<QuietReadView[]> {
    this.writes.settle();
    const since = new Date(this.now().getTime() - HANDLED_QUIETLY_DAYS * 24 * 3600_000).toISOString();
    return this.writes
      .recent(1000)
      .filter((entry) => entry.origin === 'quiet' && entry.action === 'mark_read' && entry.outcome === 'github' && entry.prKey !== null && entry.at > since)
      .map((entry) => {
        const key = entry.prKey as PrKey;
        const ref = parsePrKey(key);
        return {
          id: entry.id,
          at: entry.at,
          threadId: entry.threadId,
          prKey: key,
          repo: ref.repo,
          number: ref.number,
          title: this.data.prs.find((pr) => pr.key === key)?.title ?? key,
          reason: quietReasonFromDetail(entry.detail),
          bots: actorsFromQuietDetail(entry.detail),
          landing: this.landingOf(key),
        };
      });
  }

  async actionLog(limit: number): Promise<ActionLogEntry[]> {
    this.writes.settle();
    return this.writes.recent(limit);
  }

  async githubWrites(): Promise<GitHubWritesStatus> {
    this.writes.settle();
    this.scouts.settle();
    return this.writes.status();
  }

  async setGitHubWrites(enabled: boolean): Promise<GitHubWritesChange> {
    this.writes.settle();
    return { ...this.writes.set(enabled), status: this.writes.status() };
  }

  async sendPendingWrites(): Promise<PendingWritesResult> {
    await this.writes.delay();
    this.writes.settle();
    return this.writes.sendPending();
  }

  async discardPendingWrites(): Promise<PendingWritesResult> {
    this.writes.settle();
    return this.writes.discardPending();
  }

  /** A PR's sample events, newest first, with their display state. */
  private eventViewsOf(prKey: PrKey): EventView[] {
    return this.eventsOf(prKey)
      .toSorted((a, b) => b.at.localeCompare(a.at))
      .map(eventView);
  }

  /**
   * Like the engine's unseenIdsThrough: the sample's events in the order
   * they were added stand in for the event log; a PR only a scout holds adds
   * its update time, like the engine.
   */
  private unseenIdsThrough(prKey: PrKey, seq: number): string[] {
    const ids = this.eventsOf(prKey)
      .slice(0, seq)
      .filter((event) => event.seenAt === null)
      .map((event) => event.id);
    const scouted = this.scouts.pr(prKey);
    return scouted ? [...ids, `updated:${scouted.updatedAt}`] : ids;
  }

  /** Like the engine's seenThroughNow, over the sample. */
  private seenThroughOf(prKey: PrKey): string {
    const seq = this.eventsOf(prKey).length;
    return seenThroughToken(seq, this.unseenIdsThrough(prKey, seq));
  }

  private unsortedTopicIdOf(prKey: PrKey): string | null {
    const tile = this.data.tiles.find((candidate) => candidate.topicId === UNSORTED_TOPIC_ID && candidate.members.some((member) => member.prKey === prKey));
    return tile ? UNSORTED_TOPIC_ID : null;
  }

  async getPr(prKey: PrKey): Promise<PrDetail | null> {
    this.scouts.settle();
    const pr = this.data.prs.find((candidate) => candidate.key === prKey) ?? this.scouts.pr(prKey);
    if (!pr) {
      return null;
    }
    // Tracked: in a tile of the main sample (the inbox, found by the sync, or followed), as the engine's pr_found or thread.
    const tracked = this.data.tiles.some((tile) => tile.members.some((member) => member.prKey === prKey && isTracked(member.provenance)));
    const scoutedView = this.scouts.view(prKey, pr.updatedAt, tracked);
    const scouted = scoutedView ? { scouted: scoutedView } : {};
    const events = this.eventViewsOf(prKey);
    const news = whatsNew(pr, this.eventsOf(prKey), this.viewer());
    return {
      pr: prPaneView(pr),
      status: prStatus(pr),
      fetchedAt: this.fetchedAtOf(prKey),
      activity: activityList(events, this.viewer(), news?.anchor.at ?? null, pr, this.prThreads().get(prKey) ?? null),
      whatsNew: news,
      glance: shownGlance(pr, this.glanceOf(prKey)),
      glanceStale: this.isGlanceStale(prKey),
      glanceBehindDossier: false,
      glanceGap: this.glanceGapOf(prKey),
      glanceState: this.glanceStateOfPr(prKey),
      glanceRefreshBlock: this.glanceRefreshBlockOfPr(prKey),
      memoryUpdating: this.catchUp.memoryUpdating(this.topicPrKeys(this.data.membership.get(prKey) ?? '')),
      userState: this.data.userStates.find((state) => state.prKey === prKey) ?? null,
      viewerApproval: viewerApproval(pr, this.data.userStates.find((state) => state.prKey === prKey) ?? null, this.viewer().login),
      viewerReview: viewerReviewStand(pr, this.viewer()),
      agentApprovers: agentOnlyApprovers(standingApprovals(pr)),
      agentDecline: agentDeclineView(pr),
      agentVerdict: agentVerdictView(pr),
      botFindings: botFindings(pr),
      // Unsorted keeps no membership (like the engine's), so its tile says where the PR is; a scouted PR shows in its scout's pseudo-topic.
      topicId: this.data.membership.get(prKey) ?? this.unsortedTopicIdOf(prKey) ?? this.scouts.topicIdOf(prKey),
      tileIds: [...this.data.tiles.filter((tile) => tile.members.some((member) => member.prKey === prKey)).map((tile) => tile.id), ...this.scouts.tileIdsOf(prKey)],
      facts: this.memory.prFacts(prKey),
      waitingThreads: waitingThreads(pr, this.viewer()),
      notes: this.prNotes.viewFor(prKey),
      // The sample has no event log: a PR's events in the order they were added stand in for it.
      seenThrough: this.seenThroughOf(prKey),
      unread: unreadSinceLooked(this.eventsOf(prKey), pr),
      ownership: this.ownershipOf(pr),
      openThreads: viewerOpenThreads(pr, this.data.viewer),
      ...scouted,
    };
  }

  /** Like the engine: the sample CODEOWNERS of the PR's repo, null for a repo without one. */
  private ownershipOf(pr: FullPr): ReviewOwnership | null {
    const text = this.data.codeOwners.get(pr.ref.repo);
    return text === undefined ? null : reviewOwnership(parseCodeowners(text), pr, this.viewer());
  }

  async listPrEvents(prKey: PrKey): Promise<EventView[]> {
    return this.eventViewsOf(prKey);
  }

  // -------------------------------------------------------------------------
  // EngineService: actions
  // -------------------------------------------------------------------------

  /** Puts the viewer's review on the sample PR with its derived event (seen), like the PR refetched after a review. */
  private addViewerReview(index: number, state: 'APPROVED' | 'COMMENTED', body: string, at: string): void {
    const pr = this.data.prs[index]!;
    const id = `local-review-${this.newId()}`;
    const review = { id, author: this.data.viewer, state, body, submittedAt: at, commitOid: pr.headOid, url: `${pr.url}#pullrequestreview-${id}` };
    const changed = withReview(pr, review);
    this.data.prs[index] = changed;
    const event = derivedEvent(changed, this.viewer(), this.data.userStates.find((entry) => entry.prKey === pr.key) ?? null, id, at);
    if (event) {
      this.data.events.push(event);
    }
  }

  /**
   * Like PrActions.approve, in memory: refused for a PR that is not open, then
   * for a moved head, then while locked. The approval lands as an APPROVED
   * review by the viewer on the head (with the note as its body), so the
   * review state, "You approved", the activity line and the viewer's
   * approval agree, like after the engine's refetch. Nothing leaves the process.
   */
  async approve(prKey: PrKey, headOid: string, body = ''): Promise<ActionResult> {
    const index = this.data.prs.findIndex((candidate) => candidate.key === prKey && candidate.state === 'OPEN');
    const pr = this.data.prs[index];
    if (!pr) {
      return fail(`${prKey} is not an open PR in the sample`);
    }
    if (pr.headOid !== headOid) {
      return fail(NEW_COMMITS_SINCE_LOOKED);
    }
    if (!this.writes.isEnabled()) {
      this.writes.record({ action: 'approve', origin: 'tile', outcome: 'skipped', prKey, detail: 'GitHub writes are off' });
      return fail('GitHub writes are off (lock in the footer): nothing was approved');
    }
    const failure = await this.writes.reach('approve', `POST repos/${pr.ref.repo}/pulls/${pr.ref.number}/reviews`, { action: 'approve', origin: 'tile', prKey });
    if (failure !== null) {
      return fail(`Approve failed: ${failure}`);
    }
    this.writes.record({ action: 'approve', origin: 'tile', outcome: 'github', prKey, detail: 'sample data: nothing left the process' });
    const at = this.timestamp();
    const state = this.userStateOf(prKey);
    state.approvedAt = at;
    state.approvedCommitOid = pr.headOid;
    // Like the engine: approving answers the ping, so the PR is marked read through the queue first.
    const marked = this.markPrsRead([prKey], [prKey], 'tile', null, [], null, { kind: 'approved' });
    this.addViewerReview(index, 'APPROVED', body, at);
    return { ...ok(`fake: approved ${prKey} locally, nothing sent to GitHub`), settleToken: marked.token };
  }

  /**
   * Like PrActions.commentReview, in memory: the head check, then the PR's
   * events seen, like after an approval, and a COMMENTED review by the viewer
   * on the head with its event, like the refetched PR. Nothing leaves the process.
   */
  async commentReview(prKey: PrKey, headOid: string, body: string): Promise<ActionResult> {
    const index = this.data.prs.findIndex((candidate) => candidate.key === prKey && candidate.state === 'OPEN');
    const pr = this.data.prs[index];
    if (!pr) {
      return fail(`${prKey} is not an open PR in the sample`);
    }
    if (body.trim() === '') {
      return fail('A comment review needs a note');
    }
    if (pr.headOid !== headOid) {
      return fail(NEW_COMMITS_SINCE_LOOKED);
    }
    if (!this.writes.isEnabled()) {
      this.writes.record({ action: 'comment_review', origin: 'tile', outcome: 'skipped', prKey, detail: 'GitHub writes are off' });
      return fail('GitHub writes are off (lock in the footer): nothing was posted');
    }
    const failure = await this.writes.reach('comment_review', `POST repos/${pr.ref.repo}/pulls/${pr.ref.number}/reviews`, { action: 'comment_review', origin: 'tile', prKey });
    if (failure !== null) {
      return fail(`Comment review failed: ${failure}`);
    }
    this.writes.record({ action: 'comment_review', origin: 'tile', outcome: 'github', prKey, detail: 'sample data: nothing left the process' });
    const at = this.timestamp();
    const marked = this.markPrsRead([prKey], [prKey], 'tile', null, [], null, { kind: 'approved' });
    this.addViewerReview(index, 'COMMENTED', body, at);
    return { ...ok(`fake: comment review kept locally on ${prKey}, nothing sent to GitHub`), settleToken: marked.token };
  }

  /** Like the engine's approveMany: each PR through the fake approve, reported per PR, no undo. */
  async approveMany(prs: ApprovePrRequest[], from: AgentActionFrom): Promise<BatchApproveResult> {
    if (prs.length === 0) {
      return { ok: false, message: 'No PRs to approve', undoToken: null, results: [] };
    }
    const results: PrApproveResult[] = [];
    // Checked up front against the current sample, like the engine; a stack layer waits for the covered layers below it.
    const holding = new Map(prs.map(({ prKey }) => [prKey, this.tilesHolding(prKey).map((tile) => this.tileView(tile))]));
    for (const { prKey, headOid } of prs) {
      const views = holding.get(prKey) ?? [];
      const refusal = agentApproveRefusal(prKey, views, from) ?? agentApproveSkip(prKey, views, from, results);
      if (refusal !== null) {
        results.push({ prKey, ok: false, message: refusal });
        continue;
      }
      const result = await this.approve(prKey, headOid);
      results.push({ prKey, ok: result.ok, message: result.message });
    }
    return { ...approvalsSummary(results), undoToken: null, results };
  }

  /**
   * Like PrActions.removeTeamRequest, in memory: the team leaves the PR's
   * requested teams, the sample thread is unsubscribed (logged only) and the
   * PR is marked done through the fake queue. Nothing leaves the process.
   */
  async removeTeamRequest(prKey: PrKey, team: string): Promise<ActionResult> {
    const index = this.data.prs.findIndex((candidate) => candidate.key === prKey && candidate.state === 'OPEN');
    const pr = this.data.prs[index];
    if (!pr) {
      return fail(`${prKey} is not an open PR in the sample`);
    }
    if (!ownTeamRequests(pr, this.viewer()).includes(team)) {
      return fail(`${team} has no pending review request of your team on ${prKey}`);
    }
    const slug = teamSlug(team);
    if (!this.writes.isEnabled()) {
      this.writes.record({ action: 'remove_team_request', origin: 'detail', outcome: 'skipped', prKey, detail: `team ${slug}: GitHub writes are off` });
      return fail('GitHub writes are off (lock in the footer): nothing was removed');
    }
    await this.writes.delay();
    this.writes.record({ action: 'remove_team_request', origin: 'detail', outcome: 'github', prKey, detail: `team ${slug}` });
    this.data.prs[index] = { ...pr, reviewerTeams: pr.reviewerTeams.filter((candidate) => candidate !== team) };
    const thread = this.threadsOnGitHub().find((candidate) => threadPrKey(candidate) === prKey);
    let unsubscribed = 'no notification thread known, so not unsubscribed';
    if (thread) {
      this.writes.record({ action: 'unsubscribe', origin: 'detail', outcome: 'github', prKey, threadId: thread.id, detail: 'sample data: nothing left the process' });
      unsubscribed = 'unsubscribed';
    }
    const marked = this.markPrsRead([prKey], [prKey], 'detail', this.tilesHolding(prKey)[0]?.id ?? null);
    const removed = ok(`Removed ${slug}'s review request, ${unsubscribed}`);
    return { ...removed, settleToken: marked.token };
  }

  /**
   * A read of the sample through core's read planner, like the engine's
   * `readLocally`: the cause says which events turn seen (up to which
   * cutoff) and whether the scope's handle keys turn handled. Returns what
   * changed, for undo and for parking a locked batch.
   */
  private readSample(scope: ReadScope, cause: ReadCause): FakeLocalChange {
    const userStates = new Map(scope.prKeys.map((key) => [key, this.data.userStates.find((state) => state.prKey === key) ?? null]));
    const plan = planRead({ scope, cause, events: this.eventsByKey(scope.prKeys), userStates, at: this.timestamp() });
    const seen = new Set(plan.change.eventIds);
    for (const event of this.data.events.filter((candidate) => seen.has(candidate.id))) {
      event.seenAt = plan.seenAt;
    }
    for (const key of plan.change.handledKeys) {
      this.userStateOf(key).handledAt = plan.handledAt;
    }
    return { eventIds: plan.change.eventIds, handledPrKeys: plan.change.handledKeys };
  }

  private revertLocal(eventIds: string[], handledPrKeys: PrKey[]): void {
    for (const event of this.data.events.filter((candidate) => eventIds.includes(candidate.id))) {
      event.seenAt = null;
    }
    for (const prKey of handledPrKeys) {
      this.userStateOf(prKey).handledAt = null;
    }
  }

  /** Same as the engine: the first PR's title, "(+N)" for the rest. */
  private pendingTitle(prKeys: PrKey[], threadId: string | null): string {
    const pr = this.data.prs.find((candidate) => candidate.key === prKeys[0]);
    if (pr) {
      return prKeys.length > 1 ? `${pr.title} (+${prKeys.length - 1})` : pr.title;
    }
    const thread = this.threadsOnGitHub().find((candidate) => candidate.id === threadId);
    return thread?.title ?? 'notification';
  }

  private markPrsRead(
    prKeys: PrKey[],
    handleKeys: PrKey[],
    origin: 'tile' | 'detail' | 'debug' | 'agent',
    tileId: string | null,
    extraThreads: NotificationThread[] = [],
    subscription: FakeSubscription | null = null,
    cause: ReadCause = { kind: 'button' },
  ): FakeReadBatch {
    // Read the GitHub flags before the events change: the fake derives a thread's first flag from them.
    const githubThreads = this.threadsOnGitHub();
    const threads = [...githubThreads.filter((thread) => prKeys.includes(threadPrKey(thread) ?? '')), ...extraThreads]
      .filter((thread) => thread.unread)
      .map((thread) => ({ id: thread.id, prKey: threadPrKey(thread) }));
    const writesOn = this.writes.isEnabled();
    // Like ReadMarker: locked with something unread on GitHub, nothing changes until the write goes out.
    const changeHere = writesOn || threads.length === 0;
    const local = changeHere ? this.readSample({ prKeys, handleKeys }, cause) : { eventIds: [], handledPrKeys: [] };
    const batch: MarkReadBatch = {
      token: `undo-${this.newId()}`,
      batchId: `fake-batch-${this.newId()}`,
      eventIds: local.eventIds,
      handledPrKeys: local.handledPrKeys,
      queuedAt: this.now().getTime(),
    };
    this.batches.push(batch);
    this.writes.queued({ ...batch, origin, tileId, threads, prKeys, handleKeys, local, writesOn, subscription });
    return { token: batch.token, writesOn, threadIds: threads.map((thread) => thread.id), subscription };
  }

  /** The engine's toast for a mark-read: "Marked read", or pending while writes are locked. */
  private markedRead(batch: FakeReadBatch, base = 'Marked read'): ActionResult {
    return ok(readMessage(base, batch), batch.token);
  }

  async markRead(tileId: string): Promise<ActionResult> {
    const tile = this.findTile(tileId);
    if (!tile) {
      return fail(`no tile ${tileId}`);
    }
    const keys = tile.members.map((member) => member.prKey);
    const pinged = tile.members.filter((member) => member.provenance.kind !== 'pulled_in').map((member) => member.prKey);
    return this.markedRead(this.markPrsRead(keys, pinged, 'tile', tileId));
  }

  /** Like TileActions.markTilesRead: every tile's read in one batch, one undo token. */
  async markTilesRead(tileIds: string[], _from: AgentActionFrom): Promise<ActionResult> {
    const tiles: Tile[] = [];
    for (const tileId of tileIds) {
      const tile = this.findTile(tileId);
      if (!tile) {
        return fail(`no tile ${tileId}`);
      }
      tiles.push(tile);
    }
    if (tiles.length === 0) {
      return fail('no tiles to mark read');
    }
    // Checked against the current sample like the engine: tiles no longer backed are skipped and named.
    const skipped: string[] = [];
    const backed: Tile[] = [];
    for (const tile of tiles) {
      const refusal = agentMarkReadRefusal(this.tileView(tile));
      if (refusal === null) {
        backed.push(tile);
      } else {
        skipped.push(`${tile.title}: ${refusal}`);
      }
    }
    if (backed.length === 0) {
      return fail(`Nothing marked read; skipped ${skipped.join('; ')}`);
    }
    const scope = tilesReadScope(backed);
    const batch = this.markPrsRead(scope.prKeys, scope.handleKeys, 'tile', backed.length === 1 ? (backed[0]?.id ?? null) : null);
    const result = this.markedRead(batch, backed.length === 1 ? 'Marked read' : `Marked ${backed.length} tiles read`);
    return skipped.length === 0 ? result : { ...result, message: `${result.message}; skipped ${skipped.join('; ')}` };
  }

  /** Like TileActions.markPrRead: one PR of the tile, handled unless it is a pulled-in layer. */
  async markPrRead(tileId: string, prKey: PrKey): Promise<ActionResult> {
    const tile = this.findTile(tileId);
    if (!tile) {
      return fail(`no tile ${tileId}`);
    }
    const member = tile.members.find((candidate) => candidate.prKey === prKey);
    if (!member) {
      return fail(`${prKey} is not in tile ${tileId}`);
    }
    return this.markedRead(this.markPrsRead([prKey], member.provenance.kind === 'pulled_in' ? [] : [prKey], 'detail', tileId));
  }

  private tilesHolding(prKey: PrKey): Tile[] {
    return this.data.tiles.filter((tile) => tile.members.some((member) => member.prKey === prKey));
  }

  async markThreadRead(threadId: string): Promise<ActionResult> {
    const thread = this.threadsOnGitHub().find((candidate) => candidate.id === threadId);
    if (!thread) {
      return fail(`no notification thread ${threadId}`);
    }
    const key = threadPrKey(thread);
    if (key !== null && this.data.prs.some((pr) => pr.key === key)) {
      return this.markedRead(this.markPrsRead([key], [key], 'debug', this.tilesHolding(key)[0]?.id ?? null));
    }
    return this.markedRead(this.markPrsRead([], [], 'debug', null, [thread]));
  }

  /**
   * Like OpenedReads.markOpened, in memory: when a mark-read of that PR would
   * leave it done, the PR is marked read like the pane's Mark read (its own
   * batch and undo token), unless nothing would change.
   */
  async markOpenedRead(prKey: PrKey): Promise<OpenedReadResult> {
    this.writes.settle();
    if (!this.writes.isEnabled()) {
      return NOT_OPENED;
    }
    const check = openedReadCheck(this.openedReadInput(prKey));
    if (check.kind === 'skip') {
      return NOT_OPENED;
    }
    if (check.kind === 'handle' && !this.readChangesAnything(prKey)) {
      return NOT_OPENED;
    }
    const marked = this.markPrsRead([prKey], [prKey], 'detail', this.tilesHolding(prKey)[0]?.id ?? null);
    const batch = this.batches.find((candidate) => candidate.token === marked.token);
    const undoUntil = batch ? new Date(batch.queuedAt + UNDO_WINDOW_MS).toISOString() : null;
    return { marked: true, undoToken: marked.token, undoUntil };
  }

  /** Whether a read of the PR changes anything in the sample: unseen events, or not handled yet. */
  private readChangesAnything(prKey: PrKey): boolean {
    const scope = prReadScope(prKey, true);
    const userStates = new Map([[prKey, this.data.userStates.find((state) => state.prKey === prKey) ?? null]]);
    const plan = planRead({ scope, cause: { kind: 'opened' }, events: this.eventsByKey(scope.prKeys), userStates, at: this.timestamp() });
    return plan.change.eventIds.length > 0 || plan.change.handledKeys.length > 0;
  }

  async scoutIntroState(): Promise<ScoutIntroState> {
    return this.scoutIntro.state();
  }

  async draftScout(): Promise<ScoutDraftResult> {
    return this.scoutIntro.draft();
  }

  async checkScout(request: ScoutCheckRequest): Promise<ScoutCheckResult> {
    return this.scoutIntro.check(request);
  }

  async refineScout(request: ScoutRefineRequest): Promise<ScoutRefineResult> {
    return this.scoutIntro.refine(request);
  }

  async turnOnScout(request: ScoutTurnOnRequest): Promise<ActionResult> {
    return this.scoutIntro.turnOn(request);
  }

  async dismissScoutIntro(): Promise<ActionResult> {
    return this.scoutIntro.dismiss();
  }

  async listScouts(): Promise<ScoutListItem[]> {
    if (this.beforeFirstSync()) {
      return [];
    }
    this.scouts.settle();
    return this.scouts.list();
  }

  async followScouted(prKey: PrKey, from: 'tile' | 'detail'): Promise<ActionResult> {
    this.scouts.settle();
    return this.scouts.follow(prKey, from);
  }

  async dismissScouted(prKey: PrKey, reason: string | null): Promise<ActionResult> {
    return this.scouts.dismiss(prKey, reason);
  }

  async markScoutedSeen(prKey: PrKey): Promise<ActionResult> {
    return this.scouts.markSeen(prKey);
  }

  async undo(undoToken: string | null): Promise<ActionResult> {
    if (undoToken !== null && this.scouts.isUndo(undoToken)) {
      return this.scouts.undo(undoToken);
    }
    const memoryUndo = undoToken ? this.memoryUndos.get(undoToken) : undefined;
    if (undoToken && memoryUndo) {
      this.memoryUndos.delete(undoToken);
      if (memoryUndo.until <= this.now().getTime()) {
        return fail('undo window closed');
      }
      memoryUndo.undo();
      return ok('Undone');
    }
    const index = undoToken ? this.batches.findIndex((batch) => batch.token === undoToken) : this.batches.length - 1;
    const batch = this.batches[index];
    if (!batch) {
      return fail('Nothing to undo: already sent to GitHub');
    }
    this.batches.splice(index, 1);
    if (this.now().getTime() - batch.queuedAt > UNDO_WINDOW_MS) {
      return fail('Nothing to undo: already sent to GitHub');
    }
    this.writes.undone(batch.token);
    this.revertLocal(batch.eventIds, batch.handledPrKeys);
    this.putBackSnoozes(batch.token);
    return ok('Undone');
  }

  private applySnoozeWrites(writes: SnoozeWrites): void {
    writes.remove.forEach((key) => this.snoozes.delete(key));
    writes.put.forEach((snooze) => this.snoozes.set(snooze.prKey, snooze));
  }

  /** Like TileActions: a mute's or unmute's undo puts the snoozes back as they were. */
  private putBackSnoozes(token: string): void {
    const entry = this.snoozeUndos.get(token);
    if (entry) {
      this.snoozeUndos.delete(token);
      this.applySnoozeWrites({ put: entry.restore, remove: entry.remove });
    }
  }

  /** The sample threads of these PRs, read or unread: what a mute unsubscribes from and an unmute subscribes to. */
  private sampleThreadsOf(keys: PrKey[]): { id: string; prKey: PrKey | null }[] {
    return this.threadsOnGitHub()
      .filter((thread) => keys.includes(threadPrKey(thread) ?? ''))
      .map((thread) => ({ id: thread.id, prKey: threadPrKey(thread) }));
  }

  /** Like TileActions.mute: the mute, a mark-read of the tile and the unsubscribe in one batch, one undo token. */
  private mute(tile: Tile): ActionResult {
    const writes = snoozeWrites(tile, { kind: 'start', condition: { kind: 'muted' }, at: this.timestamp() });
    if (writes.put.length === 0) {
      return fail(`nothing to mute in tile ${tile.id}`);
    }
    const keys = writes.put.map((snooze) => snooze.prKey);
    const before = keys.flatMap((key) => this.snoozes.get(key) ?? []);
    this.applySnoozeWrites(writes);
    const threads = this.sampleThreadsOf(keys);
    const subscription = threads.length > 0 ? { subscribed: false, threads } : null;
    const scope = tileReadScope(tile);
    const marked = this.markPrsRead(scope.prKeys, scope.handleKeys, 'tile', tile.id, [], subscription);
    this.snoozeUndos.set(marked.token, { remove: keys, restore: before });
    return ok(muteMessage(marked), marked.token);
  }

  async snooze(tileId: string, condition: SnoozeCondition): Promise<ActionResult> {
    const tile = this.findTile(tileId);
    if (!tile) {
      return fail(`no tile ${tileId}`);
    }
    if (condition.kind === 'muted') {
      return this.mute(tile);
    }
    this.applySnoozeWrites(snoozeWrites(tile, { kind: 'start', condition, at: this.timestamp() }));
    return ok('Snoozed');
  }

  /** Like TileActions.unsnooze: a tile id that no longer exists fails; an unmute subscribes again through the fake queue. */
  async unsnooze(tileId: string): Promise<ActionResult> {
    const tile = this.findTile(tileId);
    if (!tile) {
      return fail(`no tile ${tileId}`);
    }
    const snoozes = tile.members.flatMap((member) => this.snoozes.get(member.prKey) ?? []);
    this.applySnoozeWrites(snoozeWrites(tile, { kind: 'end' }));
    const mutedKeys = snoozes.filter((snooze) => snooze.condition.kind === 'muted').map((snooze) => snooze.prKey);
    if (mutedKeys.length === 0) {
      return ok('Unsnoozed');
    }
    const threads = this.sampleThreadsOf(mutedKeys);
    if (threads.length === 0) {
      return ok('Unmuted');
    }
    const marked = this.markPrsRead([], [], 'tile', tileId, [], { subscribed: true, threads });
    this.snoozeUndos.set(marked.token, { remove: [], restore: snoozes });
    return ok(unmuteMessage(marked), marked.token);
  }

  /** Agent actions fail with the headline while the agent is off, as the engine's do. */
  private refuseWithoutAgent(): void {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      throw new Error(agentOff);
    }
  }

  async draftAsk(prKey: PrKey, person: string, intent: string): Promise<{ body: string }> {
    this.refuseWithoutAgent();
    await this.writes.delay();
    const glance = this.data.glances.find((candidate) => candidate.prKey === prKey);
    const question = intent || 'could you say a bit more about this change?';
    const context = glance ? `\n\n${glance.forYou}` : '';
    return { body: `@${person} ${question}${context}` };
  }

  /**
   * Canned review notes, one per kind, naming the PR they are on; with a
   * gist, the user's words with a canned finish. An approve note starts with
   * the engine's rotating opener.
   */
  async draftReviewNote(prKey: PrKey, kind: ReviewNoteKind, gist = ''): Promise<{ body: string }> {
    this.refuseWithoutAgent();
    await this.writes.delay();
    const title = this.data.prs.find((candidate) => candidate.key === prKey)?.title ?? 'This change';
    if (kind === 'comment') {
      return { body: gist.trim() !== '' ? fromGist(gist) : `"${title}" has no test yet. One is worth adding before this merges.` };
    }
    this.lastApproveOpener = nextApproveOpener(this.lastApproveOpener);
    return { body: approveNoteBody(this.lastApproveOpener, gist.trim() !== '' ? fromGist(gist) : `A test for "${title}" can follow after merge.`) };
  }

  /** A canned reply: from the user's gist when given, else a stock answer that fits where the comment is. */
  async draftReply(prKey: PrKey, commentId: string, gist: string): Promise<{ body: string }> {
    this.refuseWithoutAgent();
    await this.writes.delay();
    const pr = this.data.prs.find((candidate) => candidate.key === prKey);
    const comment = pr ? findComment(pr, commentId) : null;
    if (!comment) {
      throw new Error(`no comment ${commentId} on ${prKey}`);
    }
    if (gist.trim() !== '') {
      return { body: fromGist(gist) };
    }
    if (comment.kind === 'review_comment') {
      return { body: 'Good catch. The next push covers it, with a test.' };
    }
    return { body: 'Yes, that is the plan. One cold hour after a lockfile change is fine, so no flag for now.' };
  }

  /**
   * Like PrActions.replyToComment, in memory: an inline comment gets the
   * reply in its thread, anything else a new PR comment that quotes it.
   * Nothing leaves the process.
   */
  async replyToComment(prKey: PrKey, commentId: string, body: string): Promise<ActionResult> {
    const index = this.data.prs.findIndex((candidate) => candidate.key === prKey);
    const pr = this.data.prs[index];
    const comment = pr ? findComment(pr, commentId) : null;
    if (!pr || !comment) {
      return fail(`No comment ${commentId} on ${prKey} in the sample`);
    }
    if (body.trim() === '') {
      return fail('Empty reply');
    }
    const detail = `reply to ${comment.author}'s comment ${comment.id}`;
    if (!this.writes.isEnabled()) {
      this.writes.record({ action: 'reply', origin: 'detail', outcome: 'skipped', prKey, detail: `${detail}: GitHub writes are off` });
      return fail('GitHub writes are off (lock in the footer): the reply was not sent');
    }
    const failure = await this.writes.reach('reply', `POST repos/${pr.ref.repo}/issues/${pr.ref.number}/comments`, { action: 'reply', origin: 'detail', prKey, detail });
    if (failure !== null) {
      return fail(`Reply failed: ${failure}`);
    }
    this.writes.record({ action: 'reply', origin: 'detail', outcome: 'github', prKey, detail: `${detail}: sample data, nothing left the process` });
    const target = replyTarget(comment);
    const base = { id: `local-reply-${this.newId()}`, author: this.data.viewer, createdAt: this.timestamp() };
    const reply: FullComment =
      target.kind === 'thread'
        ? { ...base, body, kind: 'review_comment', url: comment.url, path: comment.path, threadId: target.threadId }
        : { ...base, body: quotedReplyBody(comment, body), kind: 'comment', url: pr.url, path: null, threadId: null };
    const threads = pr.threads.map((thread) => (thread.id === reply.threadId ? { ...thread, comments: [...thread.comments, reply] } : thread));
    const updated: FullPr = { ...pr, comments: [...pr.comments, reply], threads };
    this.data.prs[index] = updated;
    // The real engine refetches the PR after a reply and the sync derives its event; here core derives it the same way.
    const event = derivedEvent(updated, this.viewer(), this.data.userStates.find((entry) => entry.prKey === prKey) ?? null, reply.id, reply.createdAt);
    if (event) {
      this.data.events.push(event);
    }
    return ok('fake: reply kept locally, nothing sent to GitHub');
  }

  /** Like PrActions.react, in memory: the comment or review shows the viewer's thumbs up. */
  async react(prKey: PrKey, commentId: string): Promise<ActionResult> {
    const index = this.data.prs.findIndex((candidate) => candidate.key === prKey);
    const pr = this.data.prs[index];
    if (!pr || !findReactable(pr, commentId)) {
      return fail(`No comment or review ${commentId} on ${prKey} in the sample`);
    }
    const detail = `thumbs up on ${commentId}`;
    if (!this.writes.isEnabled()) {
      this.writes.record({ action: 'reaction', origin: 'detail', outcome: 'skipped', prKey, detail: `${detail}: GitHub writes are off` });
      return fail('GitHub writes are off (lock in the footer): the reaction was not sent');
    }
    const failure = await this.writes.reach('react', 'POST graphql', { action: 'reaction', origin: 'detail', prKey, detail });
    if (failure !== null) {
      return fail(`Reaction failed: ${failure}`);
    }
    this.writes.record({ action: 'reaction', origin: 'detail', outcome: 'github', prKey, detail: `${detail}: sample data, nothing left the process` });
    this.data.prs[index] = withViewerReaction(pr, commentId);
    return ok('fake: thumbs up kept locally, nothing sent to GitHub');
  }

  /**
   * Like PrActions.sendComment, in memory: the comment lands on the sample PR
   * with its derived event (seen), like the refetched PR. Nothing leaves the process.
   */
  async sendComment(prKey: PrKey, body: string): Promise<ActionResult> {
    const index = this.data.prs.findIndex((candidate) => candidate.key === prKey);
    const pr = this.data.prs[index];
    if (!pr) {
      return fail(`${prKey} is not in the sample`);
    }
    if (body.trim() === '') {
      return fail('Empty comment');
    }
    if (!this.writes.isEnabled()) {
      this.writes.record({ action: 'comment', origin: 'tile', outcome: 'skipped', prKey, detail: 'GitHub writes are off' });
      return fail('GitHub writes are off (lock in the footer): the comment was not sent');
    }
    const failure = await this.writes.reach('comment', `POST repos/${pr.ref.repo}/issues/${pr.ref.number}/comments`, { action: 'comment', origin: 'tile', prKey });
    if (failure !== null) {
      return fail(`Comment failed: ${failure}`);
    }
    this.writes.record({ action: 'comment', origin: 'tile', outcome: 'github', prKey, detail: 'sample data: nothing left the process' });
    const at = this.timestamp();
    const id = `local-comment-${this.newId()}`;
    const changed = withComment(pr, { id, author: this.data.viewer, body, createdAt: at, kind: 'comment', url: `${pr.url}#issuecomment-${id}`, path: null, threadId: null });
    this.data.prs[index] = changed;
    const event = derivedEvent(changed, this.viewer(), this.data.userStates.find((entry) => entry.prKey === prKey) ?? null, id, at);
    if (event) {
      this.data.events.push(event);
    }
    return ok('fake: comment kept locally, nothing sent to GitHub');
  }

  /** The PRs a correction is logged about, like FeedbackActions.aboutKeys. */
  private feedbackAbout(input: FeedbackInput, key: PrKey | null, tile: Tile): Array<PrKey | null> {
    if (input.kind === 'not_mine' && !key) {
      return tile.members.map((member) => member.prKey);
    }
    if (input.kind === 'wrong_topic' && key) {
      return this.tileFeedback.movesWith(tile, key);
    }
    return [key];
  }

  /** Like FeedbackActions.giveFeedback: logged, then applied to the sample tiles the way the next tile build would show it. */
  async giveFeedback(input: FeedbackInput): Promise<ActionResult> {
    const tile = this.findTile(input.tileId);
    if (!tile) {
      return fail(`no tile ${input.tileId}`);
    }
    const key = input.prKey ?? (tile.members.length === 1 ? tile.members[0]!.prKey : null);
    const setId = setIdFromTileId(tile.id);
    const shownIn = (key ? this.data.membership.get(key) : null) ?? tile.topicId;
    const topicId = shownIn === UNSORTED_TOPIC_ID ? null : shownIn;
    for (const about of this.feedbackAbout(input, key, tile)) {
      this.recordFeedback({ kind: input.kind, topicId, tileId: tile.id, prKey: about, setId, eventId: null, note: input.note });
    }
    if (input.kind === 'not_mine') {
      // Like the engine: a mark-read of the PR (or the whole tile) with undo.
      const keys = key ? [key] : tile.members.map((member) => member.prKey);
      return this.markedRead(this.markPrsRead(keys, keys, 'tile', tile.id), 'Noted: not yours, marked read');
    }
    if (input.kind === 'not_related') {
      if (!setId || !key) {
        return fail('"Not related" needs a set tile and the PR to drop');
      }
      this.tileFeedback.leaveSet(tile, key);
      return ok('Removed from the set');
    }
    if (!key) {
      return fail('"Wrong topic" needs the PR');
    }
    const keys = this.tileFeedback.movesWith(tile, key);
    if (input.targetTopicId === null) {
      this.tileFeedback.move(tile, keys, UNSORTED_TOPIC_ID);
      return ok('Will be re-sorted on the next sync');
    }
    if (!this.tileFeedback.move(tile, keys, input.targetTopicId)) {
      return fail(`no topic ${input.targetTopicId}`);
    }
    return ok('Moved');
  }

  async unmuteEvent(eventId: string): Promise<ActionResult> {
    const event = this.data.events.find((candidate) => candidate.id === eventId);
    if (!event) {
      return fail(`no event ${eventId}`);
    }
    const loudness = event.ruleLoudness === 'muted' ? 'quiet' : event.ruleLoudness;
    event.override = { loudness, reason: 'unmuted by the user', by: 'user' };
    const topicId = this.data.membership.get(event.prKey) ?? null;
    this.recordFeedback({ kind: 'unmute', topicId, tileId: null, prKey: event.prKey, setId: null, eventId, note: '' });
    return ok('Unmuted');
  }

  async getTopicChat(topicId: string): Promise<ChatMessage[]> {
    return this.chats.get(topicChatId(topicId)) ?? [];
  }

  /**
   * Like the engine's topic chat: stored under "topic:<id>", a canned
   * answer. A message that sounds lasting comes back as a lasting point;
   * Unsorted's goes nowhere topic-wise.
   */
  async topicChat(topicId: string, message: string): Promise<ChatReply> {
    this.refuseWithoutAgent();
    // Like the engine: Unsorted and a scout's section are topic-less, so a point there goes nowhere topic-wise.
    const isUnsorted = topicId === UNSORTED_TOPIC_ID || scoutIdOfTopic(topicId) !== null;
    if (!isUnsorted && !this.data.topics.some((topic) => topic.id === topicId)) {
      throw new Error(`no topic ${topicId}`);
    }
    // Like the engine: the turn's two messages are stored together once the answer is back.
    await this.writes.delay();
    const chatId = topicChatId(topicId);
    const messages = this.chats.get(chatId) ?? [];
    this.chats.set(chatId, messages);
    const userMessage: ChatMessage = { id: this.newId(), tileId: chatId, topicId, role: 'user', text: message, createdAt: this.timestamp() };
    const reply: ChatMessage = {
      id: this.newId(),
      tileId: chatId,
      topicId,
      role: 'agent',
      text: 'Noted. (The fake engine does not think; this is a canned reply.)',
      createdAt: this.timestamp(),
    };
    messages.push(userMessage, reply);
    if (!LASTING.test(message)) {
      return { message: reply, lastingPoint: null };
    }
    return { message: reply, lastingPoint: { topicId: isUnsorted ? null : topicId, text: message, sourceChatMessageId: userMessage.id } };
  }

  async decideTailoring(topicId: string, text: string, keep: boolean): Promise<ActionResult> {
    const topic = this.data.topics.find((candidate) => candidate.id === topicId);
    if (!topic) {
      return fail(`no topic ${topicId}`);
    }
    this.recordFeedback({ kind: keep ? 'tailoring_kept' : 'tailoring_once', topicId, tileId: null, prKey: null, setId: null, eventId: null, note: text });
    if (!keep) {
      return ok('Used just this once');
    }
    topic.tailoring = appendTailoring(topic.tailoring, text);
    topic.updatedAt = this.timestamp();
    return ok('Kept for this topic');
  }

  /** Like the engine's: one line out of the topic's tailoring, logged, with Undo. */
  async removeTailoringLine(topicId: string, line: string): Promise<ActionResult> {
    const topic = this.data.topics.find((candidate) => candidate.id === topicId);
    if (!topic) {
      return fail(`no topic ${topicId}`);
    }
    const tailoring = removeTailoringLine(topic.tailoring, line);
    if (tailoring === null) {
      return fail('That line is no longer kept for this topic.');
    }
    const before = topic.tailoring;
    topic.tailoring = tailoring;
    topic.updatedAt = this.timestamp();
    this.recordFeedback({ kind: 'tailoring_removed', topicId, tileId: null, prKey: null, setId: null, eventId: null, note: line.trim() });
    const token = this.memoryUndo(() => {
      topic.tailoring = before;
      topic.updatedAt = this.timestamp();
    });
    return ok('Removed. The agent stops applying it in this topic.', token);
  }

  async decideTopicProposal(proposalId: string, accept: boolean): Promise<ActionResult> {
    const result = this.topicChanges.decide(proposalId, accept);
    if (!result.ok || accept) {
      return result;
    }
    return ok(result.message, this.memoryUndo(() => this.topicChanges.reopen(proposalId)));
  }

  async proposeTopicChange(change: TopicChangeRequest, options: { client: string }): Promise<TopicChangeResult> {
    return this.topicChanges.propose(change, options.client);
  }

  async notePr(request: PrNoteRequest, options: { client: string }): Promise<PrNoteResult> {
    return this.prNotes.handle(request, options.client);
  }

  /** Whether a tile tracks the PR (not only a pulled-in layer), and the first such tile. */
  private trackingTile(prKey: PrKey): string | null {
    const tile = this.tilesHolding(prKey).find((candidate) => candidate.members.some((member) => member.prKey === prKey && member.provenance.kind !== 'pulled_in'));
    return tile?.id ?? null;
  }

  /** Like the engine's AgentMarkRead, over the sample: checked per PR, the marked ones as one batch with one undo token. */
  async markReadForAgent(request: AgentMarkReadRequest, options: { client: string }): Promise<AgentMarkReadResult> {
    const prs = [...new Map(request.prs.map((pr): [PrKey, AgentMarkReadPr] => [pr.prKey, pr])).values()];
    const result: AgentMarkReadResult = { marked: [], refused: [], skipped: [], writesLocked: false, undoUntil: null };
    let tileId: string | null = null;
    const waiting = this.writes.waitingPrKeys();
    for (const pr of prs) {
      const seenThrough = parseSeenThrough(pr.seenThrough);
      const seq = seenThrough?.seq ?? 0;
      // Like the engine's AgentMarkRead: a PR only a scout holds is marked seen here, nothing on GitHub.
      if (this.scouts.pr(pr.prKey)) {
        const scoutEvents = this.eventsOf(pr.prKey);
        const scoutCheck = agentMarkReadCheck({
          stored: true,
          tracked: true,
          seenThrough,
          unreadHashNow: unreadIdsHash(this.unseenIdsThrough(pr.prKey, seq)),
          newestSeq: scoutEvents.length,
          newer: scoutEvents.slice(seq),
          snapshotBehind: false,
          alreadyQueued: false,
          changesAnything: this.scouts.isUnseenKey(pr.prKey),
        });
        if (scoutCheck.kind === 'mark') {
          this.scouts.markSeen(pr.prKey);
          result.seenLocally = [...(result.seenLocally ?? []), pr.prKey];
        } else {
          result[scoutCheck.kind].push({ prKey: pr.prKey, reason: scoutCheck.reason });
        }
        continue;
      }
      const stored = this.data.prs.some((candidate) => candidate.key === pr.prKey);
      const events = this.eventsOf(pr.prKey);
      const tracking = this.trackingTile(pr.prKey);
      const check = agentMarkReadCheck({
        stored,
        tracked: tracking !== null,
        seenThrough,
        unreadHashNow: unreadIdsHash(this.unseenIdsThrough(pr.prKey, seq)),
        newestSeq: events.length,
        newer: events.slice(seq),
        // The sample has no fetch lag: its PRs, events and threads change together, so its snapshot is never behind.
        snapshotBehind: false,
        alreadyQueued: waiting.has(pr.prKey),
        changesAnything: stored && (this.prThreads().get(pr.prKey)?.unread === true || this.readChangesAnything(pr.prKey)),
      });
      if (check.kind === 'refused') {
        result.refused.push({ prKey: pr.prKey, reason: check.reason });
      } else if (check.kind === 'skipped') {
        result.skipped.push({ prKey: pr.prKey, reason: check.reason });
      } else {
        result.marked.push(pr.prKey);
        tileId = tracking;
      }
    }
    if (result.marked.length > 0) {
      const marked = this.markPrsRead(result.marked, result.marked, 'agent', result.marked.length === 1 ? tileId : null);
      const batch = this.batches.find((candidate) => candidate.token === marked.token);
      result.writesLocked = !marked.writesOn && marked.threadIds.length > 0;
      result.undoUntil = new Date((batch?.queuedAt ?? this.now().getTime()) + UNDO_WINDOW_MS).toISOString();
      this.agentReads.add(options.client, result, marked.token, result.undoUntil);
    }
    const outcome = result.marked.length > 0 ? 'queued' : (result.seenLocally?.length ?? 0) > 0 ? 'local' : 'skipped';
    this.writes.record({ action: 'agent_mark_read', origin: 'agent', outcome, detail: agentMarkReadLogDetail(options.client, result) });
    return result;
  }

  async clearPrNote(noteId: string): Promise<PrNoteResult> {
    return this.prNotes.clear(noteId, CLEARED_BY_USER);
  }

  async listPrNotes(prKeys: PrKey[]): Promise<PrNotesView[]> {
    return this.prNotes.viewsFor(prKeys);
  }

  /** Sample data has no data folder: the MCP server over sample data answers agent requests in memory instead. */
  startAgentRequests(): void {}

  stopAgentRequests(): void {}

  // Engine memory v2, backed by FakeMemory.

  async listFacts(query: FactQuery): Promise<FactView[]> {
    return this.memory.listFacts(query);
  }

  async listProposals(): Promise<PendingProposals> {
    if (this.beforeFirstSync()) {
      return { topics: [], rules: [] };
    }
    return { topics: this.topicChanges.pending(), rules: this.memory.pendingRuleProposals() };
  }

  async decideRuleProposal(proposalId: string, accept: boolean): Promise<ActionResult> {
    const result = this.memory.decideRuleProposal(proposalId, accept, this.data.topics);
    if (!result.ok || accept) {
      return result;
    }
    return ok(result.message, this.memoryUndo(() => this.memory.reopenRule(proposalId)));
  }

  async removeStandingRule(ruleId: string): Promise<ActionResult> {
    const removed = this.memory.removeRule(ruleId);
    if (!removed) {
      return fail('That rule is no longer in use.');
    }
    this.recordFeedback({ kind: 'rule_removed', topicId: null, tileId: null, prKey: null, setId: null, eventId: null, note: removed.text });
    return ok('Removed. The agent stops applying it from the next call on.', this.memoryUndo(removed.undo));
  }

  async archiveTopic(topicId: string): Promise<ActionResult> {
    const topic = this.data.topics.find((candidate) => candidate.id === topicId);
    if (!topic) {
      return fail(`no topic ${topicId}`);
    }
    if (this.archiveBox(topic, this.topicTileViews(topicId))?.state !== 'ready') {
      return fail('Something in this topic is still open or unread');
    }
    const at = this.timestamp();
    Object.assign(topic, { status: 'retired', retiredAt: at, updatedAt: at });
    return ok('Moved to the Archive');
  }

  /** Like the engine's: a menu value or null (automatic); the sample topic's role stays as it is. */
  async setTopicDriver(topicId: string, driver: string | null): Promise<ActionResult> {
    if (!this.data.topics.some((topic) => topic.id === topicId)) {
      return fail(`no topic ${topicId}`);
    }
    const refusal = driverPickRefusal(driver, this.viewer());
    if (refusal !== null) {
      return fail(refusal);
    }
    if (driver === null) {
      this.driverPicks.delete(topicId);
      return ok('Back to the automatic driver');
    }
    this.driverPicks.set(topicId, driver);
    return ok('Driver set');
  }

  async markTopicSeen(topicId: string): Promise<ActionResult> {
    if (!this.data.topics.some((topic) => topic.id === topicId)) {
      return fail(`no topic ${topicId}`);
    }
    this.memory.markTopicSeen(topicId);
    return ok('Marked seen');
  }

  private memoryUndo(undo: () => void): string {
    const token = `memory:${this.newId()}`;
    this.memoryUndos.set(token, { until: this.now().getTime() + UNDO_WINDOW_MS, undo });
    return token;
  }

  /** Feedback for a correction, and an undo that takes it back out. */
  private logCorrection(kind: FeedbackKind, topicId: string | null, prKey: PrKey | null, note: string): Feedback {
    this.recordFeedback({ kind, topicId, tileId: null, prKey, setId: null, eventId: null, note });
    return this.feedback[this.feedback.length - 1]!;
  }

  private dropFeedback(entry: Feedback): void {
    this.feedback.splice(this.feedback.indexOf(entry), 1);
  }

  /** Like MemoryActions.outdateGlance: feedback on the PR, and the glance reads stale until rewritten. */
  private outdateGlance(prKey: PrKey, reason: string): ActionResult {
    const glance = this.data.glances.find((candidate) => candidate.prKey === prKey);
    if (!glance) {
      return fail(`no glance for ${prKey}`);
    }
    this.outdatedGlances.add(glance);
    const entry = this.logCorrection('glance_outdated', this.data.membership.get(prKey) ?? null, prKey, reason);
    const token = this.memoryUndo(() => {
      this.outdatedGlances.delete(glance);
      this.dropFeedback(entry);
    });
    return ok('Marked out of date. The agent writes it again on your next look.', token);
  }

  /** Like MemoryActions.restoreLine: the line's corrections since the latest dossier version go. */
  async restoreMemoryLine(input: MemoryRestore): Promise<ActionResult> {
    const pending = this.memory.pendingCorrections(input, this.feedback);
    if (pending.length === 0) {
      return fail('Nothing to restore: the topic memory was already rewritten.');
    }
    for (const entry of pending) {
      this.dropFeedback(entry);
    }
    return ok('Restored. The next sync keeps that line.');
  }

  /** Same contract as the real engine: a fact changes now, a dossier line waits for the next update. Undoable. */
  async correctMemory(input: MemoryCorrection): Promise<ActionResult> {
    const kind = FAKE_FEEDBACK_KINDS[input.kind];
    const fixed = input.fixedText?.trim() ?? '';
    if (input.kind === 'fix' && fixed === '') {
      return fail('a fix needs the corrected line');
    }
    if (input.prKey) {
      return this.outdateGlance(input.prKey, input.text);
    }
    if (input.factId === null) {
      if (!this.data.topics.some((topic) => topic.id === input.topicId)) {
        return fail(`no topic ${input.topicId ?? ''}`);
      }
      if (input.relation && input.topicId) {
        this.memory.overrideRelation(input.topicId, input.relation);
      }
      let note = input.relation ? `${input.text} (it is actually: ${input.relation})` : input.text;
      if (input.kind === 'fix') {
        note = fixedClaimNote({ text: input.text, fixed });
      }
      const entry = this.logCorrection(kind, input.topicId, null, note);
      const token = this.memoryUndo(() => this.dropFeedback(entry));
      return ok(input.relation ? 'Moved. It stays there until something new happens in the topic.' : FAKE_LINE_MESSAGES[input.kind], token);
    }
    const fact = this.memory.findFact(input.factId);
    if (!fact || fact.invalidAt !== null) {
      return fail(`no fact ${input.factId}`);
    }
    const before = { ...fact };
    const prKey = fact.refs[0]?.prKey ?? null;
    if (input.kind === 'confirm') {
      fact.staleAt = null;
      fact.staleReason = null;
      fact.verifiedAt = this.timestamp();
      const entry = this.logCorrection(kind, fact.topicId, prKey, fact.text);
      return ok('Kept that fact', this.memoryUndo(() => {
        Object.assign(fact, before);
        this.dropFeedback(entry);
      }));
    }
    if (input.kind === 'fix') {
      const replacement = this.memory.replaceFact(fact, fixed, `f-fix-${this.newId()}`);
      const entry = this.logCorrection(kind, fact.topicId, prKey, fixedClaimNote({ text: fact.text, fixed }));
      return ok('Replaced that fact with the corrected one', this.memoryUndo(() => {
        Object.assign(fact, before);
        this.memory.closeFact(replacement.id, 'the user undid the fix');
        this.dropFeedback(entry);
      }));
    }
    this.memory.closeFact(fact.id, 'the user said it is wrong');
    const entry = this.logCorrection(kind, fact.topicId, prKey, fact.text);
    return ok('Forgot that fact', this.memoryUndo(() => {
      Object.assign(fact, before);
      this.dropFeedback(entry);
    }));
  }

  /**
   * Canned answers after a short wait, by the claim's state like the real
   * recheck: a fresh line holds, a stale or out-of-date one is fixed or
   * dropped (sampleRecheckAnswer). A glance recheck reads the glance's own
   * staleness. No agent, no cap.
   */
  async recheckMemory(request: MemoryRecheckRequest): Promise<MemoryRecheckResult> {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      return { status: 'unavailable', reason: 'failed', message: `The agent could not check it: ${agentOff}` };
    }
    await new Promise((resolve) => setTimeout(resolve, this.recheckDelayMs));
    await this.writes.delay();
    if (request.prKey) {
      return sampleRecheckAnswer(request.text, this.isGlanceStale(request.prKey) ? 'head_moved' : null, 'glance');
    }
    return sampleRecheckAnswer(request.text, this.memory.claimIssue(request), 'claim');
  }

  async getMemorySources(target: MemoryTarget): Promise<MemorySources | null> {
    return this.memory.sources(target);
  }

  async getInstructions(): Promise<InstructionsView> {
    return { ...this.instructions.view(), rules: this.memory.acceptedGlobalRules() };
  }

  async getInstructionsChat(): Promise<ChatMessage[]> {
    return this.instructions.chatHistory();
  }

  async instructionsChat(message: string): Promise<InstructionsChatReply> {
    this.refuseWithoutAgent();
    return this.instructions.chatMessage(message);
  }

  async proposeInstructions(sourceChatMessageId: number): Promise<InstructionsProposalReply> {
    return this.instructions.proposeFromId(sourceChatMessageId);
  }

  async saveInstructions(decision: InstructionsDecision): Promise<InstructionsSaveResult> {
    return this.instructions.save(decision);
  }

  // Lessons from the user's pushback, backed by FakeLessons. Never an agent call.

  async proposeInstructionsFromLesson(lessonId: number): Promise<InstructionsProposalReply> {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      return { reply: agentOff, proposal: null };
    }
    const lesson = this.lessons.find(lessonId);
    if (!lesson) {
      return { reply: 'This lesson was already decided or withdrawn.', proposal: null };
    }
    return { reply: 'Proposed.', proposal: this.instructions.proposalFromLesson(lesson) };
  }

  async getLesson(lessonId: number): Promise<LessonView | null> {
    return this.lessons.find(lessonId) ?? null;
  }

  async getLessons(topicId: string): Promise<LessonView[]> {
    return this.lessons.open(topicId);
  }

  async teachLesson(prKey: PrKey, note: string): Promise<TeachLessonResult> {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      return { lesson: null, reply: agentOff };
    }
    return this.lessons.teach(prKey, note);
  }

  /** "Remember in this topic": the line joins the topic's tailoring, like the engine's. */
  async keepLessonForTopic(lessonId: number): Promise<ActionResult> {
    const lesson = this.lessons.find(lessonId);
    if (!lesson) {
      return fail('This lesson was already decided or withdrawn.');
    }
    if (lesson.topicId === null) {
      return fail('Its PR is not in a topic yet. Use it across topics, or wait for the next sync to sort it.');
    }
    const kept = await this.decideTailoring(lesson.topicId, lessonTailoringLine(lesson.source, lesson.prNumber, lesson.text), true);
    if (!kept.ok) {
      return kept;
    }
    this.lessons.close(lessonId);
    return ok('Remembered in this topic');
  }

  async dismissLesson(lessonId: number): Promise<ActionResult> {
    if (!this.lessons.find(lessonId)) {
      return fail('This lesson was already decided or withdrawn.');
    }
    this.lessons.close(lessonId);
    return ok('Dismissed');
  }

  async getWorkContext(): Promise<WorkContextView> {
    return this.workContext.view();
  }

  sweepWorkContext(): Promise<WorkContextSweepResult> {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      return Promise.resolve({ ok: false, message: `Work context sweep skipped. ${agentOff}.`, version: null, stats: null });
    }
    return this.workContext.sweep();
  }

  async forgetWorkThread(input: WorkThreadForget): Promise<ActionResult> {
    const forgotten = this.workContext.forget(input);
    if (!forgotten) {
      return fail('That thread is gone; the digest changed meanwhile.');
    }
    return { ...forgotten.result, undoToken: this.memoryUndo(forgotten.undo) };
  }

  async restoreWorkThread(input: WorkThreadForget): Promise<ActionResult> {
    return this.workContext.restore(input);
  }

  async setSweepSkip(patterns: string[]): Promise<ActionResult> {
    return this.workContext.setSkip(patterns);
  }

  /** The fake has no daily schedule; Refresh is enough for UI work. */
  startWorkContextSchedule(): void {}

  stopWorkContextSchedule(): void {}

  /** The sample data has no stored data to rewrite. */
  startStorageJobs(): void {}

  async consolidate(): Promise<ConsolidationReport> {
    return this.memory.consolidate();
  }

  // -------------------------------------------------------------------------
  // EngineService: live poll (a new sample question every ~45s)
  // -------------------------------------------------------------------------

  async pollOnce(): Promise<PollCycle> {
    const ghOff = this.toolStatus.ghOff();
    if (ghOff !== null) {
      return { kind: 'blocked', reason: ghOff };
    }
    if (this.toolStatus.offline()) {
      // Like the engine's request failing: the poller backs off and says so.
      throw new Error(FAKE_OFFLINE_ERROR);
    }
    const cycle = this.live.poll();
    if (cycle.kind === 'done') {
      this.pingDecisions.push(...cycle.decisions);
    }
    return cycle;
  }

  /** The real scheduler and burst grouping over the fake poll. */
  startLivePoll(options: LivePollOptions): void {
    if (this.livePoller) {
      return;
    }
    this.notifyMac = options.onNotify;
    this.livePoller = new LivePoller(() => this.pollOnce(), systemTimers, options, this.pingDelivery, this.quota);
    this.livePoller.start();
  }

  stopLivePoll(): void {
    this.livePoller?.stop();
    this.livePoller = null;
  }

  async livePollStatus(): Promise<LivePollStatus> {
    // The renderer asks this every 5s from load: the sample catch-up starts once someone watches, so it can be seen.
    this.catchUp.seedOnce();
    const poll = this.livePoller?.currentStatus() ?? OFF_POLL_STATUS;
    return {
      ...poll,
      changeCount: poll.changeCount + this.cleanup.changeCount() + this.prNotes.changes() + this.agentReads.changes() + this.script.changes(),
      syncRunning: this.syncing !== null,
      nextAutoSyncAt: this.autoSync?.nextSyncAt() ?? null,
      nextAutoSyncIsBacklog: this.autoSync?.nextSyncIsBacklog() ?? false,
      catchUpChanges: this.catchUp.changes(),
      githubQuota: this.quota.view(poll.everySeconds),
      agentReads: this.agentReads.recent(),
    };
  }

  /** The real schedule over the fake sync, so the title bar shows a background sync like a normal one. */
  startAutoSync(options: AutoSyncOptions): void {
    if (this.autoSync) {
      return;
    }
    const target = {
      isSyncing: () => this.syncing !== null,
      holding: () => this.heldSync,
      pausedUntil: () => this.quota.backgroundPausedUntil(),
      sync: () => this.sync(),
    };
    this.autoSync = new AutoSyncSchedule(target, systemTimers, options, (line) => console.log(line));
    this.autoSync.start();
  }

  stopAutoSync(): void {
    this.autoSync?.stop();
    this.autoSync = null;
  }

  noteSuspend(): void {
    this.autoSync?.suspend();
  }

  noteWake(): void {
    this.autoSync?.wake();
  }

  async retryGlance(prKey: PrKey): Promise<ActionResult> {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      return fail(`Agent features are off: ${agentOff}`);
    }
    if (!this.data.prs.some((pr) => pr.key === prKey)) {
      return fail(`${prKey} is not synced yet.`);
    }
    return this.catchUp.retry(prKey);
  }

  /** The real engine's order over sample data: a stale sample glance looked at is rewritten by the fake catch-up. */
  async refreshGlanceOnLook(prKey: PrKey): Promise<GlanceLookResult> {
    if (this.toolStatus.agentOff() !== null) {
      return { outcome: 'blocked' };
    }
    if (!this.data.prs.some((pr) => pr.key === prKey)) {
      return { outcome: 'skipped' };
    }
    if (this.syncing !== null) {
      // Asked again once the fake sync ends, like the engine does.
      void this.syncing.catch(() => {}).then(() => this.refreshGlanceOnLook(prKey));
      return { outcome: 'deferred' };
    }
    if (!this.isGlanceStale(prKey)) {
      return { outcome: 'current' };
    }
    return { outcome: this.catchUp.refreshOnLook(prKey) };
  }

  /** Sample data never changes on GitHub; one poll cycle (debounced) keeps the flow the same as the real engine. */
  async refreshOnFocus(): Promise<void> {
    await this.livePoller?.runOnFocus();
  }

  /** The real refresh rules over sample data: a "read" only moves the PRs' fetch time; nothing changes on GitHub. */
  refreshNow(target: AgentRefreshTarget, options: AgentRefreshOptions): Promise<AgentRefreshResult> {
    return this.agentRefresher.refresh(target, options.client);
  }

  // -------------------------------------------------------------------------
  // Setup flow (canned, see FakeSetup)
  // -------------------------------------------------------------------------

  async setupStatus(): Promise<SetupStatus> {
    return this.setup.status();
  }

  async setupChecks(): Promise<SetupChecksView> {
    return this.toolStatus.setupChecks(await this.setup.checks());
  }

  async tools(): Promise<ToolsView> {
    return this.toolStatus.view();
  }

  /** Waits a moment like a real check, then finds the same simulated problems. */
  async checkTools(): Promise<ToolsView> {
    await new Promise((resolve) => setTimeout(resolve, this.checkDelayMs));
    return this.toolStatus.check();
  }

  async claudeAccounts(): Promise<ClaudeAccountsView> {
    return this.claudeAccountsStatus.view();
  }

  async refreshClaudeAccounts(): Promise<ClaudeAccountsView> {
    return this.claudeAccountsStatus.view();
  }

  async setPreferredClaudeAccount(id: string): Promise<ClaudeAccountsView> {
    return this.claudeAccountsStatus.setPreferred(id);
  }

  async setClaudeFallback(on: boolean): Promise<ClaudeAccountsView> {
    return this.claudeAccountsStatus.setFallback(on);
  }

  async mcpConnection(): Promise<McpConnectionView> {
    return this.mcp.view();
  }

  connectMcp(): Promise<ActionResult> {
    return this.mcp.connect();
  }

  async hideMcpConnect(): Promise<ActionResult> {
    return this.mcp.hide();
  }

  async startSetupSweep(): Promise<SetupSweepView> {
    return this.setup.startSweep();
  }

  async setupSweep(): Promise<SetupSweepView | null> {
    return this.setup.sweepView();
  }

  refineSetup(request: SetupRefineRequest): Promise<SetupRefineResult> {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      return Promise.resolve({ ok: false, message: `The agent could not change the draft: ${agentOff}`, draft: null, changedSections: [] });
    }
    return this.setup.refine(request);
  }

  checkSetupFit(request: SetupFitRequest): Promise<SetupFitResult> {
    const agentOff = this.toolStatus.agentOff();
    if (agentOff !== null) {
      return Promise.resolve({ ok: false, message: `The agent could not check the text: ${agentOff}`, notes: [] });
    }
    return this.setup.checkFit(request);
  }

  async acceptSetup(request: SetupAcceptRequest): Promise<SetupAcceptResult> {
    const result = await this.setup.accept(request);
    if (result.ok && request.interruptions !== null) {
      await this.setInterruptions(request.interruptions);
    }
    return result;
  }

  async skipSetup(): Promise<ActionResult> {
    return this.setup.skip();
  }

  async flushPendingWrites(): Promise<void> {
    // Nothing leaves the process; the fake queue only logs and flips sample flags.
    this.writes.flush();
    this.batches.length = 0;
  }

  async close(): Promise<void> {
    this.stopLivePoll();
    this.stopAutoSync();
  }
}
