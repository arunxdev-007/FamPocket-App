/**
 * @param {{
 *   eyebrow?: string,
 *   title: string,
 *   subtitle?: string,
 *   actions?: import("react").ReactNode,
 *   children?: import("react").ReactNode,
 *   className?: string
 * }} props
 */
export default function PageHeader({ eyebrow, title, subtitle, actions, children, className = '' }) {
  return (
    <header className={`flex items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {eyebrow && <p className="overline">{eyebrow}</p>}
        <h1 className="mt-1 truncate text-[27px] font-bold leading-[1.15] tracking-[-0.025em]">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5 pt-1">{actions}</div>}
    </header>
  );
}