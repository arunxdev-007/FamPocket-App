export function formatCurrency(amount, symbol = '₹') {
  const n = Number(amount) || 0;
  const formatted = n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return `${symbol}${formatted}`;
}

export function formatMonthKey(dateStr) {
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr.slice(0, 7);
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

export function currentMonthKey() {
  return formatMonthKey(new Date().toISOString());
}

export function inCurrentMonth(dateStr) {
  return formatMonthKey(dateStr) === currentMonthKey();
}

export function shiftMonthKey(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function inMonth(dateStr, key) {
  return formatMonthKey(dateStr) === key;
}

export function monthFullLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function getMonthName(date = new Date()) {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

// Server timestamps are UTC but arrive without a timezone designator, so JS would
// parse them as local time and shift the displayed clock. Force UTC interpretation.
function asUtcDate(iso) {
  if (!iso) return null;
  const hasTimezone = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  return new Date(hasTimezone ? iso : `${iso}Z`);
}

// Shows the expense's recorded date plus the time it was logged (from created_date).
// The expense `date` field is date-only, so the time comes from the record timestamp.
export function formatExpenseDateTime(dateStr, createdStr) {
  const datePart = new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const created = asUtcDate(createdStr);
  const timePart = created
    ? created.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : '';
  return timePart ? `${datePart}, ${timePart}` : datePart;
}