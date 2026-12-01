import { codeOwnersParts, type WhoseTurn } from '@postpile/core';
import { waitTitle } from '../lib/your-move.ts';
import { turnTitle } from '../lib/why.ts';
import { Avatar } from './Avatar.tsx';
import { PrStateIcon } from './icons.tsx';

/**
 * Whose turn, as one line: "Your move" plus the move, or the person it waits
 * on ("sol to merge", on your own PR "Waiting on sol"), or the merge queue
 * (no person: its icon in place of a face). Renders nothing when it is
 * nobody's turn. `waitDays` (core `tileWaitDays`) adds a quiet " · 6d" after
 * the move: how many working days it has waited on the user.
 */
export function TurnLine(props: { turn: WhoseTurn; greyed?: boolean; besideButton?: boolean; waitDays?: number | null }) {
  const { turn } = props;
  // The move needs room to read: below 14rem of footer it drops out whole (no sliver), and the label truncates alone.
  // A button right after the line (the agent's Approve) takes up to 14rem of that footer too.
  const moveShows = props.besideButton ? '@min-[28rem]:block' : '@min-[14rem]:block';
  // While the move shows, a long one ("Re-submit to the merge queue: ...") truncates, never "Your move".
  const labelHolds = props.besideButton ? '@min-[28rem]:shrink-0' : '@min-[14rem]:shrink-0';
  if (turn.kind === 'you') {
    return (
      <span title={turnTitle(turn)} className={`flex min-w-0 items-center gap-[7px] text-xs ${props.greyed ? 'text-muted' : 'text-ink-2'}`}>
        <span className={`flex min-w-0 items-center gap-1.5 font-[650] ${labelHolds} ${props.greyed ? 'text-muted' : 'text-honey-ink'}`}>
          <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${props.greyed ? 'bg-ghost' : 'bg-honey ring-2 ring-honey/22'}`} />
          <span className="truncate">Your move</span>
        </span>
        <span className={`hidden min-w-0 truncate ${moveShows}`}>{turn.what}</span>
        {props.waitDays != null && (
          <span title={waitTitle(props.waitDays)} className={`hidden shrink-0 text-[11px] text-hint tabular-nums ${moveShows}`}>
            · {props.waitDays}d
          </span>
        )}
      </span>
    );
  }
  if (turn.kind === 'them' && turn.who === null) {
    return (
      <span title={turnTitle(turn)} className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted">
        <PrStateIcon state="merge_queue" size={12} title="Merge queue" />
        <span className="truncate">{turn.what}</span>
      </span>
    );
  }
  const codeOwners = codeOwnersParts(turn);
  if (turn.kind === 'them' && turn.who && codeOwners) {
    // "(CODEOWNERS)" is the point of the line: it never truncates; the rest goes first, then the name.
    return (
      <span title={turnTitle(turn)} className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted">
        <Avatar login={turn.who} />
        <span className="flex min-w-0 items-baseline gap-[0.3em] whitespace-nowrap">
          <span className="min-w-0 truncate">
            {turn.lead && `${turn.lead} `}
            <span className="font-[650]">{turn.whoName ?? turn.who}</span>
          </span>
          <span className="shrink-0">{codeOwners.mark}</span>
          {/* basis-0: the rest only gets the room the name and the mark leave over. */}
          {codeOwners.rest && <span className="min-w-0 grow basis-0 truncate">{codeOwners.rest}</span>}
        </span>
      </span>
    );
  }
  if (turn.kind === 'them' && turn.who) {
    return (
      <span title={turnTitle(turn)} className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted">
        <Avatar login={turn.who} />
        <span className="truncate">
          {turn.lead && `${turn.lead} `}
          <span className="font-[650]">{turn.whoName ?? turn.who}</span>
          {turn.what && ` ${turn.what}`}
        </span>
      </span>
    );
  }
  return null;
}
