import { useId, useState } from 'react';

export const minTempo = 40;
export const maxTempo = 220;
/** How far the Slower and Faster buttons move the tempo. */
const nudge = 5;

const clamp = (value: number) => Math.min(maxTempo, Math.max(minTempo, value));

/**
 * Tempo in beats per minute. Typing is left alone until you finish: a value inside the range
 * takes effect as soon as it is typed, but nothing is clamped or reset mid-edit, so "120" can be
 * typed digit by digit and the field can be cleared. Leaving the field (or Enter) settles it into
 * range; Escape puts the old tempo back. Big Slower and Faster buttons do the common job of
 * nudging it, which is fiddly with a phone's number keyboard and the browser's tiny spinner.
 */
export function TempoControl({
  tempo,
  onChange,
}: {
  tempo: number;
  onChange: (tempo: number) => void;
}) {
  const id = useId();
  /** What is typed while the field is being edited; null when it just shows the tempo. */
  const [draft, setDraft] = useState<string | null>(null);

  const settle = () => {
    if (draft === null) return;
    const typed = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(typed)) onChange(clamp(Math.round(typed)));
    setDraft(null);
  };

  return (
    <div className="tempo-field" role="group" aria-label="Tempo controls">
      <label htmlFor={id}>Tempo</label>
      <button
        type="button"
        className="nudge"
        aria-label={`Slower by ${nudge} beats per minute`}
        disabled={tempo <= minTempo}
        onClick={() => {
          setDraft(null);
          onChange(clamp(tempo - nudge));
        }}
      >
        −
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        enterKeyHint="done"
        min={minTempo}
        max={maxTempo}
        step={1}
        value={draft ?? String(tempo)}
        onChange={(event) => {
          setDraft(event.target.value);
          const typed = Number(event.target.value);
          if (
            event.target.value.trim() !== '' &&
            Number.isInteger(typed) &&
            typed >= minTempo &&
            typed <= maxTempo
          )
            onChange(typed);
        }}
        onFocus={(event) => event.target.select()}
        onBlur={settle}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            settle();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            setDraft(null);
            event.currentTarget.blur();
          }
        }}
      />
      <button
        type="button"
        className="nudge"
        aria-label={`Faster by ${nudge} beats per minute`}
        disabled={tempo >= maxTempo}
        onClick={() => {
          setDraft(null);
          onChange(clamp(tempo + nudge));
        }}
      >
        +
      </button>
    </div>
  );
}
