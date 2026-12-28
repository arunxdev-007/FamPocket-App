import { shareFile } from './shareFile';
import { jsPDF } from 'jspdf';
import { formatCurrency, formatExpenseDateTime } from '@/lib/format';

const PAYMENT_LABELS = { cash: 'Cash', card: 'Card', upi: 'UPI', bank_transfer: 'Bank', other: 'Other' };

// Builds a clean, text-based PDF table of the given expenses and downloads it.
export function exportExpensesPdf({ expenses, categories, members, group, monthLabel }) {
  const symbol = group?.currency === 'INR' || !group?.currency ? 'INR ' : group.currency + ' ';
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = margin;

  // Title block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(group?.name || 'Family Expenses', margin, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(110);
  doc.text(`${monthLabel} · ${expenses.length} entries · Total ${formatCurrency(expenses.reduce((s, e) => s + e.amount, 0), symbol)}`, margin, y);
  y += 24;
  doc.setTextColor(0);

  if (expenses.length === 0) {
    doc.setFontSize(12);
    doc.text('No expenses for this period.', margin, y);
    return shareFile(doc.output('blob'), `expenses-${monthLabel}.pdf`);
    return;
  }

  // Column layout
  const cols = [
    { key: 'date', label: 'Date', w: 110 },
    { key: 'category', label: 'Category', w: 120 },
    { key: 'note', label: 'Note', w: 160 },
    { key: 'by', label: 'By', w: 90 },
    { key: 'method', label: 'Method', w: 70 },
    { key: 'amount', label: 'Amount', w: 70 },
  ];
  const tableLeft = margin;
  const tableRight = pageWidth - margin;
  const rowHeight = 18;

  const drawHeader = () => {
    doc.setFillColor(245, 246, 248);
    doc.rect(tableLeft, y - 12, tableRight - tableLeft, rowHeight, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    let x = tableLeft + 6;
    cols.forEach((c) => {
      doc.text(c.label.toUpperCase(), x, y);
      x += c.w;
    });
    y += rowHeight - 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
  };

  const drawRow = (e) => {
    const cat = categories.find((c) => c.id === e.category_id);
    const member = members.find((m) => m.user_id === e.created_by_id);
    const values = {
      date: formatExpenseDateTime(e.date, e.created_date),
      category: e.category_name || cat?.name || '—',
      note: e.note || '—',
      by: member?.user_name || 'You',
      method: PAYMENT_LABELS[e.payment_method] || 'Other',
      amount: formatCurrency(e.amount, symbol),
    };
    let x = tableLeft + 6;
    cols.forEach((c) => {
      const val = String(values[c.key]);
      const text = doc.splitTextToSize(val, c.w - 8)[0];
      if (c.key === 'amount') {
        doc.text(text, x + c.w - 6, y, { align: 'right' });
      } else {
        doc.text(text, x, y);
      }
      x += c.w;
    });
    y += rowHeight;
  };

  drawHeader();
  expenses.forEach((e) => {
    if (y > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage();
      y = margin;
      drawHeader();
    }
    drawRow(e);
  });

  // Footer line under the table
  y += 6;
  doc.setDrawColor(210);
  doc.line(tableLeft, y, tableRight, y);
  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.text('Total', tableLeft + 6, y);
  doc.text(formatCurrency(expenses.reduce((s, e) => s + e.amount, 0), symbol), tableLeft + cols.slice(0, 5).reduce((s, c) => s + c.w, 0) + 6, y, { align: 'right' });

  return shareFile(doc.output('blob'), `expenses-${monthLabel}.pdf`);
}