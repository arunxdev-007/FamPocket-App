/**
 * @param {{
 *   icon?: import("lucide-react").LucideIcon,
 *   title: import("react").ReactNode,
 *   subtitle?: import("react").ReactNode,
 *   action?: import("react").ReactNode
 * }} props
 */
export default function EmptyState({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="astra-empty relative mb-4 flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-white/[0.06] bg-[linear-gradient(160deg,hsl(var(--primary)/0.16),hsl(var(--primary)/0.03))]">
        {Icon && <Icon className="h-7 w-7 text-primary" strokeWidth={1.6} />}
      </div>
      <h3 aria-live="polite" className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">{title}</h3>
      {subtitle && <p className="mt-1 max-w-[280px] text-[12.5px] leading-relaxed text-muted-foreground">{subtitle}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}