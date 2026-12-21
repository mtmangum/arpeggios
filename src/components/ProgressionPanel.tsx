import { ProgressionPlan, type GuideTone, type KeyboardPlan } from '../domain';
import type { MusicalKey, Progression } from '../theory';
import type { Extension } from './ChordPalette';

const extensions = [
  { value: 'triads', label: 'Triads' },
  { value: 'sevenths', label: '7ths' },
  { value: 'ninths', label: '9ths' },
  { value: 'sus2', label: 'Sus2' },
  { value: 'sus4', label: 'Sus4' },
] as const;

/** How the 7th lands on the next 3rd, in words. */
export function describeMove(semitones: number): string {
  if (semitones === 0) return 'stays put as a common tone';
  const size = Math.abs(semitones) === 1 ? 'a half step' : 'a whole step';
  return `${semitones < 0 ? 'falls' : 'rises'} ${size}`;
}

function GuideTones({ plan }: { plan: ProgressionPlan }) {
  const guides = plan.guideTones.filter((guide): guide is GuideTone => !!guide);
  if (guides.length === 0)
    return <p className="hint">No 7th-to-3rd resolutions in this progression.</p>;
  return (
    <ul className="guide-list" aria-label="Guide tones">
      {guides.map((guide) => (
        <li key={guide.from}>
          <strong>
            {plan.steps[guide.from].chord.name} → {plan.steps[guide.to].chord.name}
          </strong>
          <span>
            the 7th ({guide.seventh.tone.note.name}) {describeMove(guide.semitones)} to the 3rd (
            {guide.third.tone.note.name})
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProgressionPanel({
  musicalKey,
  extension,
  progressions,
  progressionIndex,
  plan,
  shown,
  playing,
  onExtensionChange,
  onProgressionChange,
  onSelectStep,
}: {
  musicalKey: MusicalKey;
  extension: Extension;
  progressions: readonly Progression[];
  progressionIndex: number;
  /**
   * The neck's plan (boxes and guide tones) or the keyboard's (ranges). Undefined when the chosen
   * pattern fits no box of some chord.
   */
  plan?: ProgressionPlan | KeyboardPlan;
  /** The chord whose box the fretboard is showing: the sounding one while playing. */
  shown: number;
  playing: boolean;
  onExtensionChange: (extension: Extension) => void;
  onProgressionChange: (index: number) => void;
  onSelectStep: (index: number) => void;
}) {
  return (
    <section className="panel chord-panel progression-panel" aria-labelledby="progression-title">
      <div className="section-heading">
        <h2 id="progression-title">{musicalKey.name} progression</h2>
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
      <label className="progression-select">
        Progression
        <select
          value={progressionIndex}
          onChange={(event) => onProgressionChange(Number(event.target.value))}
        >
          {progressions.map((progression, index) => (
            <option key={progression.id} value={index}>
              {progression.label} · {progression.style}
            </option>
          ))}
        </select>
      </label>
      {plan ? (
        <>
          <div className="chords progression-chords" aria-label="Chords in the progression">
            {plan.steps.map((step, index) => (
              <button
                key={index}
                className={`chord ${step.chord.quality}${playing && shown === index ? ' is-sounding' : ''}`}
                aria-pressed={shown === index}
                onClick={() => onSelectStep(index)}
              >
                <span className="degree">{step.chord.degree}</span>
                <strong>{step.chord.name}</strong>
                <span className="quality">
                  {plan instanceof ProgressionPlan
                    ? `frets ${plan.steps[index].shape.window.label}`
                    : plan.steps[index].shape.label}
                </span>
              </button>
            ))}
          </div>
          {plan instanceof ProgressionPlan && <GuideTones plan={plan} />}
        </>
      ) : (
        <p className="hint">
          This pattern doesn’t fit every chord of the progression. Try another pattern.
        </p>
      )}
    </section>
  );
}
