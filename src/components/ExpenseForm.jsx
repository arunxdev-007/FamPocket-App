import { useState, useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Upload, X } from 'lucide-react';
import { API_ROOT } from '@/api/famPocketClient';
import { getSessionToken } from '@/offline/sessionStore';

function Receipt({ path }) {
  const [source, setSource] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url;
    async function show() {
      if (!/^\/uploads\/[a-f0-9-]+\.[a-z]+$/i.test(path)) throw Error();
      const token = await getSessionToken();
      const response = await fetch(API_ROOT + path, {
        credentials: 'include', signal: controller.signal,
        headers: token ? { Authorization: 'Bearer ' + token } : {},
      });
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setSource(url);
    }
    show().catch(() => setFailed(true));
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [path]);
  return source ? <img src={source} alt="Receipt" className="h-40 w-full object-contain" /> : <p>{failed ? 'Receipt unavailable' : 'Loading receipt…'}</p>;
}
import { fampocket } from '@/api/famPocketClient';
import { useCategories, useRefreshFamily, useExpenses, useCategoryBudgets, useFamilyGroup } from '@/hooks/useFamilyData';
import { effectiveLimit, categoryMonthSpent } from '@/lib/categoryBudget';
import { formatCurrency, formatMonthKey } from '@/lib/format';
import { toast } from '@/components/ui/use-toast';
import { getCategoryIcon } from '@/lib/categoryIcons';
import { Trash2, Loader2, Package } from 'lucide-react';
import SegmentedControl from '@/components/ui-kit/SegmentedControl';
import { createLocalExpense, updateLocalExpense, deleteLocalExpense } from '@/repositories/expenseRepository';
import { synchronizeFamily } from '@/offline/syncEngine';
import { isOnline } from '@/offline/networkStatus';

const PAYMENT_METHODS = [
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

/**
 * @param {{
 *   familyGroupId: string,
 *   user: { id?: string },
 *   existing?: object | null,
 *   onDone?: () => void
 * }} props
 */
export default function ExpenseForm({ familyGroupId, user, existing, onDone }) {
  const navigate = useNavigate();
  const location = useLocation();
  const lock=useRef(false);
  const refresh = useRefreshFamily();
  const queryClient = useQueryClient();
  const { data: categories = [], isLoading: catsLoading, refetch: refetchCategories } = useCategories(familyGroupId);
  const { data: allExpenses = [] } = useExpenses(familyGroupId);
  const { data: budgets = [] } = useCategoryBudgets(familyGroupId);
  const { data: group } = useFamilyGroup(familyGroupId);

  // Self-heal: if a family has no categories (onboarding init missed or
  // interrupted), create the defaults once. The backend call is idempotent
  // (checks existence first), so retries and concurrent mounts are safe.
  const [ensuring, setEnsuring] = useState(false);
  const [ensureError, setEnsureError] = useState('');
  const ensuredRef = useRef(false);

  const runEnsure = useCallback(async () => {
    if (!await isOnline()) {
      setEnsureError('Family categories are not synced on this device yet.');
      return;
    }
    setEnsuring(true);
    setEnsureError('');
    try {
      await fampocket.functions.invoke('ensureDefaultCategories', {});
      await refetchCategories();
    } catch (err) {
      setEnsureError(err?.message || 'Could not load categories');
    } finally {
      setEnsuring(false);
    }
  }, [refetchCategories]);

  useEffect(() => {
    if (!familyGroupId || catsLoading || ensuredRef.current) return;
    if (categories.length > 0) return;
    ensuredRef.current = true;
    runEnsure();
  }, [familyGroupId, catsLoading, categories.length, runEnsure]);

  const [amount, setAmount] = useState(existing?.amount?.toString() || '');
  const [categoryId, setCategoryId] = useState(existing?.category_id || '');
  const [date, setDate] = useState(existing?.date || new Date().toLocaleDateString('sv-SE'));
  const [note, setNote] = useState(existing?.note || '');
  const [paymentMethod, setPaymentMethod] = useState(existing?.payment_method || '');
  const [isRecurring, setIsRecurring] = useState(existing?.is_recurring || false);
  const [receiptUrl, setReceiptUrl] = useState(existing?.receipt_url || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const selectedCat = categories.find((c) => c.id === categoryId);
  const symbol = group?.currency_symbol || '₹';

  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await fampocket.integrations.Core.UploadFile({ file });
      setReceiptUrl(file_url);
    } catch {
      setError('Failed to upload receipt');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if(lock.current||saving)return;
    setError('');
    const amt = parseFloat(amount);
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(amount)) || !amt || amt <= 0 || amt > 1e12) {
      setError('Enter a valid amount');
      return;
    }
    if (!date) { setError('Choose a date'); return; }
    if (!categoryId) {
      setError('Pick a category');
      return;
    }
    if (!paymentMethod) {
      setError('Select payment option');
      return;
    }
    if (lock.current) return;
    lock.current=true;
    setSaving(true);
    try {
      const payload = {
        family_group_id: familyGroupId,
        category_id: categoryId,
        category_name: selectedCat?.name || '',
        amount: amt,
        date,
        note: note.trim(),
        payment_method: paymentMethod,
        is_recurring: isRecurring,
        receipt_url: receiptUrl,
      };
      if (existing) {
        await updateLocalExpense(familyGroupId, existing.id, payload);
        synchronizeFamily(familyGroupId).catch(() => {});
      } else {
        const expenseKey = ['expenses', familyGroupId];
        const localExpense = await createLocalExpense(payload, user);
        queryClient.setQueryData(expenseKey, (old) => [
          localExpense,
          ...(Array.isArray(old) ? old.filter((item) => item.id !== localExpense.id) : []),
        ]);
        synchronizeFamily(familyGroupId).catch(() => {});
      }
      // Category budget warning — shown only when this expense crosses 80% or
      // 100% of the category's monthly limit. Never blocks the expense.
      try {
        const monthKey = formatMonthKey(date);
        const limit = effectiveLimit(budgets, selectedCat, monthKey);
        if (limit > 0) {
          // Ignore the optimistic placeholder already inserted into the cache.
          const settled = allExpenses.filter((x) => !String(x.id || '').startsWith('optimistic-'));
          const before = categoryMonthSpent(settled, categoryId, monthKey, existing?.id);
          const after = before + amt;
          const beforePct = (before / limit) * 100;
          const afterPct = (after / limit) * 100;
          if (beforePct < 100 && afterPct >= 100) {
            toast({
              title: `${selectedCat.name} budget reached`,
              description: `${formatCurrency(after, symbol)} of ${formatCurrency(limit, symbol)} this month${after>limit?' · '+formatCurrency(after-limit,symbol)+' over':''}.`,
              variant: 'destructive',
            });
          } else if (beforePct < 80 && afterPct >= 80) {
            toast({
              title: `You're close to your ${selectedCat.name} budget`,
              description: `${formatCurrency(after, symbol)} of ${formatCurrency(limit, symbol)} used — ${formatCurrency(limit - after, symbol)} left.`,
            });
          }
        }
      } catch {
        // A budget warning must never interfere with saving the expense.
      }
      refresh();
      window.dispatchEvent(new CustomEvent('liquid-saved',{detail:existing?'Expense updated':'Expense saved'}))
      if (onDone) onDone();
      else if(location.state?.returnTab)navigate(-1);
      else navigate('/');
    } catch (err) {
      setError(err?.message || 'Could not save expense');
    } finally {
      lock.current=false;
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirm('Delete this expense? The balance will be restored.')) return;
    if (lock.current) return;
    lock.current=true;
    setSaving(true);
    try {
      await deleteLocalExpense(familyGroupId, existing.id);
      synchronizeFamily(familyGroupId).catch(() => {});
      refresh();
      if (onDone) onDone();
      else navigate('/');
    } catch (err) {
      setError(err?.message || 'Could not delete expense');
    } finally {
      lock.current=false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={saving} className="entry-form space-y-4">
      {/* Amount — the centerpiece of the screen */}
      <div className="surface-hero relative overflow-hidden rounded-[24px] px-5 pb-5 pt-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-primary/25 blur-[64px]"
        />
        <div className="relative">
          <p className="text-center text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/80">
            Amount
          </p>
          <div className="mt-2 flex items-center justify-center">
            <span className="mr-1 text-[24px] font-semibold text-white/45">{symbol}</span>
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="0"
              autoFocus
              aria-label="Expense amount"
              className="amount-xl w-full max-w-[230px] bg-transparent text-center text-[46px] text-white caret-primary outline-none placeholder:text-white/25"
            />
          </div>

          {selectedCat && (
            <p className="mt-1 text-center text-[11.5px] text-white/45">
              {selectedCat.name} · {PAYMENT_METHODS.find((p) => p.value === paymentMethod)?.label || 'Choose payment'}
            </p>
          )}
        </div>
      </div>

      {/* Category */}
      <div className="surface-card rounded-[22px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold">Category</h2>
          {selectedCat && (
            <span className="text-[11px] text-muted-foreground">{selectedCat.name}</span>
          )}
        </div>

        {catsLoading || ensuring ? (
          <div className="category-grid grid grid-cols-4 gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2 rounded-2xl border border-border/60 p-2.5">
                <div className="h-9 w-9 rounded-[11px] bg-muted animate-pulse" />
                <div className="h-2 w-9 rounded-full bg-muted animate-pulse" />
              </div>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <Package className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
            <p className="text-[13px] font-medium">No categories yet</p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">
              We'll set up the default expense categories for your family.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={runEnsure} disabled={ensuring} className="mt-3">
              {ensuring ? 'Setting up…' : 'Set up categories'}
            </Button>
            {ensureError && <p className="mt-2 text-[11px] text-destructive">{ensureError}</p>}
          </div>
        ) : (
          <div className="category-grid grid grid-cols-4 gap-2">
            {categories.map((cat) => {
              const Icon = getCategoryIcon(cat.icon);
              const active = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  data-category={cat.icon || "Other"}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  aria-pressed={active}
                  className={`press flex flex-col items-center gap-2 rounded-2xl border p-2.5 transition-all duration-200 ${
                    active
                      ? 'border-transparent bg-muted/70 shadow-[0_0_0_1.5px_hsl(var(--primary)/0.7),0_8px_20px_-14px_hsl(var(--primary)/0.8)]'
                      : 'border-transparent bg-muted/25 hover:bg-muted/50'
                  }`}
                >
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-[11px] transition-transform duration-200"
                    style={{
                      backgroundColor: `${cat.color}${active ? '33' : '1f'}`,
                      transform: active ? 'scale(1.06)' : 'scale(1)',
                    }}
                  >
                    <Icon className="h-[17px] w-[17px]" style={{ color: cat.color, '--icon-ink':cat.color }} strokeWidth={2.3} />
                  </div>
                  <span className={`line-clamp-2 text-center text-[10.5px] font-medium leading-tight ${active ? 'text-foreground' : 'text-muted-foreground'}`}>
                    {cat.name.replaceAll('/','/\u200B')}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Payment + date */}
      <div className="surface-card space-y-3 rounded-[22px] p-4">
        <div>
          <h2 className="mb-2 text-[13px] font-semibold">Payment method</h2>
          <SegmentedControl
            small
            options={PAYMENT_METHODS}
            value={paymentMethod}
            onChange={setPaymentMethod}
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div>
            <p className="text-[13px] font-medium">Date</p>
            <p className="text-[11px] text-muted-foreground">When this happened</p>
          </div>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 w-[150px] text-[12.5px]"
          />
        </div>
      </div>

      {/* Note */}
      <div className="surface-card rounded-[22px] p-4">
        <h2 className="mb-2 text-[13px] font-semibold">Note</h2>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What was this for?"
          rows={2}
          className="resize-none rounded-xl border-border bg-muted/40 text-[13px]"
        />
      </div>

      {/* Recurring + receipt */}
      <div className="surface-card space-y-3 rounded-[22px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-medium">Recurring expense</p>
            <p className="text-[11px] text-muted-foreground">Auto-repeats every month</p>
          </div>
          <Switch checked={isRecurring} onCheckedChange={setIsRecurring} />
        </div>

        <div className="border-t border-border/60 pt-3">
          <h2 className="mb-2 text-[13px] font-semibold">Receipt</h2>
          {receiptUrl ? (
            <div className="relative overflow-hidden rounded-xl border border-border/70">
              <Receipt path={receiptUrl} />
              <button
                type="button"
                onClick={() => setReceiptUrl('')}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur"
                aria-label="Remove receipt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="press flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/80 py-5 transition-colors hover:border-primary/50">
              <Upload className="h-5 w-5 text-muted-foreground" />
              <span className="text-[11.5px] text-muted-foreground">
                {uploading ? 'Uploading…' : 'Attach a photo'}
              </span>
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
            </label>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/10 px-3 py-2 text-[12px] font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="space-y-2 pt-1">
        <Button type="submit" size="lg" className="w-full" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : existing ? 'Save changes' : 'Add expense'}
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => navigate(-1)}>
          Cancel
        </Button>
      </div>

      {existing && (
        <Button
          type="button"
          variant="destructive"
          className="w-full"
          onClick={handleDelete}
          disabled={saving}
        >
          <Trash2 className="h-4 w-4" /> Delete expense
        </Button>
      )}
    </form>
  );
}