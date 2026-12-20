import type { Chord, Progression } from '../theory';
import { arpeggioPatterns, type ArpeggioPattern, type Subdivision } from './ArpeggioPattern';
import { joinParts, timedEvents, type SequenceEvent, type TimedSequence } from './ArpeggioSequence';
import type { ArpeggioShape } from './ArpeggioShape';
import { Fretboard, type ChordRole, type ChordTone, type SoundingNote } from './Fretboard';
import { ladderRun } from './LadderRun';
import type { ProgressionPlan } from './ProgressionPlan';

/** Which instrument the page shows and plays. */
export type Instrument = 'guitar' | 'keyboard';
export const instruments: readonly Instrument[] = ['guitar', 'keyboard'];

/**
 * Patterns for each instrument. The ladder patterns only read pitches, so they suit any
 * instrument; the string patterns (Travis, fingerpicking, sweep) need a guitar's strings.
 */
export function patternsFor(instrument: Instrument): readonly ArpeggioPattern[] {
  return instrument === 'guitar'
    ? arpeggioPatterns
    : arpeggioPatterns.filter((pattern) => pattern.kind === 'ladder');
}

/** A chord tone on one key of the keyboard. */
export class KeyNote implements SoundingNote {
  constructor(
    readonly midi: number,
    readonly tone: ChordTone,
  ) {}
}

/**
 * The keys drawn: C2 to B6 (MIDI 36 to 95; middle C, C4, is 60). Low enough for every note a
 * guitar's neck holds, from the open low E (E2) up.
 */
export const keyboardRange = { low: 36, high: 95 } as const;
/** Keys in one hand range: two octaves, so an arpeggio climbs twice through the chord. */
export const keyboardSpan = 24;

const letters = 'CDEFGAB';
const naturals = [0, 2, 4, 5, 7, 9, 11];
const alters: Record<string, number> = { '♯': 1, '♭': -1, '𝄪': 2, '𝄫': -2 };

/** A spelled note with its octave, as on a keyboard: C4 is middle C, and B♯3 sounds as C4. */
export function pitchName(note: SoundingNote): string {
  const name = note.tone.note.name;
  const letter = letters.indexOf(name[0]);
  const octave = (note.midi - (alters[name.slice(1)] ?? 0) - naturals[letter]) / 12 - 1;
  return `${name}${octave}`;
}

/** A run of keys one hand covers: from `start` to `end`, both included. */
export class KeyWindow {
  constructor(
    readonly start: number,
    readonly span: number,
  ) {
    if (!Number.isInteger(start) || !Number.isInteger(span) || span < 1)
      throw new Error('Invalid key window');
  }
  get end(): number {
    return this.start + this.span - 1;
  }
  contains(midi: number): boolean {
    return midi >= this.start && midi <= this.end;
  }
}

/**
 * The chord tones in a range of keys, one per pitch, low to high: the keyboard's counterpart of
 * a box on the neck. Any twelve keys in a row hold every pitch, so every range holds every tone.
 */
export class KeyboardShape {
  private constructor(
    readonly chord: Chord,
    readonly window: KeyWindow,
    readonly notes: readonly KeyNote[],
  ) {}

  /**
   * Where a chord's range starts unless one is chosen: on its root, in the octave around middle C
   * (G3 to F♯4), so the two octaves above it sit on the treble staff.
   */
  static defaultStart(chord: Chord): number {
    return 55 + ((chord.root.pitchClass - 7 + 12) % 12);
  }

  static forChord(
    chord: Chord,
    start = KeyboardShape.defaultStart(chord),
    span = keyboardSpan,
  ): KeyboardShape {
    const window = new KeyWindow(start, span);
    if (window.start < keyboardRange.low || window.end > keyboardRange.high)
      throw new Error(`Invalid range: ${start}`);
    const tones = Fretboard.tones(chord);
    const notes: KeyNote[] = [];
    for (let midi = window.start; midi <= window.end; midi++) {
      const tone = tones.find((candidate) => candidate.note.pitchClass === midi % 12);
      if (tone) notes.push(new KeyNote(midi, tone));
    }
    return new KeyboardShape(chord, window, notes);
  }

  /**
   * The keyboard's side of a box on the neck: the keyboard and the neck share one position, so
   * the range runs from the box's lowest note to its highest (a C4 on one is a C4 on the other).
   * Inside it the keyboard has every chord tone, so it holds all the box's notes and fills the
   * gaps a box can have: frets 6–9 for C major, for example, miss G3 and C4, which sit at the 5th
   * fret just outside it, but a piano has no reason to skip them.
   */
  static forNeck(shape: ArpeggioShape): KeyboardShape {
    const { notes } = shape;
    if (notes.length === 0) throw new Error(`The box holds no notes of ${shape.chord.name}`);
    const low = notes[0].midi;
    const high = notes[notes.length - 1].midi;
    return KeyboardShape.forChord(shape.chord, low, high - low + 1);
  }

  has(note: { midi: number }): boolean {
    return this.notes.some((own) => own.midi === note.midi);
  }

  /** The chord as a few notes to play together: the lowest of each chord tone, low to high. */
  get voicing(): readonly KeyNote[] {
    const lowest = new Map<ChordRole, KeyNote>();
    for (const note of this.notes)
      if (!lowest.has(note.tone.role)) lowest.set(note.tone.role, note);
    return [...lowest.values()].sort((a, b) => a.midi - b.midi);
  }

  /** The range by its first and last chord tones, such as "C4–G5". */
  get label(): string {
    const { notes } = this;
    return notes.length ? `${pitchName(notes[0])}–${pitchName(notes[notes.length - 1])}` : '';
  }
}

/** Width of one note in the note strip, and of the bar line drawn before a bar. */
export const noteCellWidth = 4;
const barWidth = 2;

/**
 * The keyboard's readout in place of tab: each note's name and octave, a fixed-width cell each,
 * with a bar line before each index in `barStarts`.
 */
export function renderNoteStrip(
  events: readonly SequenceEvent<SoundingNote>[],
  barStarts: ReadonlySet<number> = new Set(),
): string {
  return events
    .map(({ note }, index) => {
      const name = pitchName(note);
      const cell = name + ' '.repeat(Math.max(1, noteCellWidth - [...name].length));
      return barStarts.has(index) && index > 0 ? `| ${cell}` : cell;
    })
    .join('');
}

/** Where a note's cell starts in the note strip, in characters, and how wide it is. */
export function noteStripCell(
  index: number,
  barStarts: ReadonlySet<number> = new Set(),
): { column: number; width: number } {
  let bars = 0;
  for (const start of barStarts) if (start > 0 && start <= index) bars++;
  return { column: noteCellWidth * index + barWidth * bars, width: noteCellWidth - 1 };
}

/** A pattern played up and down a range of keys: a timed list of notes that loops. */
export class KeyboardSequence implements TimedSequence {
  private constructor(
    readonly shape: KeyboardShape,
    readonly pattern: ArpeggioPattern,
    readonly subdivision: Subdivision,
    readonly events: readonly SequenceEvent<KeyNote>[],
  ) {}

  /** Only ladder patterns fit a keyboard; a string pattern gives no notes. */
  static build(
    shape: KeyboardShape,
    pattern: ArpeggioPattern = arpeggioPatterns[0],
    subdivision: Subdivision = 'eighth',
    beats?: number,
  ): KeyboardSequence {
    const run = pattern.kind === 'ladder' ? ladderRun(shape.chord, shape.notes, pattern) : [];
    return new KeyboardSequence(shape, pattern, subdivision, timedEvents(run, subdivision, beats));
  }

  get partLabels(): readonly string[] {
    return [this.shape.chord.name];
  }

  get totalBeats(): number {
    const last = this.events[this.events.length - 1];
    return last ? last.startBeat + last.durationBeats : 0;
  }

  durationSeconds(bpm: number): number {
    return (this.totalBeats * 60) / bpm;
  }

  toTab(): string {
    return renderNoteStrip(this.events);
  }
}

/** One chord of a progression on the keyboard, with its range and notes. */
export interface KeyboardStep {
  readonly chord: Chord;
  readonly shape: KeyboardShape;
  readonly sequence: KeyboardSequence;
}

/** A progression on the keyboard as one loop: each chord's bar, one after another. */
export class KeyboardProgressionSequence implements TimedSequence {
  readonly events: readonly SequenceEvent<KeyNote>[];
  readonly barStarts: ReadonlySet<number>;

  constructor(
    readonly steps: readonly KeyboardStep[],
    readonly beatsPerChord: number,
  ) {
    const joined = joinParts(
      steps.map((step) => step.sequence),
      beatsPerChord,
    );
    this.events = joined.events;
    this.barStarts = joined.barStarts;
  }

  get partLabels(): readonly string[] {
    return this.steps.map((step) => step.chord.name);
  }

  /** Each chord takes the whole bars its run needs, so the loop is as long as they add up to. */
  get totalBeats(): number {
    const last = this.events[this.events.length - 1];
    return last
      ? Math.ceil((last.startBeat + last.durationBeats) / this.beatsPerChord - 1e-9) *
          this.beatsPerChord
      : 0;
  }

  durationSeconds(bpm: number): number {
    return (this.totalBeats * 60) / bpm;
  }

  toTab(): string {
    return renderNoteStrip(this.events, this.barStarts);
  }
}

/**
 * A progression on the keyboard: each chord in its own range, starting on its root near middle
 * C. (Choosing the ranges to keep the hand close, as the neck does, is still to come.)
 */
export class KeyboardPlan {
  readonly sequence: KeyboardProgressionSequence;

  private constructor(
    readonly progression: Progression,
    readonly steps: readonly KeyboardStep[],
    readonly beatsPerChord: number,
  ) {
    this.sequence = new KeyboardProgressionSequence(steps, beatsPerChord);
  }

  static build(
    progression: Progression,
    pattern: ArpeggioPattern = arpeggioPatterns[0],
    subdivision: Subdivision = 'eighth',
    beatsPerChord = 4,
  ): KeyboardPlan {
    if (progression.chords.length === 0) throw new Error('A progression needs at least one chord');
    const steps = progression.chords.map((chord): KeyboardStep => {
      const shape = KeyboardShape.forChord(chord);
      const sequence = KeyboardSequence.build(shape, pattern, subdivision, beatsPerChord);
      if (sequence.events.length === 0)
        throw new Error(`The pattern does not fit ${chord.name} on the keyboard`);
      return { chord, shape, sequence };
    });
    return new KeyboardPlan(progression, steps, beatsPerChord);
  }

  /**
   * The keyboard's side of a plan for the neck: every chord on the very notes of its box, so the
   * two instruments play the same pitches step for step.
   */
  static forNeck(
    plan: ProgressionPlan,
    pattern: ArpeggioPattern,
    subdivision: Subdivision,
  ): KeyboardPlan {
    const steps = plan.steps.map((step): KeyboardStep => {
      const shape = KeyboardShape.forNeck(step.shape);
      const sequence = KeyboardSequence.build(shape, pattern, subdivision, plan.beatsPerChord);
      if (sequence.events.length === 0)
        throw new Error(`The pattern does not fit ${step.chord.name} on the keyboard`);
      return { chord: step.chord, shape, sequence };
    });
    return new KeyboardPlan(plan.progression, steps, plan.beatsPerChord);
  }

  /** Semitones the range moves from the chord before (the last, for the first chord). */
  handMove(index: number): { semitones: number; from: number } {
    const from = (index - 1 + this.steps.length) % this.steps.length;
    return {
      semitones: this.steps[index].shape.window.start - this.steps[from].shape.window.start,
      from,
    };
  }
}
