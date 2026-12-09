import { useEffect, useRef } from 'react';

/** True for a click or key press on the Play button itself, which starts or stops by its own. */
const onPlayButton = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest('.play-button');

/**
 * Calls `start` at the first tap, click, or Enter/Space press once `armed`, then calls `done`.
 * Browsers only let audio begin from such a gesture, so a link that asks for playback waits for
 * one instead of failing on load. A gesture on the Play button just disarms: the button does the
 * rest, and starting here as well would make its click stop what we just started.
 */
export function useStartOnGesture(armed: boolean, start: () => void, done: () => void): void {
  const latest = useRef({ start, done });
  latest.current = { start, done };
  useEffect(() => {
    if (!armed) return;
    const handle = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
      document.removeEventListener('click', handle, true);
      document.removeEventListener('keydown', handle, true);
      if (!onPlayButton(event.target)) latest.current.start();
      latest.current.done();
    };
    document.addEventListener('click', handle, true);
    document.addEventListener('keydown', handle, true);
    return () => {
      document.removeEventListener('click', handle, true);
      document.removeEventListener('keydown', handle, true);
    };
  }, [armed]);
}
