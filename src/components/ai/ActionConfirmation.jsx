import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import SheetSelect from '@/components/ui/SheetSelect';
import { AI_PAYMENT_METHODS, resolveCategory } from '@/lib/aiActions';
import { getCategoryIcon } from '@/lib/categoryIcons';
import { Loader2, Check, X, Pencil } from 'lucide-react';

const PAYMENT_LABEL = { cash: 'Cash', card: 'Card', upi: 'UPI', bank_transfer: 'Bank', other: 'Other' };

// Confirmation card shown when the AI proposes a write action. Shows a
// transaction preview with editable fields; only Confirm executes it.
export default function ActionConfirmation({ action, categories, symbol, onConfirm, onCancel, executing }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(action.amount?.toString() || '');
  const [categoryName, setCategoryName] = useState(action.category_name || '');
  const [paymentMethod, setPaymentMethod] = useState(action.payment_method || '');
  const [date, setDate] = useState(action.date || new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState(action.note || '');

  const isDelete = action.type === 'delete_expense';
  const isEdit = action.type === 'edit_expense';

  const resolvedCat = resolveCategory(categories, isEdit ? (action.changes?.category_name || categoryName) : categoryName);
  const Icon = getCategoryIcon(resolvedCat?.icon);

  const preview = {
    amount: amount || (isEdit ? action.changes?.amount : action.amount),
    category: resolvedCat?.name || categoryName || (isEdit ? action.changes?.category_name : action.category_name) || 'â€”',
    payment: isEdit ? (paymentMethod || action.changes?.payment_method) : paymentMethod,
    date: date || action.date,
    note: note || (isEdit ? action.changes?.note : action.note) || '',
  };

  function handleConfirm() {
    if (isDelete) {
      onConfirm({ type: 'delete_expense', expense_id: action.expense_id });
    } else if (isEdit) {
      const changes = {};
      if (amount) changes.amount = Number(amount);
      if (categoryName) changes.category_name = categoryName;
      if (paymentMethod) changes.payment_method = paymentMethod;
      if (date) changes.date = date;
      if (note !== (action.changes?.note ?? '')) changes.note = note;
      onConfirm({ type: 'edit_expense', expense_id: action.expense_id, changes });
    } else {
      onConfirm({
        type: 'create_expense',
        amount: Number(amount) || action.amount,
        category_name: resolvedCat?.name || categoryName,
        payment_method: paymentMethod,
        date,
        note,
      });
    }
  }

  const valid = isDelete || (preview.amount > 0 && (resolvedCat || categoryName) && (isEdit ? true : paymentMethod));

  return (
    <div role="group" aria-label="Review proposed change" aria-busy={executing} className="astra-draft mt-2 rounded-2xl border border-primary/30 bg-accent/40 overflow-hidden">
      <div className="flex items-center gap-2 px-3.5 py-2 bg-primary/10">
        {isDelete ? <X className="w-4 h-4 text-destructive" /> : isEdit ? <Pencil className="w-4 h-4 text-primary" /> : <Check className="w-4 h-4 text-primary" />}
        <span className="text-xs font-semibold">
          {isDelete ? 'Delete expense?' : isEdit ? 'Edit expense?' : 'Add expense?'}
        </span>
        <span className="text-[11px] text-muted-foreground ml-auto">Confirm before saving</span>
      </div>

      <div className="p-3.5">
        {!isDelete && (
          <div className="flex items-center gap-3 mb-3">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${resolvedCat?.color || '#64748b'}1a` }}>
              <Icon className="w-5 h-5" style={{ color: resolvedCat?.color || '#64748b' }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xl font-bold">{symbol}{Number(preview.amount || 0).toLocaleString('en-IN')}</p>
              <p className="text-xs text-muted-foreground truncate">
                {preview.category} Â· {PAYMENT_LABEL[preview.payment] || 'â€”'} Â· {preview.date}
              </p>
              {preview.note && <p className="text-xs text-muted-foreground truncate mt-0.5">{preview.note}</p>}
            </div>
          </div>
        )}

        {isDelete && (
          <p className="text-sm text-muted-foreground">
            This will permanently delete the expense and restore {symbol}{Number(action.amount || 0).toLocaleString('en-IN')} to the {PAYMENT_LABEL[action.payment_method] || 'bank'} balance.
          </p>
        )}

        {editing && !isDelete && (
          <div className="space-y-2.5 mb-3">
            <Input aria-label="Amount" type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="h-10" />
            <SheetSelect
              value={resolvedCat?.id || ''}
              onChange={(id) => {
                const c = categories.find((cc) => cc.id === id);
                setCategoryName(c?.name || '');
              }}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="Category"
              label="Category"
            />
            <SheetSelect
              value={paymentMethod}
              onChange={setPaymentMethod}
              options={AI_PAYMENT_METHODS}
              placeholder="Payment method"
              label="Payment method"
            />
            <Input aria-label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-10" />
            <Input aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="h-10" />
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onCancel} disabled={executing}>
            <X className="w-4 h-4" /> Cancel
          </Button>
          {!isDelete && (
            <Button variant="ghost" size="sm" onClick={() => setEditing((v) => !v)} disabled={executing}>
              <Pencil className="w-4 h-4" /> {editing ? 'Done' : 'Edit'}
            </Button>
          )}
          <Button
            size="sm"
            className="flex-1"
            onClick={handleConfirm}
            disabled={executing || !valid}
            variant={isDelete ? 'destructive' : 'default'}
          >
            {executing ? <Loader2 className="w-4 h-4 animate-spin" /> : isDelete ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
            {isDelete ? 'Delete' : isEdit ? 'Update' : 'Confirm'}
          </Button>
        </div>
      </div>
    </div>
  );
}