import { useEffect } from 'react';
import { shareQuery, type ShareState } from '../config/shareUrl';

/** How long the page waits after the last change before it rewrites the address. */
export const shareUrlDelayMs = 250;

/**
 * Keeps the address bar in step with the state, so the page can be shared as it is. It replaces
 * the current history entry rather than adding one, so Back leaves the app as it always did, and
 * it waits for changes to settle (a tempo being typed, a slider being dragged) because Safari
 * refuses more than about 100 address changes in 30 seconds.
 */
export function useShareUrl(state: ShareState): void {
  const query = shareQuery(state);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const { pathname, search, hash } = window.location;
      const next = query ? `?${query}` : '';
      if (next !== search)
        window.history.replaceState(window.history.state, '', pathname + next + hash);
    }, shareUrlDelayMs);
    return () => window.clearTimeout(timer);
  }, [query]);
}
