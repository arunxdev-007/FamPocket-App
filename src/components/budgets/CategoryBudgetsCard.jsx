import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import SectionHeader from '@/components/ui-kit/SectionHeader';
import BudgetRow from '@/components/ui-kit/BudgetRow';
import { formatCurrency } from '@/lib/format';
import { buildBudgetRows, summarizeBudgetRows, exceededStreak } from '@/lib/categoryBudget';

export default function CategoryBudgetsCard({ categories = [], budgets = [], expenses = [], month, symbol = '₹', view }) {
  const rows = useMemo(
    () => buildBudgetRows({ categories, budgets, expenses, month }),
    [categories, budgets, expenses, month]
  );
  const summary = useMemo(() => summarizeBudgetRows(rows), [rows]);
  const streak = useMemo(() => {
    if (!summary.topOver) return 0;
    return exceededStreak({ expenses, budgets, category: summary.topOver.category, month });
  }, [summary, expenses, budgets, month]);

  if (rows.length === 0) {
    return (
      <div className="surface-card flex items-center gap-3 rounded-[22px] p-4">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold">Category budgets</p>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
            Set a monthly limit for a category to track it here.
          </p>
        </div>
        <Link
          to="/settings#category-budgets"
          className="shrink-0 rounded-xl border border-border/70 px-3 py-2 text-[11.5px] font-medium text-primary transition-colors hover:bg-muted"
        >
          Set up
        </Link>
      </div>
    );
  }

  const visible = rows.slice(0, 4);

  return (
    <div className="surface-card rounded-[22px] p-4">
      <SectionHeader
        title="Category budgets"
        subtitle={`${view === 'mine' ? 'Your spending' : 'Family spending'} · ${formatCurrency(summary.totalSpent, symbol)} of ${formatCurrency(summary.totalLimit, symbol)}`}
        action={
          <Link to="/settings#category-budgets" className="shrink-0 text-[11.5px] font-medium text-primary hover:underline">
            Manage
          </Link>
        }
      />

      <div className="mt-3.5 space-y-3">
        {visible.map((row) => (
          <BudgetRow
            key={row.category.id}
            category={row.category}
            spent={row.spent}
            limit={row.limit}
            pct={row.pct}
            symbol={symbol}
            compact
          />
        ))}
      </div>

      {summary.topOver && (
        <p className="mt-3 rounded-xl border border-destructive/20 bg-destructive/[0.07] px-2.5 py-2 text-[10.5px] leading-snug text-destructive">
          Highest overspending: {summary.topOver.category.name} —{' '}
          {formatCurrency(summary.topOver.spent - summary.topOver.limit, symbol)} over budget
        </p>
      )}

      {streak >= 2 && (
        <p className="mt-2 text-[10.5px] leading-snug text-muted-foreground">
          You've exceeded your {summary.topOver.category.name} budget {streak} months in a row.
        </p>
      )}

      {rows.length > visible.length && (
        <p className="mt-2 text-[10.5px] text-muted-foreground">
          +{rows.length - visible.length} more with limits
        </p>
      )}
    </div>
  );
}