import MonthlyFlow from '@/components/MonthlyFlow';
import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, FileText, Sheet, Sparkles, Landmark, Banknote, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/EmptyState';
import { SkeletonPage } from '@/components/Skeleton';
import ExpenseSearchBar from '@/components/ExpenseSearchBar';
import PullToRefresh from '@/components/PullToRefresh';
import { filterExpenses, isSearching } from '@/lib/expenseSearch';
import { applyExpenseFilters, hasActiveFilters, monthDateBounds, EMPTY_FILTERS } from '@/lib/expenseFilters';
import ExpenseFilterBar from '@/components/ExpenseFilterBar';

import { exportExpensesCsv } from '@/lib/exportExpensesCsv';
import { monthFullLabel, shiftMonthKey } from '@/lib/format';
import {
  useCurrentUser, useFamilyGroup, useFamilyMembers, useCategories, useExpenses, useRefreshFamily, useCategoryBudgets,
} from '@/hooks/useFamilyData';
import CategoryBudgetsCard from '@/components/budgets/CategoryBudgetsCard';
import { limitMapForMonth } from '@/lib/categoryBudget';
import { formatCurrency, inMonth } from '@/lib/format';
import { useMonthParam } from '@/hooks/useMonthParam';
import MonthNavigator from '@/components/MonthNavigator';
import { staggerContainer, staggerItem } from '@/lib/motion';
import AiInsights from '@/components/ai/AiInsights';
import NotificationBell from '@/components/NotificationBell';
import ThemeModeButton from '@/components/ThemeModeButton';
import PageHeader from '@/components/ui-kit/PageHeader';
import SectionHeader from '@/components/ui-kit/SectionHeader';
import SegmentedControl from '@/components/ui-kit/SegmentedControl';
import StatTile from '@/components/ui-kit/StatTile';
import TransactionRow from '@/components/ui-kit/TransactionRow';
import SpendHeroCard from '@/components/home/SpendHeroCard';
import MonthlyBudgetCard from '@/components/home/MonthlyBudgetCard';
import CategoryBreakdown from '@/components/home/CategoryBreakdown';
import MemberBreakdown from '@/components/home/MemberBreakdown';
import { getDisplayName } from '@/lib/displayName';

const VIEWS = [
  { value: 'family', label: 'Family' },
  { value: 'mine', label: 'Mine' },
  { value: 'compare', label: 'Compare' },
];

export default function Home() {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const { data: group, isLoading: groupLoading } = useFamilyGroup(user?.family_group_id);
  const { data: members = [], isLoading: membersLoading } = useFamilyMembers(user?.family_group_id);
  const { data: categories = [] } = useCategories(user?.family_group_id);
  const { data: expenses = [], isLoading: expensesLoading } = useExpenses(user?.family_group_id);
  const { data: budgets = [] } = useCategoryBudgets(user?.family_group_id);
  const [view, setView] = useState('family');
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const { month, setMonth, shift } = useMonthParam();
  const queryClient = useQueryClient();
  const refreshFamily = useRefreshFamily();
  const handleRefresh = async () => {
    refreshFamily();
    await Promise.all([
      queryClient.refetchQueries({ queryKey: ['expenses', user?.family_group_id] }),
      queryClient.refetchQueries({ queryKey: ['categories', user?.family_group_id] }),
    ]);
  };

  const handleExportPdf = async () => {
    const { exportExpensesPdf } = await import('@/lib/exportExpensesPdf');
    await exportExpensesPdf({
      expenses: searching ? filterExpenses(historyExpenses, search, categories) : historyExpenses,
      categories,
      members,
      group,
      monthLabel: monthFullLabel(month),
    });
  };

  const handleExportCsv = () => {
    return exportExpensesCsv({
      expenses: searching ? filterExpenses(historyExpenses, search, categories) : historyExpenses,
      categories,
      members,
      group,
      monthLabel: monthFullLabel(month),
    });
  };

  const symbol = group?.currency_symbol || '₹';

  const monthExpenses = useMemo(() => expenses.filter((e) => inMonth(e.date, month)), [expenses, month]);

  // Scope expenses to the selected tab: "mine" = only the authenticated user's
  // expenses (matched by the platform-set created_by_id), "family" = all family expenses.
  const scopedExpenses = useMemo(
    () => (view === 'mine' ? monthExpenses.filter((e) => e.created_by_id === user?.id) : monthExpenses),
    [monthExpenses, view, user]
  );
  const searching = isSearching(search);
  const filtersActive = hasActiveFilters(filters);
  const dateBounds = useMemo(() => monthDateBounds(month), [month]);
  // Filters narrow the history list only — the month totals, budgets and
  // category breakdown above stay a complete picture of the month.
  const historyExpenses = useMemo(
    () => applyExpenseFilters(scopedExpenses, filters),
    [scopedExpenses, filters]
  );

  // A range picked in one month would silently hide everything in another, so
  // switching month drops only the dates and keeps category/member.
  useEffect(() => {
    setFilters((f) => (f.from || f.to ? { ...f, from: '', to: '' } : f));
  }, [month]);

  const familyTotal = useMemo(
    () => monthExpenses.reduce((s, e) => s + e.amount, 0),
    [monthExpenses]
  );
  const myTotal = useMemo(
    () => monthExpenses.filter((e) => e.created_by_id === user?.id).reduce((s, e) => s + e.amount, 0),
    [monthExpenses, user]
  );
  const scopedTotal = useMemo(
    () => scopedExpenses.reduce((s, e) => s + e.amount, 0),
    [scopedExpenses]
  );

  // Previous month, same scope — powers the "vs last month" delta.
  const prevScopedTotal = useMemo(() => {
    const prevMonth = shiftMonthKey(month, -1);
    const list = expenses.filter((e) => inMonth(e.date, prevMonth));
    const scoped = view === 'mine' ? list.filter((e) => e.created_by_id === user?.id) : list;
    return scoped.reduce((s, e) => s + e.amount, 0);
  }, [expenses, month, view, user]);

  const delta = prevScopedTotal > 0 ? ((scopedTotal - prevScopedTotal) / prevScopedTotal) * 100 : null;

  // Six-month trailing spend for the hero sparkline (same scope as the tab).
  const sparkValues = useMemo(() => {
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const key = shiftMonthKey(month, -i);
      const list = expenses.filter((e) => inMonth(e.date, key));
      const scoped = view === 'mine' ? list.filter((e) => e.created_by_id === user?.id) : list;
      out.push(scoped.reduce((s, e) => s + e.amount, 0));
    }
    return out;
  }, [expenses, month, view, user]);

  const budgetLimits = useMemo(
    () => limitMapForMonth(budgets, categories, month),
    [budgets, categories, month]
  );

  const categoryTotals = useMemo(() => {
    const map = {};
    scopedExpenses.forEach((e) => {
      map[e.category_id] = (map[e.category_id] || 0) + e.amount;
    });
    return categories
      .map((c) => ({ ...c, total: map[c.id] || 0 }))
      .filter((c) => c.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [scopedExpenses, categories]);

  const memberTotals = useMemo(() => {
    return members.map((m) => ({
      ...m,
      total: monthExpenses.filter((e) => e.created_by_id === m.user_id).reduce((s, e) => s + e.amount, 0),
    }));
  }, [members, monthExpenses]);

  const loading = groupLoading || membersLoading || expensesLoading;

  const firstName = (getDisplayName(user) || '').split(' ')[0];

  const budget = Number(group?.monthly_budget) || 0;
  const budgetPct = budget > 0 ? (scopedTotal / budget) * 100 : 0;
  const budgetTone = budgetPct >= 100 ? 'danger' : budgetPct >= 80 ? 'warning' : 'primary';

  if (loading) {
    return <SkeletonPage />;
  }

  return (
    <PullToRefresh onRefresh={handleRefresh}>
    <motion.div
      variants={staggerContainer(0.05)}
      initial="initial"
      animate="animate"
      className="home-stack space-y-4"
    >
      <motion.div variants={staggerItem}>
        <PageHeader
          eyebrow={group?.name}
          title={firstName ? `Hi, ${firstName}` : 'Overview'}

          actions={
            <>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate('/assistant')}
                aria-label="Open FamPocket assistant"
                className="h-9 w-9 rounded-xl bg-primary/12 text-primary hover:bg-primary/20"
              >
                <Sparkles className="w-4 h-4" />
              </Button>
              <NotificationBell className="w-9 h-9" />
              <ThemeModeButton className="w-9 h-9" />
            </>
          }
        />
      </motion.div>

      <motion.div variants={staggerItem} className="home-controls space-y-2">
        <MonthNavigator month={month} onPrev={() => shift(-1)} onNext={() => shift(1)} onPick={setMonth} />
        <SegmentedControl options={VIEWS} value={view} onChange={setView} />
      </motion.div>

      {/* Hero: the one number that matters */}
      <motion.div variants={staggerItem}>
        <SpendHeroCard
          label={view === 'mine' ? 'My spending' : 'Total spent'}
          total={scopedTotal}
          symbol={symbol}
          delta={delta}
          share={view !== 'mine' ? `Your share ${formatCurrency(myTotal, symbol)}` : null}
          sparkValues={sparkValues}
        />
      </motion.div>

      <MonthlyFlow group={group} month={month} spent={scopedTotal} userId={view === 'mine' ? user?.id : ''} />
      {/* Current balances — compact, always visible */}
      <motion.div variants={staggerItem} className="grid grid-cols-2 gap-2.5">
        <StatTile icon={Landmark} label="Bank" value={group?.bank_balance} prefix={symbol} decimals={2} tone="primary" />
        <StatTile icon={Banknote} label="Cash" value={group?.cash_balance} prefix={symbol} decimals={2} tone="success" />
      </motion.div>

      {/* This month's budget */}
      {view !== 'compare' && (
        <motion.div variants={staggerItem}>
          <MonthlyBudgetCard
            spent={scopedTotal}
            budget={budget}
            symbol={symbol}
            onAdjust={() => navigate('/settings')}
          />
        </motion.div>
      )}

      {/* Per-category monthly budgets */}
      {view !== 'compare' && (
        <motion.div variants={staggerItem}>
          <CategoryBudgetsCard
            categories={categories}
            budgets={budgets}
            expenses={scopedExpenses}
            month={month}
            symbol={symbol}
            view={view}
          />
        </motion.div>
      )}

      {/* AI insights — data-driven, grounded in real numbers */}
      {view !== 'compare' && (
        <motion.div variants={staggerItem}>
          <AiInsights expenses={expenses} categories={categories} group={group} user={user} symbol={symbol} />
        </motion.div>
      )}

      {/* Compare view */}
      {view === 'compare' ? (
        <motion.div key={month} variants={staggerItem}>
          <MemberBreakdown members={memberTotals} familyTotal={familyTotal} symbol={symbol} month={month} />
        </motion.div>
      ) : (
        <>
          {/* Category breakdown */}
          <motion.div key={month} variants={staggerItem}>
            <CategoryBreakdown
              rows={categoryTotals}
              limits={budgetLimits}
              symbol={symbol}
              onAddExpense={() => navigate('/add-expense')}
            />
          </motion.div>

          {/* Search + filters + history */}
          <motion.div variants={staggerItem} className="space-y-3">
            <SectionHeader
              title={searching || filtersActive ? `Results (${search ? filterExpenses(historyExpenses, search, categories).length : historyExpenses.length})` : showAll ? 'History' : 'Recent expenses'}
              subtitle={searching || filtersActive ? 'Matching your search' : `${scopedExpenses.length} entries this month`}
              action={
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleExportPdf().catch(() => alert('Could not export PDF. Try again.'))}
                    disabled={historyExpenses.length === 0}
                    aria-label="Export expenses as PDF"
                    className="press flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportCsv().catch(() => alert('Could not export CSV. Try again.'))}
                    disabled={historyExpenses.length === 0}
                    aria-label="Export expenses as CSV"
                    className="press flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                  >
                    <Sheet className="w-4 h-4" />
                  </button>
                </div>
              }
            />

            <div className="sticky top-0 z-20 -mx-4 bg-background/85 px-4 py-1.5 backdrop-blur-xl md:mx-0 md:px-0">
              <ExpenseSearchBar value={search} onChange={setSearch} />
            </div>

            <ExpenseFilterBar
              categories={categories}
              members={members}
              currentUserId={user?.id}
              value={filters}
              onChange={setFilters}
              onClear={() => setFilters(EMPTY_FILTERS)}
              active={filtersActive}
              minDate={dateBounds.min}
              maxDate={dateBounds.max}
            />

            {(() => {
              const results = searching
                ? filterExpenses(historyExpenses, search, categories)
                : historyExpenses;
              const recentExpenses = searching || showAll ? results : results.slice(0, 5);
              if (recentExpenses.length === 0) {
                if (!searching && !filtersActive) return null;
                return (
                  <EmptyState
                    icon={Search}
                    title="No matches"
                    subtitle={
                      searching
                        ? 'Try a different note, category, or amount.'
                        : 'No expenses match these filters.'
                    }
                    action={
                      filtersActive ? (
                        <Button variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>
                          Clear filters
                        </Button>
                      ) : undefined
                    }
                  />
                );
              }
              return (
                <motion.div key={'recent-' + month} variants={staggerItem}>
                  <div className="surface-card rounded-[22px] p-2">
                    {recentExpenses.map((e) => {
                      const cat = categories.find((c) => c.id === e.category_id);
                      const member = members.find((m) => m.user_id === e.created_by_id);
                      const mine = e.created_by_id === user?.id;
                      const canEdit = mine || members.some((m) => m.user_id === user?.id && m.role === 'admin');
                      return (
                        <TransactionRow
                          key={e.id}
                          expense={{ ...e, category_name: e.category_name || cat?.name }}
                          category={cat}
                          memberLabel={mine ? 'You' : member?.user_name}
                          mine={mine}
                          symbol={symbol}
                          onEdit={canEdit ? () => navigate(`/edit-expense/${e.id}`) : undefined}
                        />
                      );
                    })}
                  </div>

                  {!searching && results.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setShowAll((v) => !v)}
                      className="press mt-2 flex w-full items-center justify-center gap-1 rounded-2xl border border-border/70 py-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                    >
                      {showAll ? 'Show less' : `See all ${results.length} expenses`}
                      <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showAll ? '-rotate-90' : ''}`} />
                    </button>
                  )}
                </motion.div>
              );
            })()}
          </motion.div>
        </>
      )}
    </motion.div>
    </PullToRefresh>
  );
}