import { Pencil } from 'lucide-react';
import { getCategoryIcon } from '@/lib/categoryIcons';
import { formatCurrency } from '@/lib/format';
import { budgetState } from '@/lib/categoryBudget';
import ProgressBar from '@/components/ui-kit/ProgressBar';

const TONE = { normal: 'success', warning: 'warning', exceeded: 'danger' };
const NOTE = {
  normal: 'text-muted-foreground',
  warning: 'text-warning',
  exceeded: 'text-destructive',
};

// One category budget line: icon, name, spent/limit, animated bar, status.
/**
 * @param {{
 *   category: { icon?: string, name?: string, color?: string },
 *   spent: number,
 *   limit: number,
 *   pct: number,
 *   symbol?: string,
 *   onEdit?: () => void,
 *   compact?: boolean
 * }} props
 */
export default function BudgetRow({ category, spent, limit, pct, symbol = '₹', onEdit, compact = false }) {
  const Icon = getCategoryIcon(category?.icon);
  const state = budgetState(pct);
  const remaining = limit - spent;

  return (
    <div className={compact ? '' : 'rounded-2xl bg-muted/30 p-3'}>
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ring-1 ring-inset ring-white/[0.04]"
          style={{ backgroundColor: `${category?.color || '#8A8F98'}1f` }}
        >
          <Icon className="h-4 w-4" style={{ color: category?.color || '#8A8F98' }} strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13px] font-medium leading-tight">{category?.name}</span>
            <span className="tnum shrink-0 text-[11.5px] text-muted-foreground">
              {formatCurrency(spent, symbol)} <span className="opacity-60">/ {formatCurrency(limit, symbol)}</span>
            </span>
          </div>
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${category?.name} budget`}
            className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-muted hover:text-primary"
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="mt-2">
        <ProgressBar value={pct} tone={TONE[state]} height="h-1.5" />
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className={`text-[10.5px] font-medium ${NOTE[state]}`}>
            {state === 'warning' ? 'Close to limit' : state === 'exceeded' ? 'Over budget' : 'On track'}
          </span>
          <span className={`tnum text-[10.5px] ${NOTE[state]}`}>
            {Math.round(pct)}% Â· {remaining >= 0
              ? `${formatCurrency(remaining, symbol)} left`
              : `${formatCurrency(Math.abs(remaining), symbol)} over`}
          </span>
        </div>
      </div>
    </div>
  );
}