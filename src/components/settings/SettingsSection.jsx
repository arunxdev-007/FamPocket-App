/**
 * @param {{
 *   title: import("react").ReactNode,
 *   description?: import("react").ReactNode,
 *   action?: import("react").ReactNode,
 *   children: import("react").ReactNode,
 *   className?: string
 * }} props
 */
export default function SettingsSection({ title, description, action, children, className = '' }) {
  return (
    <section>
      <div className="mb-2 flex items-end justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <h2 className="overline">{title}</h2>
          {description && <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className={`surface-card overflow-hidden rounded-[22px] p-1.5 ${className}`}>{children}</div>
    </section>
  );
}