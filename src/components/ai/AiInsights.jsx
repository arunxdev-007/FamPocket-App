import { Sparkles, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { currentMonthKey, shiftMonthKey, inMonth } from '@/lib/format';

// Data-driven insights computed ONLY from real Fampocket data already loaded
// on the Home page. No LLM call, no hallucination â€” every number is grounded.
// Returns an array of insight cards; empty when there's no supporting data.
export function buildInsights({ expenses, categories, group, user, symbol = '₹' }) {
  if (!expenses?.length) return [];
  const month = currentMonthKey();
  const prev = shiftMonthKey(month, -1);
  const thisExp = expenses.filter((e) => inMonth(e.date, month));
  const prevExp = expenses.filter((e) => inMonth(e.date, prev));
  if (!thisExp.length && !prevExp.length) return [];

  const totalThis = thisExp.reduce((s, e) => s + e.amount, 0);
  const totalPrev = prevExp.reduce((s, e) => s + e.amount, 0);
  const out = [];

  // Top spending category this month.
  const catMap = {};
  thisExp.forEach((e) => {
    const k = e.category_id || 'other';
    catMap[k] = (catMap[k] || 0) + e.amount;
  });
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  if (catEntries.length) {
    const top = catEntries[0];
    const cat = categories.find((c) => c.id === top[0]);
    out.push({
      icon: TrendingUp,
      tone: 'primary',
      title: `${cat?.name || 'Top category'} is your highest spend`,
      body: `${formatCurrency(top[1], symbol)} of ${formatCurrency(totalThis, symbol)} spent this month went here.`,
    });
  }

  // Month-over-month trend.
  if (totalPrev > 0 && totalThis > 0) {
    const diff = totalThis - totalPrev;
    const pct = Math.round((diff / totalPrev) * 100);
    if (Math.abs(pct) >= 5) {
      out.push({
        icon: diff > 0 ? TrendingUp : TrendingDown,
        tone: diff > 0 ? 'amber' : 'green',
        title: diff > 0 ? 'Spending is up vs last month' : 'Spending is down vs last month',
        body: `${diff > 0 ? '+' : ''}${formatCurrency(diff, symbol)} (${pct > 0 ? '+' : ''}${pct}%) compared to last month.`,
      });
    }
  }

  // Budget usage.
  const budget = Number(group?.monthly_budget) || 0;
  if (budget > 0 && totalThis > 0) {
    const usage = Math.round((totalThis / budget) * 100);
    if (usage >= 80) {
      out.push({
        icon: AlertTriangle,
        tone: usage >= 100 ? 'red' : 'amber',
        title: usage >= 100 ? 'You are over budget' : `You've used ${usage}% of your budget`,
        body: `${formatCurrency(budget - totalThis, symbol)} remaining for this month.`,
      });
    }
  }

  // Over-budget category.
  categories.forEach((c) => {
    if (!c.budget_limit || c.budget_limit <= 0) return;
    const spent = catMap[c.id] || 0;
    if (spent > c.budget_limit) {
      out.push({
        icon: AlertTriangle,
        tone: 'red',
        title: `${c.name} is over its budget`,
        body: `${formatCurrency(spent, symbol)} spent of ${formatCurrency(c.budget_limit, symbol)} limit.`,
      });
    }
  });

  return out.slice(0, 3);
}

// Compact insights card for the Home dashboard.
export default function AiInsights({ expenses, categories, group, user, symbol }) {
  const insights = buildInsights({ expenses, categories, group, user, symbol });
  if (!insights.length) return null;

  const toneClass = {
    primary: 'bg-primary/12 text-primary',
    amber: 'bg-amber-400/12 text-amber-300',
    green: 'bg-emerald-400/12 text-emerald-300',
    red: 'bg-destructive/12 text-destructive',
  };

  return (
    <div className="surface-card rounded-[22px] p-4">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-primary/12">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
        </div>
        <h2 className="text-[13px] font-semibold">AI insights</h2>
      </div>
      <div className="mt-3 space-y-3">
        {insights.map((ins, i) => (
          <div key={i} className="flex items-start gap-2.5">
            <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] ${toneClass[ins.tone]}`}>
              <ins.icon className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium leading-snug">{ins.title}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{ins.body}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}