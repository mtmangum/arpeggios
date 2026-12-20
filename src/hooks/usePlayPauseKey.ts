import { useEffect, useRef } from 'react';

/** Controls that use Space (or the typing around it) themselves. */
function usesSpace(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  // A slider ignores Space, so a press after dragging one still plays or pauses.
  return target instanceof HTMLInputElement && target.type !== 'range';
}

/**
 * Buttons and links are activated by Space when they were reached with the keyboard. When the
 * focus is only left over from a click, Space is not a way to press them, so it can play and pause.
 * Where the browser cannot tell (it has no `:focus-visible`), the button keeps Space.
 */
function pressedByKeyboard(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const control = target.closest('button, a[href], summary, [role="button"], [role="menuitem"]');
  if (!control) return false;
  try {
    return control.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Space plays and pauses, as in a media player: `toggle` is called on a plain Space press unless
 * the focus is in a control that has its own use for it. It stops the page from scrolling, and
 * stops a button that still has the focus from also being pressed. Does nothing when `enabled`
 * is false, for example while a shared link is waiting for the first gesture, which starts
 * playback itself.
 */
export function usePlayPauseKey(toggle: () => void, enabled: boolean): void {
  const latest = useRef({ toggle, enabled });
  latest.current = { toggle, enabled };
  useEffect(() => {
    /** True from a Space press that was taken until its key comes up. */
    let taken = false;
    const down = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.defaultPrevented || !latest.current.enabled) return;
      if (usesSpace(event.target) || pressedByKeyboard(event.target)) return;
      // Holding the key repeats it; the press has been taken, so it stays taken.
      event.preventDefault();
      if (event.repeat) return;
      taken = true;
      latest.current.toggle();
    };
    // A focused button is pressed when Space comes up, so that must be stopped too.
    const up = (event: KeyboardEvent) => {
      if (event.key !== ' ' || !taken) return;
      taken = false;
      event.preventDefault();
    };
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    return () => {
      document.removeEventListener('keydown', down);
      document.removeEventListener('keyup', up);
    };
  }, []);
}
