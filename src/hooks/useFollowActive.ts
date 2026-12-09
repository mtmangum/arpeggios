import { useEffect, useRef, type RefObject } from 'react';

/** After the user scrolls a card by hand, leave it alone for this long. */
export const followPauseMs = 3000;

/** Where an item sits inside the scrolling card, in the card's own scroll coordinates. */
export interface Span {
  start: number;
  end: number;
}

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Keeps the active item of a sideways-scrolling card in view while playing. When the item (found
 * by `locate`) is off the edge, or too near it, the card scrolls so the item sits about a quarter
 * of the way in, which turns the page rather than nudging it on every note. When the loop starts
 * again it scrolls back. It does nothing while stopped, when the card does not overflow, or for
 * a few seconds after the user has scrolled the card themselves.
 */
export function useFollowActive(
  ref: RefObject<HTMLElement | null>,
  active: number | null | undefined,
  locate: (card: HTMLElement, index: number) => Span | undefined,
): void {
  const locateRef = useRef(locate);
  locateRef.current = locate;
  const pausedUntil = useRef(0);

  // A hand on the card means the user is looking somewhere else.
  useEffect(() => {
    const card = ref.current;
    if (!card) return;
    const pause = () => {
      pausedUntil.current = Date.now() + followPauseMs;
    };
    const events = ['wheel', 'touchstart', 'pointerdown'] as const;
    for (const name of events) card.addEventListener(name, pause, { passive: true });
    return () => {
      for (const name of events) card.removeEventListener(name, pause);
    };
  }, [ref]);

  useEffect(() => {
    const card = ref.current;
    if (!card || active === null || active === undefined) return;
    if (Date.now() < pausedUntil.current) return;
    if (card.scrollWidth <= card.clientWidth) return;
    const span = locateRef.current(card, active);
    if (!span) return;

    // Near an edge counts as out of view, unless the card cannot scroll any further that way.
    const margin = Math.min(48, card.clientWidth / 6);
    const furthest = card.scrollWidth - card.clientWidth;
    const clearOfLeft = span.start >= card.scrollLeft + margin || card.scrollLeft <= 0;
    const clearOfRight =
      span.end <= card.scrollLeft + card.clientWidth - margin || card.scrollLeft >= furthest;
    if (clearOfLeft && clearOfRight) return;

    const left = Math.max(0, Math.min(span.start - card.clientWidth / 4, furthest));
    if (Math.abs(left - card.scrollLeft) < 1) return;
    if (typeof card.scrollTo === 'function') {
      card.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    } else {
      card.scrollLeft = left;
    }
  }, [ref, active]);
}
