import { memo, useId } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

// Sliding segmented control. Pure transform/opacity motion â€” no layout reads.
function SegmentedControl({ options = [], value, onChange, className = '', small = false }) {
  const id = useId();
  return (
    <div
      role="tablist"
      className={cn(
        'relative flex w-full items-center gap-0.5 rounded-2xl border border-border/70 bg-muted/50 p-1',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-xl font-medium transition-colors duration-200',
              small ? 'px-2 py-1.5 text-[11.5px]' : 'px-3 py-2 text-[12.5px]',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground/80'
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-pill-${id}`}
                className="absolute inset-0 -z-10 rounded-xl border border-border/80 bg-card shadow-[0_1px_0_0_hsl(0_0%_100%/0.05)_inset,0_8px_18px_-14px_hsl(0_0%_0%/0.9)]"
                transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.6 }}
              />
            )}
            {opt.icon && <opt.icon className={cn('shrink-0', small ? 'w-3.5 h-3.5' : 'w-4 h-4')} strokeWidth={active ? 2.4 : 2} />}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
export default memo(SegmentedControl);
