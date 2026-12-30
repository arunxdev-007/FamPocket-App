import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { monthFullLabel, currentMonthKey, shiftMonthKey } from '@/lib/format';

const OPTIONS = (() => {
  const arr = [];
  let key = currentMonthKey();
  for (let i = 0; i < 24; i++) {
    arr.unshift({ key, label: monthFullLabel(key) });
    key = shiftMonthKey(key, -1);
  }
  return arr;
})();

const ARROW =
  'press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground transition-colors hover:text-foreground hover:bg-muted';

export default function MonthNavigator({ month, onPrev, onNext, onPick }) {
  return (
    <div className="month-picker flex items-center gap-1.5">
      <button type="button" onClick={onPrev} aria-label="Previous month" className={ARROW}>
        <ChevronLeft className="h-[18px] w-[18px]" />
      </button>
      <Select value={month} onValueChange={onPick}>
        <SelectTrigger className="h-9 flex-1 justify-center gap-1 rounded-xl border-border/70 bg-card text-[12.5px] font-semibold">
          <span className="month-change" key={month}>{monthFullLabel(month)}</span>
        </SelectTrigger>
        <SelectContent>
          {OPTIONS.map((o) => (
            <SelectItem key={o.key} value={o.key}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <button type="button" onClick={onNext} aria-label="Next month" className={ARROW}>
        <ChevronRight className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}