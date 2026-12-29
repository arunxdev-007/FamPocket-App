import { PiggyBank } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/EmptyState';
import SectionHeader from '@/components/ui-kit/SectionHeader';
import ProgressBar from '@/components/ui-kit/ProgressBar';
import { getCategoryIcon } from '@/lib/categoryIcons';
import { formatCurrency } from '@/lib/format';

// "By category" — compact ranked rows with a hairline progress bar each.
export default function CategoryBreakdown({ rows = [], limits = {}, symbol = '₹', onAddExpense }) {
  return (
    <div className="space-y-2.5">
      <SectionHeader title="By category" subtitle="Where the money went" />

      {rows.length === 0 ? (
        <div className="surface-card rounded-[22px]">
          <EmptyState
            icon={PiggyBank}
            title="No expenses yet"
            subtitle="Add your first expense to see where the money goes."
            action={onAddExpense&&<Button onClick={onAddExpense}>Add expense</Button>}
          />
        </div>
      ) : (
        <div className="surface-card rounded-[22px] p-2">
          {rows.slice(0, 6).map((c, index) => {
            const Icon = getCategoryIcon(c.icon);
            const limit = limits[c.id] || 0;
            const maxTotal = rows[0].total;
            const pct = limit > 0 ? (c.total / limit) * 100 : (c.total / maxTotal) * 100;
            const over = limit > 0 && c.total > limit;

            return (
              <div
                key={c.id}
                className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-muted/40"
              >
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                  style={{ backgroundColor: `${c.color}1f` }}
                >
                  <Icon className="h-[17px] w-[17px]" style={{ color: c.color }} strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-medium">{c.name}</span>
                    <span className="tnum shrink-0 text-[12.5px] font-medium">{formatCurrency(c.total, symbol)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <ProgressBar
                      value={pct}
                      height="h-[3px]"
                      tone={over ? 'danger' : 'primary'}
                      delay={index * 0.05}
                      className="flex-1"
                    />
                    {limit > 0 && (
                      <span className={`tnum shrink-0 text-[10px] ${over ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {over ? 'over' : `of ${formatCurrency(limit, symbol)}`}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}