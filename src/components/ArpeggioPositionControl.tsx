import { PositionWindow, positionStarts } from '../domain';

export type PositionChoice = number | 'all';

const span = 4;
const windows = positionStarts(undefined, span).map((start) => new PositionWindow(start, span));

/** All, then one button per position, labelled by the frets it covers. */
export function ArpeggioPositionControl({
  value,
  onChange,
}: {
  value: PositionChoice;
  onChange: (value: PositionChoice) => void;
}) {
  return (
    <div className="mode-switch" role="group" aria-label="Neck position, by frets">
      <button aria-pressed={value === 'all'} onClick={() => onChange('all')}>
        All
      </button>
      {windows.map((window) => (
        <button
          key={window.start}
          aria-pressed={value === window.start}
          aria-label={`Frets ${window.label}`}
          onClick={() => onChange(window.start)}
        >
          {window.label}
        </button>
      ))}
    </div>
  );
}
