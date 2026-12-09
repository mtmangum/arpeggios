import { useLayoutEffect, useState } from 'react';
import { defaultTheme, isThemePreference, type ThemePreference } from '../config/themes';

const storageKey = 'arpeggio-atlas-theme';

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(storageKey);
    if (isThemePreference(stored)) return stored;
  } catch {
    /* The theme still works when browser storage is disabled. */
  }
  return defaultTheme;
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = preference;
  }, [preference]);

  const changeTheme = (next: ThemePreference) => {
    setPreference(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      /* Keep the selected theme for this session. */
    }
  };
  return { preference, changeTheme };
}
