// Canonical expense ordering: newest â†’ oldest by the expense's own date and
// logged time. The `date` field is date-only, so several expenses share a day;
// the record's creation timestamp carries the time of day and is the secondary
// key. Database document order and created_date alone are never used as the
// primary order.

function toMs(iso) {
  if (!iso) return 0;
  const hasTimezone = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const t = new Date(hasTimezone ? iso : `${iso}Z`).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function compareExpensesDesc(a, b) {
  const ad = String(a?.date || '').slice(0, 10);
  const bd = String(b?.date || '').slice(0, 10);
  if (ad !== bd) return ad < bd ? 1 : -1; // later date first
  const ac = toMs(a?.created_date);
  const bc = toMs(b?.created_date);
  if (ac !== bc) return bc - ac; // later logged time first
  return String(b?.id || '').localeCompare(String(a?.id || '')); // stable tie-break
}

export function sortExpensesDesc(expenses) {
  if (!Array.isArray(expenses)) return [];
  return [...expenses].sort(compareExpensesDesc);
}