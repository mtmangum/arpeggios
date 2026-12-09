import { MusicalKey, type Mode } from '../theory';

interface KeyControlsProps {
  musicalKey: MusicalKey;
  onKeyChange: (index: number, mode?: Mode) => void;
}

const modes = [
  { value: 'major', label: 'Major' },
  { value: 'minor', label: 'Natural minor' },
] as const;

export function KeyControls({ musicalKey, onKeyChange }: KeyControlsProps) {
  return (
    <section className="panel key-panel" aria-label="Key and scale settings">
      <div className="mode-switch" aria-label="Scale mode">
        {modes.map((mode) => (
          <button
            key={mode.value}
            aria-pressed={musicalKey.mode === mode.value}
            onClick={() => onKeyChange(musicalKey.index, mode.value)}
          >
            {mode.label}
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
