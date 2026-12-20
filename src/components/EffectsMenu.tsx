import { useEffect, useId, useRef, useState } from 'react';
import type { PatternPlayback } from '../hooks/usePatternPlayback';
import type { Instrument } from '../domain';
import { delayDivisions, maxFeedback, voicesFor } from '../services';

/**
 * A settings gear in the neck card's heading that opens the instrument's sound and the delay in a
 * popover. The delay's first control switches it on and off; the rest tune it. The gear fills with the accent
 * colour while the delay is on, like the pressed Play button, so a switch hidden in the popover
 * is not forgotten.
 */
export function EffectsMenu({
  playback,
  instrument = 'guitar',
}: {
  playback: PatternPlayback;
  /** Whose sounds the Sound list offers. */
  instrument?: Instrument;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const { delay, setDelay } = playback;
  const on = delay.enabled;

  // Dismiss on an outside tap or Escape, handing focus back to the gear.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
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

  return (
    <div className="effects-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`gear-button${on ? ' is-active' : ''}`}
        aria-label={on ? 'Settings (delay on)' : 'Settings'}
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            fill="currentColor"
            fillRule="evenodd"
            d="M9.97 4.68L10.05 1.99L13.95 1.99L14.03 4.68A7.6 7.6 0 0 1 15.74 5.39L15.74 5.39L17.70 3.54L20.46 6.30L18.61 8.26A7.6 7.6 0 0 1 19.32 9.97L19.32 9.97L22.01 10.05L22.01 13.95L19.32 14.03A7.6 7.6 0 0 1 18.61 15.74L18.61 15.74L20.46 17.70L17.70 20.46L15.74 18.61A7.6 7.6 0 0 1 14.03 19.32L14.03 19.32L13.95 22.01L10.05 22.01L9.97 19.32A7.6 7.6 0 0 1 8.26 18.61L8.26 18.61L6.30 20.46L3.54 17.70L5.39 15.74A7.6 7.6 0 0 1 4.68 14.03L4.68 14.03L1.99 13.95L1.99 10.05L4.68 9.97A7.6 7.6 0 0 1 5.39 8.26L5.39 8.26L3.54 6.30L6.30 3.54L8.26 5.39A7.6 7.6 0 0 1 9.97 4.68ZM15.4 12A3.4 3.4 0 1 0 8.6 12A3.4 3.4 0 1 0 15.4 12Z"
          />
        </svg>
      </button>
      <div
        id={popoverId}
        className={`effects-popover${open ? ' is-open' : ''}`}
        role="group"
        aria-label="Sound and delay settings"
      >
        <label>
          Sound
          <select
            value={playback.voiceId}
            onChange={(event) => playback.setVoice(event.target.value)}
          >
            {voicesFor(instrument).map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <hr />
        <button
          type="button"
          className="toggle-button"
          aria-pressed={on}
          onClick={() => setDelay({ enabled: !on })}
        >
          Delay
        </button>
        <label>
          Time
          <select
            value={delay.division}
            onChange={(event) => setDelay({ division: event.target.value })}
          >
            {delayDivisions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Repeats
          <input
            type="range"
            min={0}
            max={maxFeedback}
            step={0.05}
            value={delay.feedback}
            onChange={(event) => setDelay({ feedback: Number(event.target.value) })}
          />
        </label>
        <label>
          Mix
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={delay.mix}
            onChange={(event) => setDelay({ mix: Number(event.target.value) })}
          />
        </label>
      </div>
    </div>
  );
}
