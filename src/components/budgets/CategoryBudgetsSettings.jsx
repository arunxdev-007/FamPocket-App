import { useMemo, useState } from 'react';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import MonthNavigator from '@/components/MonthNavigator';
import { fampocket } from '@/api/famPocketClient';
import { useRefreshFamily } from '@/hooks/useFamilyData';
import { getCategoryIcon } from '@/lib/categoryIcons';
import { formatCurrency, currentMonthKey, monthFullLabel, shiftMonthKey } from '@/lib/format';
import { effectiveLimit, monthSpendByCategory } from '@/lib/categoryBudget';
import BudgetRow from '@/components/ui-kit/BudgetRow';
import SectionHeader from '@/components/ui-kit/SectionHeader';

// Set / edit / remove a category's monthly limit. A limit applies to the month
// it is set in and carries forward to later months until it's changed, so
// budgets never need a manual monthly reset.
export default function CategoryBudgetsSettings({
  familyGroupId, categories = [], budgets = [], expenses = [], symbol = '₹', isAdmin,
}) {
  const refresh = useRefreshFamily();
  const [month, setMonth] = useState(currentMonthKey());
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const spentByCategory = useMemo(() => monthSpendByCategory(expenses, month), [expenses, month]);

  function startEdit(cat) {
    setError('');
    setEditingId(cat.id);
    setDraft(String(effectiveLimit(budgets, cat, month) || ''));
  }

  async function saveLimit(cat, raw) {
    const value = Number(raw);
    if (raw === '' || !Number.isFinite(value) || value < 0) {
      setError('Enter a limit of 0 or more');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const existing = budgets.find((b) => b.category_id === cat.id && b.month_key === month);
      if (existing) {
        await fampocket.entities.CategoryBudget.update(existing.id, { amount: value });
      } else {
        await fampocket.entities.CategoryBudget.create({
          family_group_id: familyGroupId,
          category_id: cat.id,
          category_name: cat.name,
          month_key: month,
          amount: value,
        });
      }
      refresh();
      setEditingId(null);
    } catch (err) {
      setError(err?.message || 'Could not save the limit');
    } finally {
      setSaving(false);
    }
  }

  async function removeLimit(cat) {
    if (!confirm(`Remove the ${cat.name} limit from ${monthFullLabel(month)} onward?`)) return;
    await saveLimit(cat, 0);
  }

  return (
    <div className="surface-card rounded-[22px] p-4">
      <SectionHeader
        title="Category budgets"
        subtitle="A limit applies from the chosen month onward until you change it"
      />

      <div className="mt-3 max-w-[280px]">
        <MonthNavigator
          month={month}
          onPrev={() => setMonth(shiftMonthKey(month, -1))}
          onNext={() => setMonth(shiftMonthKey(month, 1))}
          onPick={setMonth}
        />
      </div>

      <div className="mt-4 space-y-3.5">
        {categories.length === 0 && (
          <p className="text-[11.5px] text-muted-foreground">
            Add a category first, then set its monthly limit here.
          </p>
        )}
        {categories.map((cat) => {
          const Icon = getCategoryIcon(cat.icon);
          const limit = effectiveLimit(budgets, cat, month);
          const spent = spentByCategory[cat.id] || 0;
          const isEditing = editingId === cat.id;

          return (
            <div key={cat.id}>
              {limit > 0 ? (
                <BudgetRow
                  category={cat}
                  spent={spent}
                  limit={limit}
                  pct={(spent / limit) * 100}
                  symbol={symbol}
                  onEdit={isAdmin ? () => (isEditing ? setEditingId(null) : startEdit(cat)) : undefined}
                  compact
                />
              ) : (
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ring-1 ring-inset ring-white/[0.04]"
                    style={{ backgroundColor: `${cat.color}1f` }}
                  >
                    <Icon className="h-4 w-4" style={{ color: cat.color }} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{cat.name}</p>
                    <p className="text-[10.5px] text-muted-foreground">
                      {spent > 0 ? `${formatCurrency(spent, symbol)} spent Â· no limit` : 'No limit set'}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(cat))}
                      aria-label={`Set ${cat.name} limit`}
                      className="press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-muted hover:text-primary"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}

              {isEditing && (
                <div className="mt-2 flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-muted-foreground">{symbol}</span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveLimit(cat, draft)}
                      placeholder="Monthly limit"
                      className="h-9 pl-7 text-[12.5px]"
                      autoFocus
                    />
                  </div>
                  <Button size="sm" className="h-9" onClick={() => saveLimit(cat, draft)} disabled={saving}>
                    <Check className="h-3.5 w-3.5" /> Save
                  </Button>
                  {limit > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-9 text-muted-foreground hover:text-destructive"
                      onClick={() => removeLimit(cat)}
                      disabled={saving}
                      aria-label={`Remove ${cat.name} limit`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {error && <p className="mt-2 text-[11px] text-destructive">{error}</p>}
      {!isAdmin && (
        <p className="mt-2 text-[11px] text-muted-foreground">Only family admins can change category budgets.</p>
      )}
    </div>
  );
}