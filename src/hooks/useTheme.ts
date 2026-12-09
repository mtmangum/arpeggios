import { useLayoutEffect, useState } from 'react';
import { defaultTheme, isThemePreference, type ThemePreference } from '../config/themes';

const storageKey = 'arpeggio-atlas-theme';

/** The theme this browser last chose, or the default. */
export function readStoredTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem(storageKey);
    if (isThemePreference(stored)) return stored;
  } catch {
    /* The theme still works when browser storage is disabled. */
  }
  return defaultTheme;
}

/**
 * `initial` is the theme a shared link asks for. It applies to this visit only: it is not saved,
 * so the browser's own choice comes back when it is opened without one.
 */
export function useTheme(initial?: ThemePreference) {
  const [preference, setPreference] = useState<ThemePreference>(() => initial ?? readStoredTheme());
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
