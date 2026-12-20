import type { Chord, Extension, MusicalKey } from '../theory';

export type { Extension };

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
  { value: 'ninths', label: '9ths' },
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
  major9: 'maj9',
  minor9: 'min9',
  dominant9: 'dom9',
  minor7flat9: 'min7♭9',
  halfDiminishedFlat9: 'ø♭9',
  dominant7flat9: '7♭9',
};

/** Long names (Bm7♭5♭9) are set smaller so seven fit across. */
const sizeClass = (name: string) =>
  name.length >= 7 ? ' longer' : name.length >= 6 ? ' long' : '';

export function ChordPalette({
  musicalKey,
  extension,
  selected,
  onExtensionChange,
  onSelect,
}: ChordPaletteProps) {
  const chords = musicalKey.chordsFor(extension);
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
            className={`chord ${chord.quality}${sizeClass(chord.name)}`}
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
