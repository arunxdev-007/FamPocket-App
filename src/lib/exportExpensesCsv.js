import { shareFile } from './shareFile';

const PAYMENT_LABELS = { cash: 'Cash', card: 'Card', upi: 'UPI', bank_transfer: 'Bank', other: 'Other' };

function csvEscape(value) {
  let s = String(value ?? '');
  if (/^\s*[=+@-]/.test(s)) s = "'" + s;
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// Builds a CSV of the given expenses and triggers a download.
export function exportExpensesCsv({ expenses, categories, members, group, monthLabel }) {
  const currency = group?.currency || 'INR';
  const headers = ['Date', 'Category', 'Note', 'Member', 'Payment Method', `Amount (${currency})`, 'Recurring'];
  const rows = expenses.map((e) => {
    const cat = categories.find((c) => c.id === e.category_id);
    const member = members.find((m) => m.user_id === e.created_by_id);
    return [
      e.date,
      e.category_name || cat?.name || '',
      e.note || '',
      member?.user_name || 'Former member',
      PAYMENT_LABELS[e.payment_method] || 'Other',
      e.amount,
      e.is_recurring ? 'yes' : 'no',
    ];
  });

  const total = expenses.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100;
  rows.push(['', '', '', '', 'Total', total, '']);

  const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  return shareFile(blob, `expenses-${monthLabel}.csv`);
}
