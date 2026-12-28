export default function BudgetBar({ spent, budget, className = '' }) {
  const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
  const ratio = budget > 0 ? spent / budget : 0;
  const color = ratio >= 1 ? 'bg-red-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-emerald-500';
  const text = ratio >= 1 ? 'text-red-600' : ratio >= 0.8 ? 'text-amber-600' : 'text-emerald-600';

  return (
    <div className={className}>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-muted-foreground">Budget used</span>
        <span className={`font-semibold ${text}`}>{pct.toFixed(0)}%</span>
      </div>
      <div className="h-2.5 rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full ${color} transition-all duration-700 ease-out`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}