import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

const TONE = {
  primary: 'bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--primary)/0.7)]',
  success: 'bg-gradient-to-r from-emerald-400 to-emerald-500',
  warning: 'bg-gradient-to-r from-amber-400 to-orange-500',
  danger: 'bg-gradient-to-r from-rose-400 to-rose-500',
  neutral: 'bg-foreground/30',
};

// Animated progress fill. Keep a full-width track and retarget only the fill transform.

/**
 * @param {{
 *   value?: number,
 *   tone?: string,
 *   color?: string,
 *   className?: string,
 *   height?: string,
 *   delay?: number
 * }} props
 */
export default function ProgressBar({ value = 0, tone = 'primary', color, className = '', height = 'h-1.5', delay = 0 }) {
  const reduced = useReducedMotion();
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('w-full overflow-hidden rounded-full bg-muted', height, className)}
    >
      <motion.div
        initial={false}
        animate={{ scaleX: pct / 100 }}
        transition={reduced ? { duration: 0 } : { duration: 0.36, ease: [0.22, 1, 0.36, 1], delay: Math.min(delay, 0.06) }}
        className={cn('h-full origin-left rounded-full', !color && (TONE[tone] || TONE.primary))}
        style={color ? { backgroundImage: `linear-gradient(90deg, ${color}, ${color}b3)` } : undefined}
      />
    </div>
  );
}