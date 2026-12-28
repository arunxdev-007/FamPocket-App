import { formatMonthKey, inMonth, shiftMonthKey } from '@/lib/format';

// Budget states shared by every budget surface.
// normal: under 80% Â· warning: 80â€“100% Â· exceeded: over 100%
export function budgetState(pct) {
  if (!Number.isFinite(pct)) return 'normal';
  if (pct > 100) return 'exceeded';
  if (pct >= 80) return 'warning';
  return 'normal';
}

// Effective limit for a category in a given month.
// A CategoryBudget record applies to its own month and every later month until
// a newer record supersedes it (so a limit set once keeps working every month,
// and a month can be given its own limit without touching earlier months).
// Categories that predate per-category budgets fall back to their stored
// default limit, so existing data keeps working.
export function effectiveLimit(budgets, category, month) {
  const categoryId = category?.id;
  if (!categoryId) return 0;
  let best = null;
  for (const b of budgets || []) {
    if (b.category_id !== categoryId) continue;
    if (!b.month_key || b.month_key > month) continue;
    if (
      !best ||
      b.month_key > best.month_key ||
      (b.month_key === best.month_key && String(b.updated_date || '') > String(best.updated_date || ''))
    ) {
      best = b;
    }
  }
  if (best) return Math.max(0, Number(best.amount) || 0);
  return Math.max(0, Number(category?.budget_limit) || 0);
}

export function limitMapForMonth(budgets, categories, month) {
  const map = {};
  (categories || []).forEach((c) => {
    map[c.id] = effectiveLimit(budgets, c, month);
  });
  return map;
}

export function monthSpendByCategory(expenses, month) {
  const map = {};
  (expenses || []).forEach((e) => {
    if (!inMonth(e.date, month)) return;
    map[e.category_id] = (map[e.category_id] || 0) + (Number(e.amount) || 0);
  });
  return map;
}

// Every category that has a limit for the month, with its spending, remaining
// amount, usage percentage and state. Most-used first so problems lead.
export function buildBudgetRows({ categories, budgets, expenses, month }) {
  const spentByCategory = monthSpendByCategory(expenses, month);
  return (categories || [])
    .map((category) => {
      const limit = effectiveLimit(budgets, category, month);
      if (!(limit > 0)) return null;
      const spent = spentByCategory[category.id] || 0;
      const pct = (spent / limit) * 100;
      return { category, limit, spent, remaining: limit - spent, pct, state: budgetState(pct) };
    })
    .filter(Boolean)
    .sort((a, b) => b.pct - a.pct);
}

export function summarizeBudgetRows(rows = []) {
  const totalLimit = rows.reduce((s, r) => s + r.limit, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spent, 0);
  const over = rows
    .filter((r) => r.spent > r.limit)
    .sort((a, b) => b.spent - b.limit - (a.spent - a.limit));
  return {
    totalLimit,
    totalSpent,
    remaining: totalLimit - totalSpent,
    topOver: over[0] || null,
    overCount: over.length,
  };
}

// Consecutive months (ending at `month`) in which the category went over its
// limit. Returns 0 when there is no limit or the current month is within budget,
// so the insight only appears when there really is a streak.
export function exceededStreak({ expenses, budgets, category, month, maxMonths = 12 }) {
  if (!category) return 0;
  const totals = {};
  (expenses || []).forEach((e) => {
    const k = formatMonthKey(e.date);
    totals[k] = (totals[k] || 0) + (Number(e.amount) || 0);
  });
  let streak = 0;
  let key = month;
  for (let i = 0; i < maxMonths; i += 1) {
    const limit = effectiveLimit(budgets, category, key);
    if (!(limit > 0)) break;
    if ((totals[key] || 0) > limit) {
      streak += 1;
      key = shiftMonthKey(key, -1);
    } else {
      break;
    }
  }
  return streak;
}

// Spending for one category in one month â€” used to check a budget right after
// an expense is added.
export function categoryMonthSpent(expenses, categoryId, month, excludeId) {
  return (expenses || []).reduce((sum, e) => {
    if (e.id === excludeId) return sum;
    if (e.category_id !== categoryId) return sum;
    if (!inMonth(e.date, month)) return sum;
    return sum + (Number(e.amount) || 0);
  }, 0);
}