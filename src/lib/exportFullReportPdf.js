import { shareFile } from './shareFile';
import { jsPDF } from 'jspdf';
import { formatCurrency } from '@/lib/format';

const PAYMENT_LABELS = { cash: 'Cash', card: 'Card', upi: 'UPI', bank_transfer: 'Bank', other: 'Other' };

// Brand colors (Fampocket teal-ish)
/** @type {Record<string, [number, number, number]>} */
const C = {
  primary: [22, 120, 110],      // teal
  primaryDark: [14, 90, 82],
  accent: [220, 245, 242],
  text: [33, 41, 46],
  muted: [120, 130, 138],
  border: [215, 220, 226],
  rowAlt: [248, 250, 252],
  white: [255, 255, 255],
};

const formatDateOnly = (d) => {
  if (!d) return '—';
  const date = new Date(d);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// Builds a professional multi-page expense report PDF and downloads it.
export function exportFullReportPdf({ expenses, categories, members, group }) {
  const symbol = group?.currency === 'INR' || !group?.currency ? 'INR ' : group.currency + ' ';
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;

  const today = new Date();
  const genDate = today.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  const fileNameDate = today.toISOString().slice(0, 10);

  // --- Precompute data ---
  const sorted = [...expenses].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const totalSpent = sorted.reduce((s, e) => s + e.amount, 0);

  const catMap = {};
  sorted.forEach((e) => {
    const name = e.category_name || categories.find((c) => c.id === e.category_id)?.name || 'Uncategorized';
    if (!catMap[name]) catMap[name] = { count: 0, total: 0 };
    catMap[name].count += 1;
    catMap[name].total += e.amount;
  });
  const catRows = Object.entries(catMap)
    .map(([name, v]) => ({ name, ...v, pct: totalSpent > 0 ? (v.total / totalSpent) * 100 : 0 }))
    .sort((a, b) => b.total - a.total);
  const topCategory = catRows[0]?.name || '—';

  const memberName = (id) => members.find((m) => m.user_id === id)?.user_name || 'You';
  const bankBalance = Number(group?.bank_balance) || 0;
  const cashBalance = Number(group?.cash_balance) || 0;

  // --- Helpers ---
  const setColor = ([r, g, b]) => doc.setTextColor(r, g, b);
  const setFill = ([r, g, b]) => doc.setFillColor(r, g, b);
  const setDraw = ([r, g, b]) => doc.setDrawColor(r, g, b);

  let page = 1;
  let y = margin;

  const ensureSpace = (needed) => {
    if (y + needed > pageHeight - margin - 24) {
      addFooter();
      doc.addPage();
      page += 1;
      y = margin;
      addPageHeader();
    }
  };

  const addPageHeader = () => {
    // Thin top brand bar
    setFill(C.primary);
    doc.rect(0, 0, pageWidth, 4, 'F');
  };

  const addFooter = () => {
    setDraw(C.border);
    doc.setLineWidth(0.5);
    doc.line(margin, pageHeight - 30, pageWidth - margin, pageHeight - 30);
    setColor(C.muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('FamPocket · Expense Report', margin, pageHeight - 18);
    doc.text(`Generated ${genDate}`, pageWidth / 2, pageHeight - 18, { align: 'center' });
    doc.text(`Page ${page}`, pageWidth - margin, pageHeight - 18, { align: 'right' });
  };

  // --- Cover / title ---
  addPageHeader();
  setFill(C.primary);
  doc.rect(margin, y, contentWidth, 54, 'F');
  setColor(C.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('FamPocket', margin + 16, y + 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('Expense Report', margin + 16, y + 44);
  y += 54 + 14;

  // Meta line
  setColor(C.muted);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const metaLines = [
    `Family: ${group?.name || '—'}`,
    `Generated: ${genDate}`,
    `Period: All recorded expenses (${sorted.length} transactions)`,
  ];
  metaLines.forEach((ml) => {
    doc.text(ml, margin, y);
    y += 14;
  });
  y += 6;

  if (sorted.length === 0) {
    ensureSpace(40);
    setFill(C.accent);
    doc.roundedRect(margin, y, contentWidth, 36, 6, 6, 'F');
    setColor(C.primaryDark);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text('No expense data available to export.', margin + 14, y + 22);
    y += 50;
    addFooter();
    return shareFile(doc.output('blob'), `Fampocket_Expense_Report_${fileNameDate}.pdf`);
    return;
  }

  // --- Summary cards ---
  ensureSpace(90);
  setColor(C.text);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Summary', margin, y);
  y += 8;

  const cards = [
    { label: 'Total Spent', value: formatCurrency(totalSpent, symbol) },
    { label: 'Transactions', value: String(sorted.length) },
    { label: 'Top Category', value: topCategory },
    { label: 'Bank Balance', value: formatCurrency(bankBalance, symbol) },
    { label: 'Cash Balance', value: formatCurrency(cashBalance, symbol) },
  ];
  const cardW = (contentWidth - 4 * 8) / 5;
  cards.forEach((c, i) => {
    const cx = margin + i * (cardW + 8);
    setFill(C.rowAlt);
    doc.roundedRect(cx, y, cardW, 54, 6, 6, 'F');
    setColor(C.muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const labelLines = doc.splitTextToSize(c.label.toUpperCase(), cardW - 10);
    doc.text(labelLines[0], cx + 8, y + 14);
    setColor(C.primaryDark);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const valLines = doc.splitTextToSize(c.value, cardW - 10);
    doc.text(valLines[0], cx + 8, y + 34);
  });
  y += 54 + 18;

  // --- Category breakdown table ---
  ensureSpace(40);
  setColor(C.text);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Category Breakdown', margin, y);
  y += 8;

  const catCols = [
    { key: 'name', label: 'Category', w: contentWidth * 0.34 },
    { key: 'count', label: 'Transactions', w: contentWidth * 0.2, align: 'center' },
    { key: 'total', label: 'Total Amount', w: contentWidth * 0.23, align: 'right' },
    { key: 'pct', label: '% of Spending', w: contentWidth * 0.23, align: 'right' },
  ];

  const drawCatHeader = () => {
    setFill(C.primary);
    doc.rect(margin, y - 12, contentWidth, 18, 'F');
    setColor(C.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    let x = margin + 6;
    catCols.forEach((c) => {
      const align = c.align === 'right' ? 'right' : c.align === 'center' ? 'center' : 'left';
      const tx = c.align === 'right' ? x + c.w - 6 : c.align === 'center' ? x + c.w / 2 : x;
      doc.text(c.label.toUpperCase(), tx, y, { align });
      x += c.w;
    });
    y += 18 - 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
  };
  drawCatHeader();

  catRows.forEach((row, idx) => {
    ensureSpace(20);
    if (idx % 2 === 1) {
      setFill(C.rowAlt);
      doc.rect(margin, y - 12, contentWidth, 18, 'F');
    }
    setColor(C.text);
    let x = margin + 6;
    catCols.forEach((c) => {
      let val = row[c.key];
      if (c.key === 'total') val = formatCurrency(val, symbol);
      if (c.key === 'pct') val = `${val.toFixed(1)}%`;
      const text = doc.splitTextToSize(String(val), c.w - 10)[0];
      const align = c.align === 'right' ? 'right' : c.align === 'center' ? 'center' : 'left';
      const tx = c.align === 'right' ? x + c.w - 6 : c.align === 'center' ? x + c.w / 2 : x;
      doc.text(text, tx, y, { align });
      x += c.w;
    });
    y += 18;
  });
  y += 14;

  // --- Transactions table ---
  ensureSpace(40);
  setColor(C.text);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Transaction History', margin, y);
  y += 8;

  const txCols = [
    { key: 'date', label: 'Date', w: 70 },
    { key: 'note', label: 'Description', w: 150 },
    { key: 'category', label: 'Category', w: 95 },
    { key: 'by', label: 'Member', w: 80 },
    { key: 'method', label: 'Method', w: 55 },
    { key: 'amount', label: 'Amount', w: 50, align: 'right' },
  ];

  const drawTxHeader = () => {
    setFill(C.primary);
    doc.rect(margin, y - 12, contentWidth, 18, 'F');
    setColor(C.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    let x = margin + 6;
    txCols.forEach((c) => {
      const align = c.align === 'right' ? 'right' : 'left';
      const tx = c.align === 'right' ? x + c.w - 6 : x;
      doc.text(c.label.toUpperCase(), tx, y, { align });
      x += c.w;
    });
    y += 18 - 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
  };

  const drawTxRow = (e, idx) => {
    const values = {
      date: formatDateOnly(e.date),
      note: e.note || '—',
      category: e.category_name || categories.find((c) => c.id === e.category_id)?.name || '—',
      by: memberName(e.created_by_id),
      method: PAYMENT_LABELS[e.payment_method] || 'Other',
      amount: formatCurrency(e.amount, symbol),
    };
    if (idx % 2 === 1) {
      setFill(C.rowAlt);
      doc.rect(margin, y - 12, contentWidth, 18, 'F');
    }
    setColor(C.text);
    let x = margin + 6;
    txCols.forEach((c) => {
      const val = String(values[c.key]);
      const text = doc.splitTextToSize(val, c.w - 10)[0];
      const align = c.align === 'right' ? 'right' : 'left';
      const tx = c.align === 'right' ? x + c.w - 6 : x;
      doc.text(text, tx, y, { align });
      x += c.w;
    });
    y += 18;
  };

  drawTxHeader();
  sorted.forEach((e, i) => {
    ensureSpace(20);
    drawTxRow(e, i);
  });

  // Total row under transactions
  ensureSpace(24);
  setDraw(C.primary);
  doc.setLineWidth(1);
  doc.line(margin, y - 6, pageWidth - margin, y - 6);
  setColor(C.primaryDark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL', margin + 6, y + 6);
  const totalX = margin + txCols.slice(0, 5).reduce((s, c) => s + c.w, 0) + txCols[5].w - 6;
  doc.text(formatCurrency(totalSpent, symbol), totalX, y + 6, { align: 'right' });

  addFooter();
  return shareFile(doc.output('blob'), `Fampocket_Expense_Report_${fileNameDate}.pdf`);
}