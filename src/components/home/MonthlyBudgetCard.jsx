import { Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ProgressBar from '@/components/ui-kit/ProgressBar';
import { formatCurrency } from '@/lib/format';

// "This month" budget progress — or an invitation to set one.
export default function MonthlyBudgetCard({ spent, budget, symbol, onAdjust }) {
  if (!budget) {
    return (
      <div className="surface-card flex items-center gap-3 rounded-[22px] p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-primary/12">
          <Target className="h-4 w-4 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium">No monthly budget yet</p>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">Set one to track this month.</p>
        </div>
        <Button size="sm" variant="outline" onClick={onAdjust}>
          Set budget
        </Button>
      </div>
    );
  }

  const pct = (spent / budget) * 100;
  const tone = pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'primary';
  const over = pct >= 100;

  return (
    <div className="surface-card rounded-[22px] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="overline">This month</p>
          <p className="amount-lg mt-1 text-[19px]">
            {formatCurrency(spent, symbol)}
            <span className="ml-1 text-[12px] font-medium text-muted-foreground">
              / {formatCurrency(budget, symbol)}
            </span>
          </p>
        </div>
        <div className="text-right">
          <p className={`amount-lg text-[15px] ${over ? 'text-destructive' : 'text-foreground'}`}>
            {Math.round(pct)}%
          </p>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground">{over ? 'over budget' : 'used'}</p>
        </div>
      </div>

      <ProgressBar className="mt-3" value={pct} tone={tone} height="h-2" />

      <div className="mt-2 flex items-center justify-between text-[11px]">
        <span className={over ? 'font-medium text-destructive' : 'text-muted-foreground'}>
          {over
            ? `${formatCurrency(spent - budget, symbol)} over`
            : `${formatCurrency(budget - spent, symbol)} left`}
        </span>
        <button type="button" onClick={onAdjust} className="font-medium text-primary hover:underline">
          Adjust
        </button>
      </div>
    </div>
  );
}