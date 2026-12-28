import { useState } from 'react';
import { Target, Trash2, Users, ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ProgressBar from '@/components/ui-kit/ProgressBar';
import { formatCurrency } from '@/lib/format';

function deadlineLabel(daysLeft, done) {
  if (done) return 'Goal reached';
  if (daysLeft === null) return 'No deadline';
  if (daysLeft < 0) return 'Past due';
  if (daysLeft === 0) return 'Due today';
  if (daysLeft < 31) return `${daysLeft} days left`;
  const months = Math.round(daysLeft / 30);
  return `${months} ${months === 1 ? 'month' : 'months'} left`;
}

/**
 * @param {{
 *   goal: { id: string, name: string, target_amount: number, saved_amount?: number, target_date?: string, color?: string },
 *   contributions: Array<{ id: string, goal_id: string, amount: number, created_by_id?: string, note?: string }>,
 *   members: Array<{ user_id: string, user_name?: string }>,
 *   user?: { id?: string },
 *   symbol?: string,
 *   onContribute: () => void,
 *   onDelete?: (() => void) | null
 * }} props
 */
export default function GoalCard({ goal, contributions, members, user, symbol, onContribute, onDelete }) {
  const [open, setOpen] = useState(false);
  const goalContribs = contributions.filter((c) => c.goal_id === goal.id);
  const saved = goalContribs.reduce((s, c) => s + c.amount, 0);
  const pct = goal.target_amount > 0 ? Math.min(100, (saved / goal.target_amount) * 100) : 0;
  const done = saved >= goal.target_amount && goal.target_amount > 0;
  const contributors = new Set(goalContribs.map((c) => c.created_by_id)).size;
  const daysLeft = goal.target_date
    ? Math.ceil((new Date(goal.target_date).getTime() - Date.now()) / 86400000)
    : null;

  const nameFor = (id) => {
    if (id === user?.id) return 'You';
    return members.find((m) => m.user_id === id)?.user_name || 'Someone';
  };

  const accent = goal.color || '#28a794';

  return (
    <div className="surface-card motion-card relative overflow-hidden rounded-[22px] p-4">
      {/* Per-goal ambient wash â€” the only colour on the card. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 opacity-90"
        style={{ background: `radial-gradient(120% 100% at 12% -20%, ${accent}2e, transparent 70%)` }}
      />

      <div className="relative">
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ring-1 ring-inset ring-white/[0.06]"
            style={{ backgroundColor: `${accent}26` }}
          >
            <Target className="h-5 w-5" style={{ color: accent }} strokeWidth={2.2} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[14.5px] font-semibold leading-tight">{goal.name}</p>
                <p className={`mt-1 text-[11px] ${done ? 'font-medium text-emerald-400' : 'text-muted-foreground'}`}>
                  {deadlineLabel(daysLeft, done)}
                </p>
              </div>
              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  aria-label={`Delete ${goal.name}`}
                  className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground/60 transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <p className="amount-lg text-[19px]">
                {formatCurrency(saved, symbol)}
                <span className="ml-1 text-[11px] font-medium text-muted-foreground">
                  of {formatCurrency(goal.target_amount, symbol)}
                </span>
              </p>
              <span className="amount-lg text-[13px]" style={{ color: accent }}>
                {pct.toFixed(0)}%
              </span>
            </div>

            <ProgressBar className="mt-2" value={pct} height="h-2" color={accent} />

            <div className="mt-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                <Users className="h-3 w-3" />
                {contributors} {contributors === 1 ? 'contributor' : 'contributors'}
              </span>
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {open ? 'Hide' : `${goalContribs.length} entries`}
                <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <Button size="sm" className="flex-1" onClick={onContribute}>
            <Plus className="h-3.5 w-3.5" /> Contribute
          </Button>
        </div>

        {open && (
          <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
            {goalContribs.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">No contributions yet. Be the first!</p>
            ) : (
              goalContribs.slice(0, 10).map((c) => (
                <div key={c.id} className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[12px] text-muted-foreground">
                    {nameFor(c.created_by_id)}
                    {c.note ? ` Â· ${c.note}` : ''}
                  </span>
                  <span className="tnum shrink-0 text-[12px] font-medium">{formatCurrency(c.amount, symbol)}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}