/**
 * @param {{
 *   icon?: import("lucide-react").LucideIcon,
 *   title: string,
 *   description?: string,
 *   tone?: 'default' | 'danger' | 'primary',
 *   action?: import("react").ReactNode,
 *   children?: import("react").ReactNode,
 *   className?: string
 * }} props
 */
export default function SettingRow({ icon: Icon, title, description, tone = 'default', action, children, className = '' }) {
  const iconTone =
    tone === 'danger'
      ? 'bg-destructive/10 text-destructive'
      : tone === 'primary'
      ? 'bg-primary/10 text-primary'
      : 'bg-muted text-muted-foreground';

  return (
    <div className={`border-b border-border/40 px-2 py-3 last:border-0 ${className}`}>
      <div className="flex items-center gap-3">
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ${iconTone}`}>
            <Icon className="h-4 w-4" strokeWidth={2.2} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className={`text-[13px] font-medium leading-tight ${tone === 'danger' ? 'text-destructive' : ''}`}>
            {title}
          </p>
          {description && (
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{description}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children && <div className="mt-2.5">{children}</div>}
    </div>
  );
}