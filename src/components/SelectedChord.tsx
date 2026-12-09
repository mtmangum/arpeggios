import { Fretboard, type ChordRole } from '../domain';
import type { Chord } from '../theory';

const qualityNames: Record<Chord['quality'], string> = {
  major: 'major triad',
  minor: 'minor triad',
  diminished: 'diminished triad',
  major7: 'major 7th',
  minor7: 'minor 7th',
  dominant7: 'dominant 7th',
  halfDiminished: 'half-diminished 7th',
  diminished7: 'diminished 7th',
};

const roleClass: Record<ChordRole, string> = {
  R: 'tone-root',
  '3': 'tone-third',
  '5': 'tone-fifth',
  '7': 'tone-seventh',
};

/** Interval above the root, from the tone's role and its distance in semitones. */
function intervalName(role: ChordRole, semitones: number): string {
  if (role === 'R') return 'root';
  const names: Record<string, string> = {
    '3-3': 'minor 3rd',
    '3-4': 'major 3rd',
    '5-6': 'diminished 5th',
    '5-7': 'perfect 5th',
    '7-9': 'diminished 7th',
    '7-10': 'minor 7th',
    '7-11': 'major 7th',
  };
  return names[`${role}-${semitones}`] ?? `${semitones} semitones`;
}

const maxTones = 4;

export function SelectedChord({ chord }: { chord: Chord }) {
  const tones = Fretboard.tones(chord);
  return (
    <aside className="panel detail" aria-labelledby="detail-title">
      <div className="section-heading">
        <h2 id="detail-title">Selected chord</h2>
      </div>
      <p className="chord-function">
        <strong className="chord-name">{chord.name}</strong>
        <span>
          {chord.degree} · {qualityNames[chord.quality]}
        </span>
      </p>
      <ul className="tone-list">
        {tones.map(({ role, note }) => (
          <li key={role}>
            <i className={`tone-dot ${roleClass[role]}`} aria-hidden="true" />
            <strong>{note.name}</strong>
            <span>
              {role} · {intervalName(role, (note.pitchClass - chord.root.pitchClass + 12) % 12)}
            </span>
          </li>
        ))}
        {/* A triad has no 7th; an invisible row keeps the card the same height as for a seventh chord. */}
        {tones.length < maxTones && (
          <li className="placeholder" aria-hidden="true">
            <i className="tone-dot" />
            <strong>–</strong>
            <span>–</span>
          </li>
        )}
      </ul>
    </aside>
  );
}
