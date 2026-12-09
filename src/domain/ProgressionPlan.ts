import type { Chord, Progression } from '../theory';
import { arpeggioPatterns, type ArpeggioPattern, type Subdivision } from './ArpeggioPattern';
import { ArpeggioSequence, SequenceEvent, renderTab, type TimedSequence } from './ArpeggioSequence';
import { ArpeggioShape, defaultSpan } from './ArpeggioShape';
import { Fretboard, type FretNote } from './Fretboard';

/** The box starts a plan may use: `min` to `max` inclusive. */
export interface StartRange {
  readonly min: number;
  readonly max: number;
}

/** How many frets either side of a clicked start the hand may roam, in "keep it near here". */
export const areaReach = 2;

/**
 * The area chosen by clicking the neck at a box start: every start within `areaReach` frets of
 * it, kept inside the neck. Boxes starting here lie within frets `min` to `max + span - 1`.
 */
export function areaStarts(
  start: number,
  fretboard = new Fretboard(),
  span = defaultSpan,
): StartRange {
  const last = fretboard.fretCount - span + 1;
  return { min: Math.max(1, start - areaReach), max: Math.min(last, start + areaReach) };
}

/** One chord of the progression with the box and notes chosen for it. */
export interface PlanStep {
  readonly chord: Chord;
  readonly shape: ArpeggioShape;
  readonly sequence: ArpeggioSequence;
}

/** The 7th of one chord falling (or rising) a step to the 3rd of the next. */
export interface GuideTone {
  /** Index of the chord whose 7th moves. */
  readonly from: number;
  /** Index of the chord whose 3rd it lands on: the next chord, wrapping at the loop. */
  readonly to: number;
  readonly seventh: FretNote;
  readonly third: FretNote;
  /** Distance from the 7th to the 3rd in semitones: -1 is a half step down, 0 a common tone. */
  readonly semitones: number;
}

/** A whole progression as one loop: each chord's bar, one after another. */
export class ProgressionSequence implements TimedSequence {
  readonly events: readonly SequenceEvent[];
  readonly barStarts: ReadonlySet<number>;

  constructor(
    readonly steps: readonly PlanStep[],
    readonly beatsPerChord: number,
  ) {
    const events: SequenceEvent[] = [];
    const barStarts = new Set<number>();
    steps.forEach((step, part) => {
      barStarts.add(events.length);
      for (const event of step.sequence.events)
        events.push(
          new SequenceEvent(
            events.length,
            event.note,
            part * beatsPerChord + event.startBeat,
            event.durationBeats,
            part,
          ),
        );
    });
    this.events = events;
    this.barStarts = barStarts;
  }

  get partLabels(): readonly string[] {
    return this.steps.map((step) => step.chord.name);
  }

  get totalBeats(): number {
    return this.steps.length * this.beatsPerChord;
  }

  durationSeconds(bpm: number): number {
    return (this.totalBeats * 60) / bpm;
  }

  toTab(labels?: readonly string[]): string {
    return renderTab(this.events, labels, this.barStarts);
  }
}

/**
 * Chooses which arpeggio box to use on each chord of a progression so the hand moves as little
 * as possible and each chord's line leads into the next, including from the last chord back to
 * the first. This is the same dynamic-programming idea as Chord Atlas's voicing search, with
 * arpeggio boxes in place of chord shapes.
 */
export class ProgressionPlan {
  readonly sequence: ProgressionSequence;
  readonly guideTones: readonly (GuideTone | undefined)[];

  private constructor(
    readonly progression: Progression,
    readonly steps: readonly PlanStep[],
    readonly cost: number,
    readonly beatsPerChord: number,
  ) {
    this.sequence = new ProgressionSequence(steps, beatsPerChord);
    this.guideTones = steps.map((_, index) => ProgressionPlan.guideTone(steps, index));
  }

  /**
   * How far the hand moves to chord `index`'s box from the previous chord's, in frets (positive is
   * up the neck). At the start of the loop the previous chord is the last one.
   */
  handMove(index: number): { from: number; frets: number } {
    const from = (index - 1 + this.steps.length) % this.steps.length;
    return {
      from,
      frets: this.steps[index].shape.window.start - this.steps[from].shape.window.start,
    };
  }

  /** The guide tone that lands on chord `index`'s 3rd, from the previous chord's 7th. */
  incomingGuide(index: number): GuideTone | undefined {
    return this.guideTones[(index - 1 + this.steps.length) % this.steps.length];
  }

  /** The guide tone that leaves chord `index`'s 7th for the next chord's 3rd. */
  outgoingGuide(index: number): GuideTone | undefined {
    return this.guideTones[index];
  }

  /**
   * The price of going from one chord's line to the next: how far the hand moves along the neck,
   * plus half the pitch leap from the last note played to the first note of the next chord. A
   * tiny pull toward the low end of the neck settles ties the same way every time.
   */
  static transitionCost(from: ArpeggioSequence, to: ArpeggioSequence): number {
    const last = from.events[from.events.length - 1].note.midi;
    const first = to.events[0].note.midi;
    const shift = Math.abs(from.shape.window.start - to.shape.window.start);
    return shift + 0.5 * Math.abs(last - first) + 0.01 * to.shape.window.start;
  }

  static build(
    progression: Progression,
    pattern: ArpeggioPattern = arpeggioPatterns[0],
    subdivision: Subdivision = 'eighth',
    beatsPerChord = 4,
    fretboard = new Fretboard(),
    span = defaultSpan,
    starts?: StartRange,
  ): ProgressionPlan {
    const chords = progression.chords;
    if (chords.length === 0) throw new Error('A progression needs at least one chord');
    const lastStart = Math.min(fretboard.fretCount - span + 1, starts?.max ?? Infinity);
    const firstStart = Math.max(1, starts?.min ?? 1);
    // Only boxes where the pattern can be played at all are candidates, and with `starts` only
    // those inside that range, so the whole loop stays in one area of the neck.
    const candidates = chords.map((chord) => {
      const found: ArpeggioSequence[] = [];
      for (let start = firstStart; start <= lastStart; start++) {
        const shape = ArpeggioShape.forChord(chord, start, fretboard, span);
        const sequence = ArpeggioSequence.build(shape, pattern, subdivision, beatsPerChord);
        if (sequence.events.length > 0) found.push(sequence);
      }
      if (found.length === 0)
        throw new Error(
          `The pattern does not fit any box of ${chord.name}${starts ? ' in that area' : ''}`,
        );
      return found;
    });
    const cost = ProgressionPlan.transitionCost;

    let bestCost = Infinity;
    let bestPicks: number[] = [];
    // Try every box for the first chord, find the cheapest way through the rest, and close the loop.
    for (let first = 0; first < candidates[0].length; first++) {
      let costs = candidates[0].map((_, index) => (index === first ? 0 : Infinity));
      const backs: number[][] = [];
      for (let i = 1; i < chords.length; i++) {
        const back: number[] = [];
        const next = candidates[i].map((option, j) => {
          let bestPrevious = 0;
          let best = Infinity;
          candidates[i - 1].forEach((previous, k) => {
            const total = costs[k] + cost(previous, option);
            if (total < best) {
              best = total;
              bestPrevious = k;
            }
          });
          back[j] = bestPrevious;
          return best;
        });
        costs = next;
        backs.push(back);
      }
      const lastIndex = chords.length - 1;
      candidates[lastIndex].forEach((option, j) => {
        const total = costs[j] + cost(option, candidates[0][first]);
        if (total >= bestCost) return;
        bestCost = total;
        const picks = [j];
        for (let i = lastIndex; i >= 1; i--) picks.unshift(backs[i - 1][picks[0]]);
        bestPicks = picks;
      });
    }

    const steps = chords.map((chord, i): PlanStep => {
      const sequence = candidates[i][bestPicks[i]];
      return { chord, shape: sequence.shape, sequence };
    });
    return new ProgressionPlan(progression, steps, bestCost, beatsPerChord);
  }

  /** Frets the hand travels in one trip round the loop, including from the last chord to the first. */
  get movement(): number {
    return this.steps.reduce((total, step, i) => {
      const next = this.steps[(i + 1) % this.steps.length];
      return total + Math.abs(step.shape.window.start - next.shape.window.start);
    }, 0);
  }

  /** The 7th-to-3rd resolution out of chord `index` into the next, if there is one. */
  private static guideTone(steps: readonly PlanStep[], index: number): GuideTone | undefined {
    if (steps.length < 2) return undefined;
    const to = (index + 1) % steps.length;
    const sevenths = steps[index].shape.notes.filter((note) => note.tone.role === '7');
    const thirds = steps[to].shape.notes.filter((note) => note.tone.role === '3');
    if (sevenths.length === 0 || thirds.length === 0) return undefined;
    // Signed distance by the shortest way round, from -6 to 5 semitones.
    const distance =
      ((thirds[0].tone.note.pitchClass - sevenths[0].tone.note.pitchClass + 18) % 12) - 6;
    if (Math.abs(distance) > 2) return undefined;
    // Of the places each tone can be played in these boxes, use the closest pair.
    let best: { seventh: FretNote; third: FretNote } | undefined;
    let bestGap = Infinity;
    for (const seventh of sevenths) {
      for (const third of thirds) {
        const gap = Math.abs(seventh.midi - third.midi) * 100 + Math.abs(seventh.fret - third.fret);
        if (gap < bestGap) {
          bestGap = gap;
          best = { seventh, third };
        }
      }
    }
    return best && { from: index, to, ...best, semitones: distance };
  }
}
