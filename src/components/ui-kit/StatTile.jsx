import CountUp from '@/components/CountUp';
import { cn } from '@/lib/utils';

// Small balance / metric tile used in pairs under the hero card.
/**
 * @param {{
 *   icon?: import("lucide-react").LucideIcon,
 *   label: import("react").ReactNode,
 *   value: number,
 *   prefix?: string,
 *   decimals?: number,
 *   tone?: string,
 *   hint?: import("react").ReactNode
 * }} props
 */
export default function StatTile({ icon: Icon, label, value, prefix = '₹', decimals = 0, tone = 'primary', hint }) {
  const toneClass = {
    primary: 'text-primary bg-primary/12',
    success: 'text-success bg-emerald-400/12',
    info: 'text-sky-400 bg-sky-400/12',
    muted: 'text-muted-foreground bg-muted',
  }[tone];

  return (
    <div className="surface-card balance-tile flex items-center gap-3 rounded-[18px] px-3.5 py-3">
      {Icon && (
        <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]', toneClass)}>
          <Icon className="h-4 w-4" strokeWidth={2.3} />
        </div>
      )}
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-muted-foreground">{label}</p>
        <p className="amount-lg mt-0.5 break-all text-[18px]">
          <CountUp value={Number(value) || 0} prefix={prefix} decimals={decimals} />
        </p>
        {hint && <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}