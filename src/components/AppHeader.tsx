import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { themeOptions, type ThemePreference } from '../config/themes';
import { Logo } from './Logo';
import type { useTheme } from '../hooks/useTheme';

function swatchStyle(option: (typeof themeOptions)[number]) {
  return {
    background: `linear-gradient(135deg, ${option.surface} 60%, ${option.accent} 60%)`,
    color: option.ink,
  };
}

/**
 * The title and, at the right, the page-wide controls: `actions` (such as copying a link to the
 * page) and the colour theme, which the app owns so a link can carry it.
 */
export function AppHeader({
  theme,
  actions,
}: {
  theme: ReturnType<typeof useTheme>;
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const current = themeOptions.find((option) => option.value === theme.preference);

  // On narrow screens the tiles live in a popover: dismiss it on an outside tap or Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!settingsRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const choose = (value: ThemePreference) => {
    theme.changeTheme(value);
    setOpen(false);
  };

  return (
    <header className="masthead">
      <a className="brand-lockup" href="./" aria-label="Arpeggio Atlas home">
        <span className="brand-icon" aria-hidden="true">
          <Logo />
        </span>
        <div className="brand-copy">
          <span className="brand">Arpeggio Atlas</span>
          <h1>Guitar arpeggio reference</h1>
        </div>
      </a>
      <div className="header-tools">
        {actions}
        <div className="header-settings" ref={settingsRef}>
          {current && (
            <button
              ref={triggerRef}
              type="button"
              className="theme-trigger"
              aria-label={`Color theme: ${current.label}`}
              aria-expanded={open}
              aria-controls={popoverId}
              onClick={() => setOpen((value) => !value)}
              style={swatchStyle(current)}
            />
          )}
          <div
            id={popoverId}
            className={`theme-setting${open ? ' is-open' : ''}`}
            role="group"
            aria-label="Color theme"
          >
            {themeOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className="theme-swatch"
                aria-label={option.label}
                aria-pressed={theme.preference === option.value}
                onClick={() => choose(option.value)}
                style={swatchStyle(option)}
              >
                <span className="theme-check" aria-hidden="true">
                  {theme.preference === option.value ? '✓' : ''}
                </span>
                <span className="theme-label" aria-hidden="true">
                  {option.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
