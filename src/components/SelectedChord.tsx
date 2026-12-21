import {
  Fretboard,
  type ChordRole,
  type KeyboardPlan,
  type ProgressionPlan,
  type SoundingNote,
} from '../domain';
import type { Chord } from '../theory';

const qualityNames: Record<Chord['quality'], string> = {
  major: 'major triad',
  minor: 'minor triad',
  diminished: 'diminished triad',
  sus2: 'suspended 2nd',
  sus4: 'suspended 4th',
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
  // A sus chord's 2nd or 4th stands in the third's place, so it takes the third's colour.
  '2': 'tone-third',
  '3': 'tone-third',
  '4': 'tone-third',
  '5': 'tone-fifth',
  '7': 'tone-seventh',
  '9': 'tone-ninth',
};

/** Interval above the root, from the tone's role and its distance in semitones. */
function intervalName(role: ChordRole, semitones: number): string {
  if (role === 'R') return 'root';
  const names: Record<string, string> = {
    '2-2': 'major 2nd',
    '4-5': 'perfect 4th',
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

/** How the range moved on the keyboard, in words: "same range as G", "up 5 semitones from C". */
export function describeKeyMove(semitones: number, from: string): string {
  if (semitones === 0) return `same range as ${from}`;
  const size = Math.abs(semitones);
  return `${semitones > 0 ? 'up' : 'down'} ${size} ${size === 1 ? 'semitone' : 'semitones'} from ${from}`;
}

/** What the progression view adds to the card, for either instrument. */
export interface ProgressionDetailInfo {
  /** The chords of the loop, in order. */
  readonly strip: readonly { readonly degree: string; readonly name: string }[];
  /** Which of them this is. */
  readonly index: number;
  /** What the hand position is called: a box on the neck, a range on the keyboard. */
  readonly label: string;
  /** Where it is and how far the hand moved to get there. */
  readonly text: string;
}

/** The neck's detail: the chord's box and how far it moved from the chord before. */
export function guitarDetail(plan: ProgressionPlan, index: number): ProgressionDetailInfo {
  const { steps } = plan;
  const move = plan.handMove(index);
  const { window } = steps[index].shape;
  return {
    strip: steps.map(({ chord }) => ({ degree: chord.degree, name: chord.name })),
    index,
    label: 'Box',
    text:
      `Frets ${window.start}–${window.end}${window.includesOpen ? ' plus open strings' : ''}` +
      (steps.length > 1 ? ` · ${describeHandMove(move.frets, steps[move.from].chord.name)}` : ''),
  };
}

/** The keyboard's detail: the chord's range and how far it moved from the chord before. */
export function keyboardDetail(plan: KeyboardPlan, index: number): ProgressionDetailInfo {
  const { steps } = plan;
  const move = plan.handMove(index);
  return {
    strip: steps.map(({ chord }) => ({ degree: chord.degree, name: chord.name })),
    index,
    label: 'Range',
    text:
      steps[index].shape.label +
      (steps.length > 1
        ? ` · ${describeKeyMove(move.semitones, steps[move.from].chord.name)}`
        : ''),
  };
}

/**
 * What the progression view adds to the card: where the chord sits in the loop, and where the
 * hand plays it and how far it moved to get there. (The guide tones are listed in the
 * progression panel.)
 */
function ProgressionDetail({ detail }: { detail: ProgressionDetailInfo }) {
  const { strip, index } = detail;
  return (
    <div className="progression-detail">
      <ol className="step-strip" aria-label={`Chord ${index + 1} of ${strip.length}`}>
        {strip.map((other, i) => (
          <li
            key={i}
            className={i === index ? 'is-current' : undefined}
            aria-current={i === index ? 'step' : undefined}
          >
            <span>{other.degree}</span>
            <strong>{other.name}</strong>
          </li>
        ))}
      </ol>
      <p className="detail-line">
        <span className="detail-label">{detail.label}</span>
        <span className="detail-box">{detail.text}</span>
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
  /** Where the chord is played (a box or a range of keys); a tone sounds at its lowest note there. */
  shape: { readonly voicing: readonly SoundingNote[] };
  /** Called with the pitch of the tone that was clicked. */
  onSoundTone: (midi: number) => void;
  /** In progression view: the loop, which chord of it this is, and where it is played. */
  progression?: ProgressionDetailInfo;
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
      {progression && <ProgressionDetail detail={progression} />}
    </aside>
  );
}
