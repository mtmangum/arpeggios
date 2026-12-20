import type { ReactNode } from 'react';
import { Logo } from './Logo';
import type { useTheme } from '../hooks/useTheme';

/**
 * The title and, at the right, the page-wide controls: `actions` (such as copying a link to the
 * page) and the light/dark toggle, whose theme the app owns so a link can carry it.
 */
export function AppHeader({
  theme,
  actions,
}: {
  theme: ReturnType<typeof useTheme>;
  actions?: ReactNode;
}) {
  const dark = theme.preference === 'dark';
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
        <button
          type="button"
          className="theme-toggle"
          aria-label="Dark theme"
          aria-pressed={dark}
          title={dark ? 'Switch to the light theme' : 'Switch to the dark theme'}
          onClick={() => theme.changeTheme(dark ? 'light' : 'dark')}
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {dark ? (
              // A sun: what pressing it brings.
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
              </>
            ) : (
              // A crescent moon.
              <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
            )}
          </svg>
        </button>
      </div>
    </header>
  );
}
