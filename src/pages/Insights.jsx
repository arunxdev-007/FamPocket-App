import MonthlyFlow from '@/components/MonthlyFlow';
import { useMemo, useState } from 'react';
import { Lightbulb, CalendarDays, Search, TrendingUp, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { SkeletonPage } from '@/components/Skeleton';
import EmptyState from '@/components/EmptyState';
import MonthlyTrendChart from '@/components/MonthlyTrendChart';
import CategorySplitChart from '@/components/CategorySplitChart';
import MemberComparisonChart from '@/components/MemberComparisonChart';
import { useFamilyGroup, useCurrentUser, useFamilyMembers, useCategories, useExpenses } from '@/hooks/useFamilyData';
import { formatMonthKey, monthLabel, inMonth, shiftMonthKey, monthFullLabel, formatCurrency } from '@/lib/format';
import { useMonthParam } from '@/hooks/useMonthParam';
import MonthNavigator from '@/components/MonthNavigator';
import { getCategoryIcon } from '@/lib/categoryIcons';
import ExpenseSearchBar from '@/components/ExpenseSearchBar';
import { filterExpenses, isSearching } from '@/lib/expenseSearch';
import PageHeader from '@/components/ui-kit/PageHeader';
import SectionHeader from '@/components/ui-kit/SectionHeader';
import SegmentedControl from '@/components/ui-kit/SegmentedControl';
import ProgressBar from '@/components/ui-kit/ProgressBar';

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'trends', label: 'Trends' },
  { value: 'compare', label: 'Comparison' },
];

function SmartNudge({ children, tone = 'primary' }) {
  return (
    <div
      className={`relative overflow-hidden rounded-[22px] border p-4 ${
        tone === 'primary'
          ? 'border-primary/20 bg-[linear-gradient(140deg,hsl(var(--primary)/0.14),hsl(var(--primary)/0.02))]'
          : 'border-border/70 bg-card'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-primary/15">
          <Lightbulb className="h-[18px] w-[18px] text-primary" strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <p className="overline text-primary/90">Smart nudge</p>
          <p className="mt-1 text-[13px] leading-snug text-foreground/90">{children}</p>
        </div>
      </div>
    </div>
  );
}

export default function Insights() {
  const { data: user } = useCurrentUser();
  const { data: members = [], isLoading } = useFamilyMembers(user?.family_group_id);
  const { data: categories = [] } = useCategories(user?.family_group_id);
  const { data: expenses = [] } = useExpenses(user?.family_group_id);
  const { month, setMonth, shift } = useMonthParam();
  const [search, setSearch] = useState('');
  const [period,range]=useState({from:'',to:''})
  const [tab, setTab] = useState('overview');

  const { data: group } = useFamilyGroup(user?.family_group_id);
  const symbol = group?.currency_symbol || '₹';

  const monthExpenses = useMemo(() => expenses.filter((e) => inMonth(e.date, month)), [expenses, month]);
  const filteredExpenses = useMemo(() => filterExpenses(monthExpenses, search, categories), [monthExpenses, search, categories]);
  const searching = isSearching(search);
  const from = period.from.startsWith(month) ? period.from : ''
  const to = period.to.startsWith(month) ? period.to : ''
  const chartExpenses = useMemo(()=> (searching ? filteredExpenses : monthExpenses).filter(e=>tab==='trends'||(!from||e.date>=from)&&(!to||e.date.slice(0,10)<=to)),[searching,filteredExpenses,monthExpenses,from,to,tab]);

  const categoryData = useMemo(() => {
    const map = {};
    chartExpenses.forEach((e) => {
      map[e.category_id] = (map[e.category_id] || 0) + e.amount;
    });
    return categories
      .map((c) => ({ id: c.id, name: c.name, value: map[c.id] || 0, color: c.color }))
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [chartExpenses, categories]);

  const monthTotal = useMemo(() => chartExpenses.reduce((s, e) => s + e.amount, 0), [chartExpenses]);

  const memberData = useMemo(() => {
    return members.map((m) => ({
      name: (m.user_name || '?').split(' ')[0],
      full: m.user_name,
      total: chartExpenses.filter((e) => e.created_by_id === m.user_id).reduce((s, e) => s + e.amount, 0),
    }));
  }, [members, chartExpenses]);

  // Continuous 6-month window ending at the selected month (inclusive).
  // Months with no expenses show as ₹0 so the trend never collapses to a gap
  // between only the months that happen to have records (root cause of the
  // two-point straight-line bug). The window shifts with month navigation.
  const trendData = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i--) months.push(shiftMonthKey(month, -i));
    const totals = {};
    expenses.forEach((e) => {
      const k = formatMonthKey(e.date);
      totals[k] = (totals[k] || 0) + e.amount;
    });
    return months.map((k) => ({
      monthKey: k,
      shortLabel: monthLabel(k),
      fullLabel: monthFullLabel(k),
      total: totals[k] || 0,
    }));
  }, [expenses, month]);

  const trendSummary = useMemo(() => {
    const sum = trendData.reduce((s, d) => s + d.total, 0);
    const avg = trendData.length ? sum / trendData.length : 0;
    const peak = trendData.reduce((a, b) => (b.total > a.total ? b : a), trendData[0]);
    return { avg, peak };
  }, [trendData]);

  const nudge = useMemo(() => {
    if (expenses.length === 0) return null;
    const currKey = month;
    const prevKey = shiftMonthKey(month, -1);
    const curr = expenses.filter((e) => formatMonthKey(e.date) === currKey);
    const prev = expenses.filter((e) => formatMonthKey(e.date) === prevKey);
    if (prev.length === 0 || curr.length === 0) return null;
    // find category with biggest increase
    const catMap = {};
    curr.forEach((e) => { catMap[e.category_id] = (catMap[e.category_id] || 0) + e.amount; });
    const prevMap = {};
    prev.forEach((e) => { prevMap[e.category_id] = (prevMap[e.category_id] || 0) + e.amount; });
    /** @type {{ id: string, pct: number, cat: string } | null} */
    let best = null;
    Object.keys(catMap).forEach((id) => {
      const c = catMap[id];
      const p = prevMap[id] || 0;
      if (p > 0) {
        const pct = ((c - p) / p) * 100;
        if (pct > 15 && (!best || pct > best.pct)) {
          best = { id, pct, cat: categories.find((x) => x.id === id)?.name || 'a category' };
        }
      }
    });
    return best ? `${best.cat} spending is ${best.pct.toFixed(0)}% higher than last month.` : null;
  }, [expenses, categories, month]);

  if (isLoading) return <SkeletonPage />;

  if (expenses.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Insights" subtitle="Your spending patterns and trends" />
        <EmptyState icon={Lightbulb} title="No data yet" subtitle="Once you log expenses, charts and trends will appear here." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Insights" subtitle="Your spending patterns and trends" />

      <div className="space-y-3">
        <MonthNavigator month={month} onPrev={() => shift(-1)} onNext={() => shift(1)} onPick={setMonth} />
        {!searching && <MonthlyFlow group={group} month={month} spent={monthTotal} />}
        <SegmentedControl options={TABS} value={tab} onChange={setTab} />
      </div>

      <ExpenseSearchBar value={search} onChange={setSearch} />
      {tab!=='trends'&&<details className="period"><summary>{from||to?'Filtered dates':'Filter dates'} · {chartExpenses.length} entries</summary>
        <div>{['from','to'].map(k=><label key={k}>{k==='from'?'From':'Through'}<input aria-label={k} type="date" min={k==='to'&&from?from:month+'-01'} max={k==='from'&&to?to:month+'-'+new Date(+month.slice(0,4),+month.slice(5),0).getDate()} value={k==='from'?from:to} onChange={e=>range({from,to,[k]:e.target.value})}/></label>)}</div>
        <button onClick={()=>range({from:'',to:''})}>Clear dates</button></details>}
      {tab==='trends'&&<p className="text-xs text-muted-foreground">Trend covers six full months. Day filters apply to overview and comparison.</p>}

      {chartExpenses.length === 0 ? (
        searching ? (
          <EmptyState icon={Search} title="No matches" subtitle="Try a different note, category, or amount." />
        ) : (
          <EmptyState
            icon={CalendarDays}
            title={`No expenses in ${monthFullLabel(month)}`}
            subtitle="Try another month using the arrows above."
          />
        )
      ) : (
        <>
          {tab === 'overview' && (
            <>
              {nudge && <SmartNudge>{nudge}</SmartNudge>}

              {categoryData.length > 0 && (
                <CategorySplitChart expenses={chartExpenses} data={categoryData} symbol={symbol} monthKey={month} />
              )}

              {categoryData.length > 0 && (
                <div className="surface-card rounded-[22px] p-4">
                  <SectionHeader
                    title="Where it went"
                    subtitle={`${formatCurrency(monthTotal, symbol)} across ${categoryData.length} categories`}
                  />
                  <div className="mt-3 space-y-2.5">
                    {categoryData.slice(0, 5).map((c, i) => {
                      const cat = categories.find((x) => x.id === c.id);
                      const Icon = getCategoryIcon(cat?.icon);
                      const pct = monthTotal > 0 ? (c.value / monthTotal) * 100 : 0;
                      return (
                        <div key={c.id} className="flex items-center gap-2.5">
                          <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]"
                            style={{ backgroundColor: `${c.color}1f` }}
                          >
                            <Icon className="h-3.5 w-3.5" style={{ color: c.color }} strokeWidth={2.2} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate text-[12.5px] font-medium">{c.name}</span>
                              <span className="tnum shrink-0 text-[12px] font-medium">{formatCurrency(c.value, symbol)}</span>
                            </div>
                            <ProgressBar className="mt-1" value={pct} height="h-[3px]" delay={i * 0.05} />
                          </div>
                          <span className="tnum w-8 shrink-0 text-right text-[10.5px] text-muted-foreground">
                            {pct.toFixed(0)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'trends' && (
            <>
              <Card className="rounded-[22px] p-4">
                <SectionHeader title="Monthly trend" subtitle="Last six months" />
                <div className="mt-3">
                  <MonthlyTrendChart data={trendData} symbol={symbol} selectedKey={month} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3">
                  <div>
                    <p className="overline">Average</p>
                    <p className="amount-lg mt-1 text-[15px]">{formatCurrency(trendSummary.avg, symbol)}</p>
                  </div>
                  <div className="text-right">
                    <p className="overline">Highest</p>
                    <p className="amount-lg mt-1 text-[15px]">{formatCurrency(trendSummary.peak.total, symbol)}</p>
                    <p className="text-[10px] text-muted-foreground">{trendSummary.peak.fullLabel}</p>
                  </div>
                </div>
              </Card>

              {nudge && <SmartNudge>{nudge}</SmartNudge>}
            </>
          )}

          {tab === 'compare' && (
            <>
              <Card className="rounded-[22px] p-4">
                <SectionHeader
                  title="Member comparison"
                  subtitle={`${members.length} ${members.length === 1 ? 'member' : 'members'} · ${formatCurrency(monthTotal, symbol)}`}
                />
                <div className="mt-3">
                  <MemberComparisonChart data={memberData} symbol={symbol} monthKey={month} />
                </div>
              </Card>

              <div className="surface-card rounded-[22px] p-2">
                {memberData.map((m, i) => {
                  const pct = monthTotal > 0 ? (m.total / monthTotal) * 100 : 0;
                  return (
                    <div key={`${m.full}-${i}`} className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.06] bg-primary/10 text-[12.5px] font-semibold text-primary">
                        {(m.full || '?')[0].toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[13px] font-medium">{m.full}</span>
                          <span className="tnum shrink-0 text-[12.5px] font-medium">{formatCurrency(m.total, symbol)}</span>
                        </div>
                        <ProgressBar className="mt-1.5" value={pct} height="h-[3px]" delay={i * 0.05} />
                      </div>
                      <span className="tnum w-9 shrink-0 text-right text-[10.5px] text-muted-foreground">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  );
                })}
                {memberData.length === 0 && (
                  <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">
                    <Users className="mx-auto mb-2 h-4 w-4 opacity-50" />
                    No member data for this month.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 rounded-2xl border border-border/60 px-3.5 py-3">
                <TrendingUp className="h-4 w-4 shrink-0 text-primary" />
                <p className="text-[11.5px] leading-snug text-muted-foreground">
                  Highest spender is highlighted in amber in the chart above.
                </p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}