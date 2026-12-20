import {
  arpeggioPatterns,
  subdivisions,
  type ArpeggioPattern,
  type LadderPattern,
  type Subdivision,
} from './ArpeggioPattern';
import type { ArpeggioShape } from './ArpeggioShape';
import type { ChordRole, FretNote } from './Fretboard';
import { pickingRun, sweepRun } from './StringPatterns';

const roleOrder: readonly ChordRole[] = ['R', '3', '5', '7', '9'];

/**
 * One note of the sequence, placed in time. Beats count from the start of the loop. `part` says
 * which chord of a progression the note belongs to (always 0 for a single chord).
 */
export class SequenceEvent {
  constructor(
    readonly index: number,
    readonly note: FretNote,
    readonly startBeat: number,
    readonly durationBeats: number,
    readonly part = 0,
  ) {}
  startSeconds(bpm: number): number {
    return (this.startBeat * 60) / bpm;
  }
  durationSeconds(bpm: number): number {
    return (this.durationBeats * 60) / bpm;
  }
}

/** Anything the player can loop: timed notes, a length, and a tab to show. */
export interface TimedSequence {
  readonly events: readonly SequenceEvent[];
  readonly totalBeats: number;
  durationSeconds(bpm: number): number;
  toTab(labels?: readonly string[]): string;
  /** Event indexes a bar line is drawn before in the tab, if the sequence has bars. */
  readonly barStarts?: ReadonlySet<number>;
  /** What to call each part of the sequence (the chords of a progression), if it has parts. */
  readonly partLabels?: readonly string[];
}

/**
 * ASCII tab, one column per note, string 0 at the bottom. `labels` name the strings from lowest
 * to highest. A bar line is drawn before each event index in `barStarts`.
 */
export function renderTab(
  events: readonly SequenceEvent[],
  labels: readonly string[] = ['E', 'A', 'D', 'G', 'B', 'e'],
  barStarts: ReadonlySet<number> = new Set(),
): string {
  return labels
    .map((label, string) => {
      const cells = events.map(({ note }, index) => {
        const cell =
          note.string === string
            ? String(note.fret).padStart(tabCellWidth, '-')
            : '-'.repeat(tabCellWidth);
        return barStarts.has(index) && index > 0 ? `-|${cell}` : cell;
      });
      return `${label}|${cells.join('')}-|`;
    })
    .reverse()
    .join('\n');
}

/** Width of one event's cell in the tab, and of the string name and bar that start each line. */
export const tabCellWidth = 3;
export const tabLinePrefix = 2;

/**
 * Where an event's cell starts in a line of the tab, in characters, and how wide it is: three
 * characters, after two for the string name and its bar, and two more for each bar line before it.
 */
export function tabCell(
  index: number,
  barStarts: ReadonlySet<number> = new Set(),
): { column: number; width: number } {
  let bars = 0;
  for (const start of barStarts) if (start > 0 && start <= index) bars++;
  return { column: tabLinePrefix + tabCellWidth * index + 2 * bars, width: tabCellWidth };
}

/** A pattern played over one arpeggio box: a timed list of notes that loops. */
export class ArpeggioSequence implements TimedSequence {
  private constructor(
    readonly shape: ArpeggioShape,
    readonly pattern: ArpeggioPattern,
    readonly subdivision: Subdivision,
    readonly events: readonly SequenceEvent[],
  ) {}

  /**
   * With `beats`, the run repeats (or is cut short) to fill exactly that many beats, so a bar
   * of a progression is always the same length however many notes the box has.
   */
  static build(
    shape: ArpeggioShape,
    pattern: ArpeggioPattern = arpeggioPatterns[0],
    subdivision: Subdivision = 'eighth',
    beats?: number,
  ): ArpeggioSequence {
    const option = subdivisions.find((candidate) => candidate.value === subdivision);
    if (!option) throw new Error(`Invalid subdivision: ${subdivision}`);
    const run = ArpeggioSequence.run(shape, pattern);
    const count = beats === undefined || run.length === 0 ? run.length : beats * option.perBeat;
    const events = Array.from(
      { length: count },
      (_, index) =>
        new SequenceEvent(
          index,
          run[index % run.length],
          index / option.perBeat,
          1 / option.perBeat,
        ),
    );
    return new ArpeggioSequence(shape, pattern, subdivision, events);
  }

  /** The notes in play order, before any timing. Empty when the pattern does not fit the box. */
  private static run(shape: ArpeggioShape, pattern: ArpeggioPattern): FretNote[] {
    if (pattern.kind === 'ladder') return ArpeggioSequence.ladderRun(shape, pattern);
    return pattern.plan.type === 'picking'
      ? pickingRun(shape, pattern.plan)
      : sweepRun(shape, pattern.plan);
  }

  private static ladderRun(shape: ArpeggioShape, pattern: LadderPattern): FretNote[] {
    const size = shape.chord.notes.length;
    const rootPitchClass = shape.chord.root.pitchClass;
    // Where each role falls among the chord's tones in pitch order within an octave above the
    // root. For triads and sevenths that is the order of the roles; the ninth is a step or two
    // over the root, so it comes before the third.
    const slot = new Map(
      shape.chord.notes
        .map((note, index) => ({
          role: roleOrder[index],
          above: (note.pitchClass - rootPitchClass + 12) % 12,
        }))
        .sort((a, b) => a.above - b.above)
        .map(({ role }, index) => [role, index] as const),
    );
    // Number each box note by chord tone, counting up through the octaves, so a missing tone
    // leaves a gap instead of shifting every later note.
    const byDegree = new Map<number, FretNote>();
    for (const note of shape.notes) {
      const octave = Math.floor((note.midi - rootPitchClass) / 12);
      byDegree.set(octave * size + slot.get(note.tone.role)!, note);
    }
    const cellOffsets =
      pattern.cellRoles?.map((role) => slot.get(role) ?? Infinity) ?? pattern.cell;
    const degrees = [...byDegree.keys()].sort((a, b) => a - b);
    if (degrees.length === 0) return [];

    let first = degrees[0];
    if (pattern.step === 'octave') {
      const root = degrees.find((degree) => degree % size === 0);
      if (root === undefined) return [];
      first = root;
    }
    const stride = pattern.step === 'octave' ? size : 1;
    const up: FretNote[] = [];
    for (let base = first; base <= degrees[degrees.length - 1]; base += stride) {
      const cell = cellOffsets.map((offset) => byDegree.get(base + offset));
      if (cell.every((note): note is FretNote => note !== undefined)) up.push(...cell);
    }
    if (pattern.direction === 'down') return up.reverse();
    if (pattern.direction === 'updown') return [...up, ...up.slice(1, -1).reverse()];
    return up;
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

  toTab(labels?: readonly string[]): string {
    return renderTab(this.events, labels);
  }
}
