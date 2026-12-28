import { Check } from 'lucide-react';

// Visual theme preview: miniature app surface rendered from the theme's swatch.
export default function ThemeCard({ theme, active, onSelect, isDark }) {
  const sw = isDark ? theme.swatch.dark : theme.swatch.light;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`group relative overflow-hidden rounded-2xl border p-2 text-left transition-all duration-200 press ${
        active
          ? 'border-primary/70 shadow-[0_0_0_1px_hsl(var(--primary)/0.45),0_10px_30px_-18px_hsl(var(--primary)/0.8)]'
          : 'border-border/80 hover:border-border'
      }`}
    >
      <div
        className="overflow-hidden rounded-xl border border-white/[0.06]"
        style={{ backgroundColor: sw.bg }}
      >
        <div className="flex items-center justify-between px-2.5 pt-2.5">
          <div className="space-y-1">
            <div className="h-1.5 w-10 rounded-full" style={{ backgroundColor: sw.muted }} />
            <div className="h-2 w-14 rounded-full" style={{ backgroundColor: sw.foreground, opacity: 0.85 }} />
          </div>
          <div className="h-4 w-4 rounded-full" style={{ backgroundColor: sw.primary }} />
        </div>
        <div className="mx-2 my-2 rounded-lg p-2" style={{ backgroundColor: sw.card }}>
          <div className="flex items-end justify-between">
            <div className="space-y-1">
              <div className="h-2.5 w-12 rounded-full" style={{ backgroundColor: sw.primary }} />
              <div className="h-1.5 w-8 rounded-full" style={{ backgroundColor: sw.muted }} />
            </div>
            <div className="flex gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sw.accent }} />
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sw.primary }} />
            </div>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full" style={{ backgroundColor: sw.muted }}>
            <div className="h-full w-2/3 rounded-full" style={{ backgroundColor: sw.primary }} />
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between px-0.5">
        <span className="truncate text-[12px] font-medium">{theme.name}</span>
        {active && (
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary">
            <Check className="h-2.5 w-2.5 text-primary-foreground" strokeWidth={3.5} />
          </span>
        )}
      </div>
    </button>
  );
}