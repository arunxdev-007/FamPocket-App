// Filtering helpers for the expense history list (Home). Filters narrower than
// the month scope: the month stays the outer boundary, these run inside it.

export const EMPTY_FILTERS = { categoryId: 'all', memberUserId: 'all', from: '', to: '' };

// `date` is stored date-only (YYYY-MM-DD), so plain string comparison is the
// correct, timezone-free way to test a range.
function dayKey(iso) {
  return String(iso || '').slice(0, 10);
}

export function hasActiveFilters(filters) {
  if (!filters) return false;
  return (
    (filters.categoryId && filters.categoryId !== 'all') ||
    (filters.memberUserId && filters.memberUserId !== 'all') ||
    !!filters.from ||
    !!filters.to
  );
}

export function applyExpenseFilters(expenses, filters) {
  if (!Array.isArray(expenses)) return [];
  if (!hasActiveFilters(filters)) return expenses;

  const { categoryId, memberUserId, from, to } = filters;
  return expenses.filter((e) => {
    if (categoryId && categoryId !== 'all' && e.category_id !== categoryId) return false;
    if (memberUserId && memberUserId !== 'all' && e.created_by_id !== memberUserId) return false;
    const day = dayKey(e.date);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  });
}

// First and last day of a YYYY-MM month, for the date inputs' min/max.
export function monthDateBounds(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    min: `${monthKey}-01`,
    max: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}