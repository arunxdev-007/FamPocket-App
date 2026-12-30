import { useRef, useState, useSyncExternalStore } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

// Match the shell breakpoint. Only mount one control and one labelled ID.
const desktop = () => window.matchMedia('(min-width: 768px)').matches;
function observeWidth(listener) {
  const query = window.matchMedia('(min-width: 768px)');
  query.addListener(listener);
  return () => query.removeListener(listener);
}

// Select that renders the standard popover on desktop and a native-style
// bottom drawer sheet (vaul) on mobile, replacing the absolute-positioned
// popover which feels off on small touch screens.
/**
 * @param {{
 *   value: string,
 *   onChange: (value: string) => void,
 *   options: Array<{ value: string, label: string }>,
 *   placeholder: string,
 *   label?: string,
 *   id?: string,
 *   disabled?: boolean
 * }} props
 */
export default function SheetSelect({ value, onChange, options, placeholder, label, id, disabled }) {
  const wide = useSyncExternalStore(observeWidth, desktop, () => false);
  if (!wide) {
    return <MobileSheet {...{value, onChange, options, placeholder, label, id, disabled}} />;
  }
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger aria-label={label} id={id}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// A closed drawer still reads scrollY and installs listeners when mounted.
// Defer its first mount to user intent, then keep Vaul's exit and focus cycle.
function MobileSheet({ value, onChange, options, placeholder, label, id, disabled }) {
  const trigger = useRef(null);
  const [open, setOpen] = useState(null);
  const selected = options.find((o) => o.value === value);
  return (
    <div>
      <button
        ref={trigger}
        type="button"
        aria-expanded={!!open}
        aria-haspopup="dialog"
        id={id}
        aria-label={label ? label + ", " + (selected?.label || placeholder) : undefined}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex h-9 w-full items-center justify-between gap-1 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-[11.5px] text-foreground transition-colors focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-[12.5px]"
      >
        <span className={`min-w-0 truncate ${selected ? 'text-foreground' : 'text-muted-foreground'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 opacity-50" />
      </button>
      {open !== null && <Drawer autoFocus open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-h-[70vh]" onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}>
          <DrawerHeader className="pb-2">
            <DrawerTitle>{label || placeholder || 'Select'}</DrawerTitle>
          </DrawerHeader>
          <div className="px-2 pb-6 overflow-y-auto">
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-sm transition-colors',
                  o.value === value ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
                )}
              >
                <span>{o.label}</span>
                {o.value === value && <Check className="w-4 h-4 text-primary" />}
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>}
    </div>
  );
}