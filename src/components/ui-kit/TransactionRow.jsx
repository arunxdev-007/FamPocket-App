import { Pencil } from 'lucide-react';
import { getCategoryIcon } from '@/lib/categoryIcons';
import { memo } from 'react';

const PAYMENT_LABEL = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
  bank_transfer: 'Bank',
  other: 'Other',
};

// Compact premium transaction row: icon, title, metadata, amount, edit.
function TransactionRow({ expense, formatters, category, memberLabel, mine, symbol = '₹', onEdit }) {
  const Icon = getCategoryIcon(category?.icon);
  const color = category?.color || '#8A8F98';
  const edited = !!expense.updated_date && !!expense.created_date && expense.updated_date !== expense.created_date;
  const payment = PAYMENT_LABEL[expense.payment_method] || 'Other';

  return (
    <div className="astra-row group flex items-center gap-3 rounded-2xl px-1.5 py-2.5 transition-colors hover:bg-muted/50">
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] ring-1 ring-inset ring-white/[0.04]"
        style={{ backgroundColor: `${color}1f` }}
      >
        <Icon className="h-[18px] w-[18px]" style={{ color }} strokeWidth={2.2} />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium leading-tight">
          {expense.note || expense.category_name || category?.name || 'Expense'}
        </p>
        <p className="mt-1 flex items-center gap-1 truncate text-[11.5px] leading-none text-muted-foreground">
          <span className="truncate">{expense.category_name || category?.name || 'Uncategorised'}</span>
          <span className="opacity-40">·</span>
          <span className="max-w-[40%] truncate">{formatters.timestamp(expense.date, expense.created_date)}</span>
          <span className="truncate">{memberLabel && memberLabel !== 'You' ? `· ${memberLabel}` : ''}</span>
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p className="amount-lg text-[13.5px] leading-tight">{formatters.money(expense.amount, symbol)}</p>
        <div className="mt-1 flex items-center justify-end gap-1">
          {edited && (
            <span className="rounded-full bg-primary/12 px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide text-primary">
              Edited
            </span>
          )}
          <span className="rounded-full bg-muted px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">
            {payment}
          </span>
        </div>
      </div>

      {onEdit && (
        <button
          type="button"
          onClick={() => onEdit(expense.id)}
          aria-label="Edit expense"
          className="press -mr-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground/70 transition-colors hover:bg-muted hover:text-primary"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
export default memo(TransactionRow);
