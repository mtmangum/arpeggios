import { Fretboard, type ChordRole, type GuideTone, type ProgressionPlan } from '../domain';
import { describeMove } from './ProgressionPanel';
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

/** How the box moved, in words: "same box as G", "up 2 frets from C". */
export function describeHandMove(frets: number, from: string): string {
  if (frets === 0) return `same box as ${from}`;
  return `${frets > 0 ? 'up' : 'down'} ${Math.abs(frets)} ${Math.abs(frets) === 1 ? 'fret' : 'frets'} from ${from}`;
}

/**
 * What the progression view adds to the card: where the chord sits in the loop, which box it is
 * played in and how far the hand moved to get there, and the guide tones that lead in and out.
 */
function ProgressionDetail({ plan, index }: { plan: ProgressionPlan; index: number }) {
  const { steps } = plan;
  const step = steps[index];
  const move = plan.handMove(index);
  const incoming = plan.incomingGuide(index);
  const outgoing = plan.outgoingGuide(index);
  const { window } = step.shape;
  const name = (i: number) => steps[i].chord.name;
  const note = (tone: GuideTone['seventh']) => tone.tone.note.name;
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
      <div className="detail-line">
        <span className="detail-label">Guide tones</span>
        {/* With 7th chords some chords have two guide tones, some one, some none: keep the room so
            the card, and the neck below it, do not move as the progression plays. */}
        <ul className={`detail-guides${step.chord.isSeventh ? ' reserve-room' : ''}`}>
          {incoming && (
            <li>
              The 7th ({note(incoming.seventh)}) of {name(incoming.from)}{' '}
              {describeMove(incoming.semitones)} to this 3rd ({note(incoming.third)})
            </li>
          )}
          {outgoing && (
            <li>
              This 7th ({note(outgoing.seventh)}) {describeMove(outgoing.semitones)} to the 3rd (
              {note(outgoing.third)}) of {name(outgoing.to)}
            </li>
          )}
          {!incoming && !outgoing && (
            <li className="detail-none">
              {step.chord.isSeventh
                ? 'No 7th-to-3rd resolution at this chord'
                : 'Switch to 7ths to see guide tones'}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

export function SelectedChord({
  chord,
  progression,
}: {
  chord: Chord;
  /** In progression view: the plan and which of its chords this is. */
  progression?: { plan: ProgressionPlan; index: number };
}) {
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
      {progression && <ProgressionDetail plan={progression.plan} index={progression.index} />}
    </aside>
  );
}
