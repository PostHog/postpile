// Small status chips used across panes: verdict, why it's here, PR status.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { ForWhom, Provenance, TilePendingWrite, TopicRelation, Verdict, WhyCode } from '@postpile/core';
import { pendingWriteTitle } from '../lib/guard.ts';
import { OPENED_READ_DELAY_MS, type DotCountdown } from '../lib/opened-read.ts';
import { RecentDots } from '../lib/recent-dots.ts';
import type { GlanceStateText } from '../lib/glance.ts';
import { staleVerdictTitle, staleWord } from '../lib/staleness.ts';
import type { EventGlyph } from '../lib/events.ts';
import type { StateWord } from '../lib/pr.ts';
import { relationLabel } from '../lib/sidebar.ts';
import { type StackPlace, stackPlaceLabel, stackPlaceTitle } from '../lib/stacks.ts';
import { forWhomLabel, whyTitle } from '../lib/why.ts';
import { ClockIcon, DashIcon, Glyph, PencilIcon, RingDotIcon, SpinnerIcon, StackIcon } from './icons.tsx';

const VERDICTS: Record<Verdict, { icon: ReactNode; label: string; tone: string }> = {
  LOOKS_SAFE: { icon: <Glyph glyph="check" size={11} strokeWidth={2.2} />, label: 'Looks safe', tone: 'bg-safe-soft text-safe inset-ring-safe-line' },
  LOOK_CLOSER: { icon: <RingDotIcon size={10} />, label: 'Look closer', tone: 'bg-closer-soft text-closer inset-ring-closer-line' },
  NOT_YOURS: { icon: <DashIcon size={11} />, label: 'Not yours', tone: 'bg-segment text-muted inset-ring-hairline' },
};

/** The unread dots shown a moment ago, shared by every UnreadDot. */
const recentDots = new RecentDots();

/**
 * The coral dot in front of a PR number on an unread PR (core
 * `TileView.unreadPrKeys`: an unread thread on GitHub, a pulled-in layer
 * with loud news, an unseen Look closer event), and on a topic with unread
 * PRs. It means exactly "unread", so the dots add up to GitHub's unread
 * count. What is seen but still owed is the honey "Your move" instead.
 *
 * It stays mounted when the PR turns read, so the mark the user just caused
 * is seen to happen (2026-10-01, "Marked when the dwell ends"). The exit is
 * the same for every read (2026-10-06): the dot shrinks to nothing over
 * 275ms while a thin coral ring ripples out from it and fades over 500ms;
 * instant with reduced motion. The ripple sits in the dot's grid cell with
 * negative margins, so it never moves the layout. `dotKey` names the dot
 * across remounts (`RecentDots`): a row that remounts hidden right after
 * its dot was shown (a tile changing group on read) still ripples.
 *
 * `countdown` (tile rows only, `dotCountdown`): while the PR in the pane
 * waits out the dwell the dot is a pie that drains clockwise over
 * OPENED_READ_DELAY_MS (`.unread-pie` in app.css), and it stays empty until
 * the dot leaves.
 *
 * `halo` false drops the soft coral ring around the dot, for the plain dots
 * on the Unread group heading and in the pane's Activity. `label` names it
 * for screen readers and the tooltip ("Unseen" on an Activity line).
 */
export function UnreadDot(props: { shown: boolean; dotKey: string; countdown?: DotCountdown; className?: string; halo?: boolean; label?: string }) {
  const { shown, dotKey } = props;
  const [rippling, setRippling] = useState(false);
  // A shown dot notes when it hides or unmounts; a hidden one ripples when its key was shown a moment ago.
  // Passive cleanups of a removed row run before the new row's effects, so a remount finds the note.
  useEffect(() => {
    if (shown) {
      setRippling(false);
      return () => recentDots.noteShown(dotKey, Date.now());
    }
    if (recentDots.takeRecent(dotKey, Date.now())) {
      setRippling(true);
    }
  }, [shown, dotKey]);
  const look = props.shown ? 'scale-100' : 'scale-0';
  const label = props.label ?? 'Unread';
  return (
    <span
      role={props.shown ? 'img' : undefined}
      aria-label={props.shown ? label : undefined}
      aria-hidden={props.shown ? undefined : true}
      title={props.shown ? label : undefined}
      className={`grid size-1.5 shrink-0 ${props.className ?? ''}`}
    >
      <span
        data-countdown={props.countdown ?? undefined}
        // The dwell's length is a render-time value from opened-read.ts; the transition in app.css reads it.
        style={{ '--dwell': `${OPENED_READ_DELAY_MS}ms` } as CSSProperties}
        className={`unread-pie col-start-1 row-start-1 rounded-full ${props.halo === false ? '' : 'ring-2 ring-unread-soft'} transition-[scale] duration-275 ease-in motion-reduce:transition-none ${look}`}
      />
      {rippling && !shown && (
        <span
          data-testid="unread-ripple"
          onAnimationEnd={() => setRippling(false)}
          className="pointer-events-none col-start-1 row-start-1 -m-0.5 size-2.5 animate-unread-ripple rounded-full inset-ring-[1.5px] inset-ring-unread/55 motion-reduce:hidden"
        />
      )}
    </span>
  );
}

/** "pending: mark read on GitHub": a mark-read made while writes were locked. Neutral, not coral: nothing is new. */
export function PendingWritePill(props: { pending: TilePendingWrite }) {
  const failed = props.pending.error !== null;
  return (
    <span
      title={pendingWriteTitle(props.pending.error)}
      className={`flex h-[19px] shrink-0 items-center gap-1 rounded-full border px-[7px] text-[10.5px] font-medium whitespace-nowrap ${
        failed ? 'border-status-bad text-status-bad' : 'border-pill-line bg-subtle text-muted'
      }`}
    >
      <ClockIcon />
      {failed ? 'pending: send failed' : 'pending: mark read on GitHub'}
    </span>
  );
}

/**
 * Greyed on done tiles; "· out of date" when the glance was made for an
 * older state, "· updating" while a sync or catch-up writes a new one
 * (`lib/staleness.ts`). Without a verdict it says where the glance stands
 * (`glanceStateText`). Same height as the "for whom" chip.
 */
export function VerdictPill(props: {
  verdict: Verdict | null;
  stale?: boolean;
  updating?: boolean;
  /** Only the next sync rewrites a stale verdict (`glanceRefreshBlock` set), not opening the PR. */
  waitsForSync?: boolean;
  greyed?: boolean;
  missing?: GlanceStateText | null;
}) {
  if (!props.verdict) {
    const text = props.missing;
    const tone = text?.problem ? 'border-status-bad text-status-bad' : 'border-frame text-hint';
    return (
      <span
        title={text?.card}
        className={`flex h-5 items-center gap-[5px] rounded-full border border-dashed px-2 text-[11px] font-medium whitespace-nowrap ${tone}`}
      >
        {text?.spinner && <SpinnerIcon />}
        {text?.pill ?? 'No glance yet'}
      </span>
    );
  }
  const verdict = VERDICTS[props.verdict];
  const tone = props.greyed ? 'bg-segment text-muted inset-ring-hairline' : verdict.tone;
  return (
    <span
      className={`flex h-5 shrink-0 items-center gap-[5px] rounded-full pr-2 pl-1.5 text-[11px] font-semibold whitespace-nowrap inset-ring ${tone}`}
      title={props.stale ? staleVerdictTitle(props.updating ?? false, props.waitsForSync ?? true) : undefined}
    >
      {verdict.icon}
      {verdict.label}
      {props.stale && <span className="font-normal opacity-70">· {staleWord(props.updating ?? false)}</span>}
    </span>
  );
}

// Each chip carries an inset ring in its own ink at 10%.
const FOR_WHOM_TONES: Record<Exclude<ForWhom['kind'], 'none'>, string> = {
  you: 'bg-honey-soft text-honey-ink inset-ring-honey-ink/10',
  team: 'bg-sea-soft text-sea-ink inset-ring-sea-ink/10',
  // A team that only routes reviews to you: neutral, since sea means "your team" (2026-09-30).
  routing: 'bg-segment text-ink-2',
  own: 'bg-segment text-ink inset-ring-ink/10',
};

const FOR_WHOM_SIZES = {
  tile: 'h-5 px-2 text-[11px]',
  row: 'h-[17px] px-1.5 text-[10px]',
};

/** The chip's tooltip: the long reason (`whyTitle`), and for a CODEOWNERS chip which team GitHub waits on. */
function forWhomTitle(forWhom: ForWhom, code: WhyCode, provenance?: Provenance): string {
  const reason = whyTitle(code, provenance);
  if ((forWhom.kind === 'team' || forWhom.kind === 'routing') && forWhom.codeOwners) {
    return `${reason}: ${forWhom.team} is a required code owner, GitHub needs its approval to merge`;
  }
  return reason;
}

/**
 * "For whom" as words: "For you" (honey), "For team-devex" (sea, a home
 * team), "For approvers" (neutral, a routing team), "Your PR" (neutral).
 * "CODEOWNERS" in the team's own tone when the team request blocks the
 * merge (2026-12-01). Nothing for everything else. The tooltip keeps the
 * long reason (`forWhomTitle`). Greyed on done tiles.
 */
export function ForWhomChip(props: { forWhom: ForWhom; code: WhyCode; provenance?: Provenance; greyed?: boolean; size?: keyof typeof FOR_WHOM_SIZES }) {
  const { forWhom } = props;
  if (forWhom.kind === 'none') {
    return null;
  }
  const look = props.greyed ? 'bg-why-done text-muted inset-ring-muted/10' : FOR_WHOM_TONES[forWhom.kind];
  return (
    <span
      title={forWhomTitle(forWhom, props.code, props.provenance)}
      className={`flex shrink-0 items-center rounded-full font-[650] whitespace-nowrap inset-ring ${FOR_WHOM_SIZES[props.size ?? 'tile']} ${look}`}
    >
      {forWhomLabel(forWhom)}
    </span>
  );
}

/**
 * A scout tile's "for whom" spot (DESIGN.md "Scouts"): the scout's name,
 * neutral grey like a routing team, never honey or sea, and no left band.
 * Nothing here is aimed at the user.
 */
export function ScoutChip(props: { name: string; greyed?: boolean }) {
  return (
    <span
      title={`Scouted by ${props.name}: pulled in from outside your GitHub inbox. Never unread and never your move until you follow it.`}
      className={`flex h-5 min-w-0 shrink items-center rounded-full px-2 text-[11px] font-[650] whitespace-nowrap ${props.greyed ? 'bg-why-done text-muted' : 'bg-segment text-ink-2'}`}
    >
      <span className="truncate">{props.name}</span>
    </span>
  );
}

/** A Follow that waits in the lock ("Follow pending: unlock GitHub writes") or failed there; the same outline as `PendingWritePill`. */
export function ScoutFollowPill(props: { text: string; failed: boolean }) {
  return (
    <span
      title={
        props.failed
          ? 'GitHub did not take the Follow. It waits in the lock in the footer: send it from there, or discard it.'
          : 'GitHub writes are locked: the Follow waits in the lock in the footer until you unlock and send it.'
      }
      className={`flex h-[19px] shrink-0 items-center gap-1 rounded-full border px-[7px] text-[10.5px] font-medium whitespace-nowrap ${
        props.failed ? 'border-status-bad text-status-bad' : 'border-pill-line bg-subtle text-muted'
      }`}
    >
      <ClockIcon />
      {props.text}
    </span>
  );
}

const STATE_WORD_LOOKS: Record<Exclude<StateWord['kind'], 'draft'>, { glyph: EventGlyph | null; stroke: number; tone: string }> = {
  review: { glyph: 'eye', stroke: 1.7, tone: 'text-ink-2' },
  approved: { glyph: 'check', stroke: 1.9, tone: 'text-safe' },
  changes: { glyph: 'changes', stroke: 1.7, tone: 'text-status-bad' },
  merged: { glyph: null, stroke: 0, tone: 'text-merged-ink' },
  closed: { glyph: null, stroke: 0, tone: 'text-status-bad' },
  // The row's icon already is the queue's; the word only takes its colour.
  merge_queue: { glyph: null, stroke: 0, tone: 'text-pending-ink' },
  merge_queue_failed: { glyph: null, stroke: 0, tone: 'text-status-bad' },
};

const STATE_WORD_SIZES = {
  row: { text: 'text-[11.5px]', icon: 12 },
  md: { text: 'text-[12.5px]', icon: 13 },
};

/**
 * A PR's state word with its icon (`reviewWord` / `rowStateWord` in
 * lib/pr.ts): "Needs review" neutral eye, "Approved" green check, "Changes
 * requested" red, merged / closed as the colored word (one colour per
 * meaning, 2026-10-01), the merge queue as a pending amber word ("Merge
 * queue: Testing", red once it failed), drafts as an
 * outlined DRAFT chip with a pencil. Never CI.
 */
export function StateWordLabel(props: { word: StateWord; size?: keyof typeof STATE_WORD_SIZES }) {
  const { word } = props;
  if (word.kind === 'draft') {
    return (
      <span
        title={word.title}
        className="flex h-[18px] shrink-0 items-center gap-1 rounded-[5px] bg-surface px-1.5 text-[9.5px] font-bold tracking-[0.07em] whitespace-nowrap text-muted inset-ring inset-ring-frame"
      >
        <PencilIcon size={9} />
        DRAFT
      </span>
    );
  }
  const look = STATE_WORD_LOOKS[word.kind];
  const size = STATE_WORD_SIZES[props.size ?? 'row'];
  return (
    <span title={word.title} className={`flex shrink-0 items-center gap-1 font-semibold whitespace-nowrap ${size.text} ${look.tone}`}>
      {look.glyph && <Glyph glyph={look.glyph} size={size.icon} strokeWidth={look.stroke} />}
      {word.text}
    </span>
  );
}

const RELATION_TONES: Record<TopicRelation, string> = {
  team: 'bg-sea-soft text-sea-ink',
  // Neutral like the routing "for whom" chip: amber is only the agent's Look closer (2026-10-01).
  routed: 'bg-segment text-ink-2',
  fyi: 'bg-segment text-muted',
};

/** Small "team" / "routed" / "FYI" tag next to a topic name. */
export function RelationBadge(props: { relation: TopicRelation }) {
  return (
    <span className={`inline-flex h-[15px] shrink-0 items-center rounded px-[5px] align-[1px] text-[9.5px] font-[650] tracking-[0.03em] ${RELATION_TONES[props.relation]}`}>
      {relationLabel(props.relation)}
    </span>
  );
}

/**
 * Small neutral repo name on a tile or PR row from another repo than the
 * chosen one (or the topic's main repo). Never a filter, just where it lives.
 */
export function RepoLabel(props: { label: string }) {
  return (
    <span
      title={`In ${props.label}, another repo than the rest of this topic or the one picked in the repo menu`}
      className="flex h-4 shrink-0 items-center rounded-[4px] bg-subtle px-[5px] font-mono text-[9.75px] whitespace-nowrap text-hint inset-ring inset-ring-pill-line"
    >
      {props.label}
    </span>
  );
}

/**
 * The stack mark (variant A): a small light-blue tag with the layers glyph
 * and the layer's position, "1/3" (1 = bottom). Sits between the #number
 * and the title on PR rows, and before the detail pane's title. Lone PRs
 * get none: callers only render it with a place. Grey on done tiles.
 */
// Semibold, not bold: the bundled JetBrains Mono stops at 600, and 700 would be faux bold.
export function StackMark(props: { place: StackPlace; greyed?: boolean }) {
  const look = props.greyed ? 'bg-segment text-muted inset-ring-hairline' : 'bg-stack-tag text-stack-tag-ink inset-ring-stack-tag-line';
  return (
    <span
      title={stackPlaceTitle(props.place)}
      className={`flex h-[18px] shrink-0 items-center gap-[3px] rounded-[5px] px-[5px] font-mono text-[10.5px] font-semibold whitespace-nowrap inset-ring ${look}`}
    >
      <StackIcon size={11} strokeWidth={1.6} />
      {stackPlaceLabel(props.place)}
    </span>
  );
}
