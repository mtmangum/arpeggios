import { PositionWindow, defaultSpan, positionStarts } from '../domain';

export type PositionChoice = number | 'all';

const presets = positionStarts().map((start) => new PositionWindow(start, defaultSpan));

/**
 * Which box of the neck to show and play: every position, or one of the presets that tile the
 * neck. Clicking the neck can start a box anywhere, so a start that is not a preset gets an
 * option of its own while it is chosen.
 */
export function ArpeggioPositionControl({
  value,
  onChange,
}: {
  value: PositionChoice;
  onChange: (value: PositionChoice) => void;
}) {
  const windows =
    value === 'all' || presets.some((window) => window.start === value)
      ? presets
      : [...presets, new PositionWindow(value, defaultSpan)].sort((a, b) => a.start - b.start);
  return (
    <label>
      Box
      <select
        value={value}
        onChange={(event) =>
          onChange(event.target.value === 'all' ? 'all' : Number(event.target.value))
        }
      >
        <option value="all">All positions</option>
        {windows.map((window) => (
          <option key={window.start} value={window.start}>
            Frets {window.label}
          </option>
        ))}
      </select>
    </label>
  );
}
