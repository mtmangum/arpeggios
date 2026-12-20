import { Fretboard, type ArpeggioShape, type ChordRole, type ProgressionPlan } from '../domain';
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
  major9: 'major 9th',
  minor9: 'minor 9th',
  dominant9: 'dominant 9th',
  minor7flat9: 'minor 7th ♭9',
  halfDiminishedFlat9: 'half-diminished 7th ♭9',
  dominant7flat9: 'dominant 7th ♭9',
};

const roleClass: Record<ChordRole, string> = {
  R: 'tone-root',
  '3': 'tone-third',
  '5': 'tone-fifth',
  '7': 'tone-seventh',
  '9': 'tone-ninth',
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
    // Counted within the octave, so a 9th is a step or two over the root.
    '9-1': 'minor 9th',
    '9-2': 'major 9th',
  };
  return names[`${role}-${semitones}`] ?? `${semitones} semitones`;
}

const maxTones = 5;

/** How the box moved, in words: "same box as G", "up 2 frets from C". */
export function describeHandMove(frets: number, from: string): string {
  if (frets === 0) return `same box as ${from}`;
  return `${frets > 0 ? 'up' : 'down'} ${Math.abs(frets)} ${Math.abs(frets) === 1 ? 'fret' : 'frets'} from ${from}`;
}

/**
 * What the progression view adds to the card: where the chord sits in the loop, and which box it
 * is played in and how far the hand moved to get there. (The guide tones are listed in the
 * progression panel.)
 */
function ProgressionDetail({ plan, index }: { plan: ProgressionPlan; index: number }) {
  const { steps } = plan;
  const step = steps[index];
  const move = plan.handMove(index);
  const { window } = step.shape;
  const name = (i: number) => steps[i].chord.name;
  return (
    <div className="progression-detail">
      <ol className="step-strip" aria-label={`Chord ${index + 1} of ${steps.length}`}>
        {steps.map((other, i) => (
          <li
            key={i}
            className={i === index ? 'is-current' : undefined}
            aria-current={i === index ? 'step' : undefined}
          >
            <span>{other.chord.degree}</span>
            <strong>{other.chord.name}</strong>
          </li>
        ))}
      </ol>
      <p className="detail-line">
        <span className="detail-label">Box</span>
        <span className="detail-box">
          Frets {window.start}–{window.end}
          {window.includesOpen && ' plus open strings'}
          {steps.length > 1 && ` · ${describeHandMove(move.frets, name(move.from))}`}
        </span>
      </p>
    </div>
  );
}

export function SelectedChord({
  chord,
  shape,
  onSoundTone,
  progression,
}: {
  chord: Chord;
  /** The box the chord is played in; a tone sounds at its lowest note there. */
  shape: ArpeggioShape;
  /** Called with the pitch of the tone that was clicked. */
  onSoundTone: (midi: number) => void;
  /** In progression view: the plan and which of its chords this is. */
  progression?: { plan: ProgressionPlan; index: number };
}) {
  const tones = Fretboard.tones(chord);
  const pitch = new Map(shape.voicing.map((note) => [note.tone.role, note.midi]));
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
            <button
              type="button"
              className="tone-button"
              onClick={() => {
                const midi = pitch.get(role);
                if (midi !== undefined) onSoundTone(midi);
              }}
              aria-label={`Play ${note.name}, the ${intervalName(role, (note.pitchClass - chord.root.pitchClass + 12) % 12)}`}
            >
              <i className={`tone-dot ${roleClass[role]}`} aria-hidden="true" />
              <strong>{note.name}</strong>
              <span>
                {role} · {intervalName(role, (note.pitchClass - chord.root.pitchClass + 12) % 12)}
              </span>
            </button>
          </li>
        ))}
        {/* Invisible rows keep the card the same height whatever the chord has (a triad has no 7th or 9th). */}
        {Array.from({ length: maxTones - tones.length }, (_, index) => (
          <li key={`blank-${index}`} className="placeholder" aria-hidden="true">
            <i className="tone-dot" />
            <strong>–</strong>
            <span>–</span>
          </li>
        ))}
      </ul>
      {progression && <ProgressionDetail plan={progression.plan} index={progression.index} />}
    </aside>
  );
}
