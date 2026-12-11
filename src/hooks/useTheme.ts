import { useEffect } from 'react';
import { useSettingsStore } from '../store/settingsStore';

/**
 * Applies the theme chosen in Settings: "sistema" follows the phone, the others force it.
 * index.html applies the saved value before the first paint; this keeps it in sync afterwards.
 */
export function useTheme(): void {
  const theme = useSettingsStore((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'claro') root.dataset.theme = 'light';
    else if (theme === 'oscuro') root.dataset.theme = 'dark';
    else delete root.dataset.theme;
  }, [theme]);
}
