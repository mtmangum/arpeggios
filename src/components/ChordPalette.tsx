import type { Chord, MusicalKey } from '../theory';

export type Extension = 'triads' | 'sevenths';

interface ChordPaletteProps {
  musicalKey: MusicalKey;
  extension: Extension;
  selected: Chord;
  onExtensionChange: (extension: Extension) => void;
  /** Reports the chord's place in the palette (0 = I). Chords are rebuilt on each read, so identity is not stable. */
  onSelect: (degreeIndex: number) => void;
}

const extensions = [
  { value: 'triads', label: 'Triads' },
  { value: 'sevenths', label: '7ths' },
] as const;

const qualityLabels: Record<Chord['quality'], string> = {
  major: 'major',
  minor: 'minor',
  diminished: 'Dim.',
  major7: 'maj7',
  minor7: 'min7',
  dominant7: 'dom7',
  halfDiminished: 'ø7',
  diminished7: 'dim7',
};

export function ChordPalette({
  musicalKey,
  extension,
  selected,
  onExtensionChange,
  onSelect,
}: ChordPaletteProps) {
  const chords = extension === 'triads' ? musicalKey.chords : musicalKey.seventhChords;
  return (
    <section className="panel chord-panel" aria-labelledby="key-title">
      <div className="section-heading">
        <h2 id="key-title">{musicalKey.name}</h2>
        <div className="mode-switch" aria-label="Chord extension">
          {extensions.map((option) => (
            <button
              key={option.value}
              aria-pressed={extension === option.value}
              onClick={() => onExtensionChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <div className="chords">
        {chords.map((chord, index) => (
          <button
            className={`chord ${chord.quality}`}
            key={chord.degree}
            aria-pressed={chord.name === selected.name}
            onClick={() => onSelect(index)}
          >
            <span className="degree">{chord.degree}</span>
            <strong>{chord.name}</strong>
            <span className="quality">{qualityLabels[chord.quality]}</span>
          </button>
        ))}
      </div>
      <p className="hint">Uppercase = major · lowercase = minor · ° = diminished</p>
    </section>
  );
}
