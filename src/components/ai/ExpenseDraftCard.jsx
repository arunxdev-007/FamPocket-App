import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SheetSelect from '@/components/ui/SheetSelect';
import { getCategoryIcon } from '@/lib/categoryIcons';
import { AI_PAYMENT_METHODS } from '@/lib/aiActions';
import { Loader2, Check, X, Tag } from 'lucide-react';

const PAYMENT_LABEL = { cash: 'Cash', card: 'Card', upi: 'UPI', bank_transfer: 'Bank', other: 'Other' };

function fmtAmount(n) {
  return (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

// Compact, always-editable expense form rendered inside the AI chat for
// create_expense drafts. The parent owns the draft values (controlled), so
// natural-language corrections from the AI update them in place and the final
// saved values are always the form's current state — never the AI's guess.
// Lifecycle: pending (editing) → saving → done | error | cancelled.
export default function ExpenseDraftCard({
  value, categories, symbol, state, errorNote, revision,
  onChange, onSave, onCancel,
}) {
  const v = value || {};
  const set = (patch) => onChange({ ...v, ...patch });
  const [showErrors, setShowErrors] = useState(false);

  const amountStr = v.amount ?? '';
  const amountNum = Number(amountStr);
  const amountInvalid = amountStr === '' || !(amountNum > 0);
  const catInvalid = !v.categoryId;
  const payInvalid = !v.paymentMethod;
  const dateInvalid = !v.date;
  const valid = !amountInvalid && !catInvalid && !payInvalid && !dateInvalid;

  const isSaving = state === 'saving';
  const isDone = state === 'done';
  const isCancelled = state === 'cancelled';
  const isError = state === 'error';
  const show = showErrors || isError;

  const cat = categories.find((c) => c.id === v.categoryId);
  const Icon = getCategoryIcon(cat?.icon);

  function handleSave() {
    if (!valid) { setShowErrors(true); return; }
    onSave();
  }

  // Saved — read-only transaction card.
  if (isDone) {
    return (
      <div role="status" className="astra-outcome mt-2 rounded-2xl border border-primary/30 bg-accent/40 overflow-hidden">
        <div className="flex items-center gap-2 px-3.5 py-2 bg-primary/10">
          <Check className="w-4 h-4 text-primary" />
          <span className="text-xs font-semibold">Expense added successfully</span>
        </div>
        <div className="p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${cat?.color || '#64748b'}1a` }}>
            <Icon className="w-5 h-5" style={{ color: cat?.color || '#64748b' }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-lg font-bold leading-tight">{symbol}{fmtAmount(v.amount)}</p>
            <p className="text-xs text-muted-foreground truncate">
              {cat?.name || v.categoryName} · {PAYMENT_LABEL[v.paymentMethod] || '—'} · {v.date}
            </p>
            {v.note && <p className="text-xs text-muted-foreground truncate">{v.note}</p>}
          </div>
        </div>
      </div>
    );
  }

  // Cancelled — small note, no form.
  if (isCancelled) {
    return (
      <div role="status" className="astra-outcome mt-2 rounded-2xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
        <X className="w-4 h-4" /> Draft cancelled.
      </div>
    );
  }

  const fieldErr = (invalid, msg) => (show && invalid ? <p role="alert" className="astra-issue text-[11px] text-destructive mt-1">{msg}</p> : null);
  const errBorder = (invalid) => (show && invalid ? 'border-destructive focus-visible:ring-destructive' : '');

  // Editable draft form.
  return (
    <div aria-busy={isSaving} role="group" aria-label="Review expense" className="astra-draft mt-2 rounded-2xl border border-primary/30 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-3.5 py-2 bg-primary/10">
        <Tag key={revision || 0} className="astra-tag w-4 h-4 text-primary" />
        <span className="text-xs font-semibold">New expense</span>
        <span role="status" className="text-[11px] text-muted-foreground ml-auto">{revision ? 'Draft updated' : 'Edit before saving'}</span>
      </div>
      <div className="p-3.5 space-y-2.5">
        <div>
          <Label className="text-[11px] text-muted-foreground mb-1 block">Amount</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">{symbol}</span>
            <Input
              aria-label="Expense amount" aria-invalid={show && amountInvalid} type="number"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => set({ amount: e.target.value })}
              placeholder="0.00"
              className={`h-10 pl-7 ${errBorder(amountInvalid)}`}
              disabled={isSaving}
            />
          </div>
          {fieldErr(amountInvalid, 'Enter a valid amount greater than zero.')}
        </div>

        <div>
          <Label className="text-[11px] text-muted-foreground mb-1 block">Category</Label>
          <div className={errBorder(catInvalid) ? `rounded-md ${errBorder(catInvalid)}` : ''}>
            <SheetSelect
              value={v.categoryId || ''}
              onChange={(id) => {
                const c = categories.find((cc) => cc.id === id);
                set({ categoryId: id, categoryName: c?.name || '' });
              }}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="Select category"
              label="Category"
              disabled={isSaving}
            />
          </div>
          {fieldErr(catInvalid, 'Pick a category.')}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label className="text-[11px] text-muted-foreground mb-1 block">Date</Label>
            <Input aria-label="Expense date" aria-invalid={show && dateInvalid} type="date" value={v.date || ''} onChange={(e) => set({ date: e.target.value })} className={`h-10 ${errBorder(dateInvalid)}`} disabled={isSaving} />
            {fieldErr(dateInvalid, 'Pick a date.')}
          </div>
          <div>
            <Label className="text-[11px] text-muted-foreground mb-1 block">Payment</Label>
            <SheetSelect
              value={v.paymentMethod || ''}
              onChange={(pm) => set({ paymentMethod: pm })}
              options={AI_PAYMENT_METHODS}
              placeholder="Select"
              label="Payment method"
              disabled={isSaving}
            />
            {fieldErr(payInvalid, 'Pick a payment method.')}
          </div>
        </div>

        <div>
          <Label className="text-[11px] text-muted-foreground mb-1 block">Note</Label>
          <Input aria-label="Expense note" value={v.note || ''} onChange={(e) => set({ note: e.target.value })} placeholder="Add a note (optional)" className="h-10" disabled={isSaving} />
        </div>

        {isError && errorNote && <p role="alert" className="astra-issue text-[11px] text-destructive">{errorNote}</p>}

        <div className="flex gap-2 pt-1">
          <Button variant="outline" size="sm" className="flex-1" onClick={onCancel} disabled={isSaving}>
            Cancel
          </Button>
          <Button size="sm" className="flex-1" onClick={handleSave} disabled={isSaving}>
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {isSaving ? 'Saving…' : 'Save Expense'}
          </Button>
        </div>
      </div>
    </div>
  );
}