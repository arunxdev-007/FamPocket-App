import { CalendarDays, SlidersHorizontal, X } from 'lucide-react';
import SheetSelect from '@/components/ui/SheetSelect';

// Compact filter bar for the expense history list. Category and member reuse the
// app's existing select (popover on desktop, bottom sheet on mobile); the date
// range uses native date inputs so phones open their own picker.
const DATE_INPUT =
  'h-9 w-full min-w-0 rounded-lg border border-border/70 bg-muted/40 px-2 text-[11.5px] text-foreground focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20';

export default function ExpenseFilterBar({
  categories = [],
  members = [],
  currentUserId,
  value,
  onChange,
  onClear,
  active,
  minDate,
  maxDate,
}) {
  const set = (patch) => onChange({ ...value, ...patch });

  const categoryOptions = [
    { value: 'all', label: 'All categories' },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ];

  const memberOptions = [
    { value: 'all', label: 'Everyone' },
    ...members.map((m) => ({
      value: m.user_id,
      label: m.user_id === currentUserId ? 'You' : m.user_name,
    })),
  ];

  return (
    <div className="surface-card space-y-2 rounded-[20px] p-2.5">
      <div className="flex items-center gap-1.5 px-1">
        <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="overline">Filters</span>
        {active && (
          <button
            type="button"
            onClick={onClear}
            className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline"
          >
            <X className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <SheetSelect
          value={value.categoryId}
          onChange={(v) => set({ categoryId: v })}
          options={categoryOptions}
          placeholder="Category"
          label="Filter by category"
        />
        <SheetSelect
          value={value.memberUserId}
          onChange={(v) => set({ memberUserId: v })}
          options={memberOptions}
          placeholder="Member"
          label="Filter by family member"
        />
      </div>

      <div className="flex items-center gap-1.5">
        <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          type="date"
          aria-label="From date"
          value={value.from}
          min={minDate}
          max={maxDate}
          onChange={(e) => set({ from: e.target.value })}
          className={DATE_INPUT}
        />
        <span className="text-[10.5px] text-muted-foreground">to</span>
        <input
          type="date"
          aria-label="To date"
          value={value.to}
          min={minDate}
          max={maxDate}
          onChange={(e) => set({ to: e.target.value })}
          className={DATE_INPUT}
        />
      </div>
    </div>
  );
}