import { useTheme } from 'next-themes';
import { useAppTheme } from '@/lib/ThemeContext';
import ThemeCard from '@/components/ui-kit/ThemeCard';

// Color-theme picker with live miniature previews of each palette.
export default function ThemePicker() {
  const { theme, setTheme, themes } = useAppTheme();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== 'light';

  return (
    <div>
      <p className="text-[12.5px] text-muted-foreground">
        Pick a palette. Every theme works in light and dark.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {themes.map((t) => (
          <ThemeCard
            key={t.id}
            theme={t}
            isDark={isDark}
            active={theme === t.id}
            onSelect={() => setTheme(t.id)}
          />
        ))}
      </div>
    </div>
  );
}