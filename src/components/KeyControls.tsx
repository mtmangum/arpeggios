import { MusicalKey, type Mode } from '../theory';

export type View = 'chord' | 'progression';

interface KeyControlsProps {
  musicalKey: MusicalKey;
  onKeyChange: (index: number, mode?: Mode) => void;
  view: View;
  onViewChange: (view: View) => void;
}

const views = [
  { value: 'chord', label: 'Single chord' },
  { value: 'progression', label: 'Progression' },
] as const;

const modes: readonly { value: Mode; label: string; short?: string }[] = [
  { value: 'major', label: 'Major' },
  // On a phone "Natural minor" would push the scale switch onto a line of its own.
  { value: 'minor', label: 'Natural minor', short: 'Minor' },
];

export function KeyControls({ musicalKey, onKeyChange, view, onViewChange }: KeyControlsProps) {
  return (
    <section className="panel key-panel" aria-label="Key and scale settings">
      <div className="mode-switch" aria-label="What to practise">
        {views.map((option) => (
          <button
            key={option.value}
            aria-pressed={view === option.value}
            onClick={() => onViewChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="mode-switch" aria-label="Scale mode">
        {modes.map((mode) => (
          <button
            key={mode.value}
            aria-pressed={musicalKey.mode === mode.value}
            onClick={() => onKeyChange(musicalKey.index, mode.value)}
            {...(mode.short && { 'aria-label': mode.label })}
          >
            {mode.short ? (
              <>
                <span className="label-long">{mode.label}</span>
                <span className="label-short" aria-hidden="true">
                  {mode.short}
                </span>
              </>
            ) : (
              mode.label
            )}
          </button>
        ))}
      </div>
      <div className="keys" aria-label="Musical key">
        {Array.from({ length: MusicalKey.count }, (_, index) => (
          <button
            key={index}
            aria-pressed={index === musicalKey.index}
            onClick={() => onKeyChange(index)}
          >
            {new MusicalKey(index, musicalKey.mode).label}
          </button>
        ))}
      </div>
    </section>
  );
}
