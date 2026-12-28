import { formatCurrency } from '@/lib/format';

export default function MonthlyFlow({ group, month, spent, userId = '' }) {
  const credits = group?.income?.filter(row => row.date.startsWith(month) && (!userId || row.user_id === userId)) || [];
  if (!credits.length) return null;
  const cents = credits.reduce((sum, row) => sum + row.cents, 0);
  const net = cents - Math.round(spent * 100);
  return <dl className="grid grid-cols-2 gap-3 border-y py-3 text-sm">
    <div><dt className="text-muted-foreground">Recorded income</dt><dd className="tnum font-semibold">{formatCurrency(cents / 100, group.currency_symbol)}</dd></div>
    <div><dt className="text-muted-foreground">Income less expenses</dt><dd className={net < 0 ? 'tnum font-semibold text-destructive' : 'tnum font-semibold text-success'}>{formatCurrency(net / 100, group.currency_symbol)}</dd></div>
  </dl>;
}
