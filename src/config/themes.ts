export const themeOptions = [
  { value: 'light', label: 'Light', surface: '#f4f6f3', accent: '#176b50', ink: '#223c32' },
  { value: 'dark', label: 'Dark', surface: '#111827', accent: '#8ab4ff', ink: '#edf2fc' },
] as const;
export type ThemePreference = (typeof themeOptions)[number]['value'];

export function isThemePreference(value: unknown): value is ThemePreference {
  return themeOptions.some((option) => option.value === value);
}

/**
 * Themes there used to be (up to 0.17.0), all of them dark: a saved choice or a link that names
 * one opens in Dark rather than falling back as if it were unknown.
 */
const retiredDarkThemes = ['slate-blue', 'warm-amber', 'soft-violet', 'graphite'];

/** A theme name as saved or linked, read as one of today's themes (undefined if it never was one). */
export function readTheme(value: unknown): ThemePreference | undefined {
  if (isThemePreference(value)) return value;
  return typeof value === 'string' && retiredDarkThemes.includes(value) ? 'dark' : undefined;
}

export const defaultTheme: ThemePreference = 'dark';
