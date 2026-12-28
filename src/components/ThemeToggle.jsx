import { useTheme } from 'next-themes';
import { Sun, Moon, Monitor } from 'lucide-react';
import SegmentedControl from '@/components/ui-kit/SegmentedControl';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <h2 className="text-[14px] font-semibold">Appearance mode</h2>
      <p className="mt-0.5 text-[12px] text-muted-foreground">
        Light, dark, or follow your device.
      </p>
      <SegmentedControl
        className="mt-3"
        options={OPTIONS}
        value={theme}
        onChange={setTheme}
      />
    </div>
  );
}