export const themeOptions = [
  { value: 'light', label: 'Light', surface: '#f4f6f3', accent: '#176b50', ink: '#223c32' },
  { value: 'dark', label: 'Dark (green)', surface: '#121b17', accent: '#85d5ae', ink: '#e5eee8' },
  {
    value: 'slate-blue',
    label: 'Slate blue',
    surface: '#111827',
    accent: '#8ab4ff',
    ink: '#edf2fc',
  },
  {
    value: 'warm-amber',
    label: 'Warm amber',
    surface: '#1b1713',
    accent: '#edb76b',
    ink: '#f5ede2',
  },
  {
    value: 'soft-violet',
    label: 'Soft violet',
    surface: '#19151f',
    accent: '#c1a2f5',
    ink: '#f0eafa',
  },
  { value: 'graphite', label: 'Graphite', surface: '#151515', accent: '#d4d4d4', ink: '#f0f0f0' },
] as const;
export type ThemePreference = (typeof themeOptions)[number]['value'];

export function isThemePreference(value: unknown): value is ThemePreference {
  return themeOptions.some((option) => option.value === value);
}

export const defaultTheme: ThemePreference = 'slate-blue';
