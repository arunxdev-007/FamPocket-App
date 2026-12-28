// Search helpers shared by Home and Insights.

export function normalizeQuery(q) {
  return (q || '').trim().toLowerCase();
}

export function isSearching(q) {
  return normalizeQuery(q).length > 0;
}

// Match an expense against a query by note, category name, or amount.
export function matchExpense(expense, q, categories) {
  if (!q) return true;
  if (expense.note && String(expense.note).toLowerCase().includes(q)) return true;
  if (expense.category_name && String(expense.category_name).toLowerCase().includes(q)) return true;
  const cat = categories && categories.find((c) => c.id === expense.category_id);
  if (cat && cat.name && String(cat.name).toLowerCase().includes(q)) return true;
  if (expense.amount !== undefined && expense.amount !== null) {
    if (String(expense.amount).includes(q)) return true;
    if (String(Number(expense.amount)).includes(q)) return true;
  }
  return false;
}

export function filterExpenses(expenses, query, categories) {
  const q = normalizeQuery(query);
  if (!q) return expenses;
  return expenses.filter((e) => matchExpense(e, q, categories));
}