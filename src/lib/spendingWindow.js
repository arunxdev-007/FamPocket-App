import { formatMonthKey, shiftMonthKey } from './format.js';

// Preserve the order of additions and the original month-key rules. Search,
// day and category filters are history controls, never inputs to the totals.
export function spendingWindow(expenses, month, userId) {
  const months = new Map();
  for (let i = 0; i < 6; i++) months.set(shiftMonthKey(month, i - 5), i);
  const family = Array(6).fill(0);
  const mine = Array(6).fill(0);
  const rows = [];
  const personal = [];
  const byMember = new Map();
  for (const row of expenses) {
    const index = months.get(formatMonthKey(row.date));
    if (index === undefined) continue;
    family[index] += row.amount;
    const own = row.created_by_id === userId;
    if (own) mine[index] += row.amount;
    if (index !== 5) continue;
    rows.push(row);
    if (own) personal.push(row);
    const id = row.created_by_id;
    byMember.set(id, (byMember.get(id) ?? 0) + row.amount);
  }
  return { family, mine, rows, personal, byMember };
}
