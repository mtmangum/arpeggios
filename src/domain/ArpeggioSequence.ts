import {
  arpeggioPatterns,
  subdivisions,
  type ArpeggioPattern,
  type Subdivision,
} from './ArpeggioPattern';
import type { ArpeggioShape } from './ArpeggioShape';
import type { FretNote, SoundingNote } from './Fretboard';
import { ladderRun } from './LadderRun';
import { pickingRun, sweepRun } from './StringPatterns';

/**
 * One note of the sequence, placed in time. Beats count from the start of the loop. `part` says
 * which chord of a progression the note belongs to (always 0 for a single chord).
 */
export class SequenceEvent<N extends SoundingNote = FretNote> {
  constructor(
    readonly index: number,
    readonly note: N,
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
  readonly events: readonly SequenceEvent<SoundingNote>[];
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

/**
 * Puts a run of notes in time, one per subdivision step. With `beats` (a bar), the run is never
 * cut short: it takes as many whole bars as it needs, and repeats from its start to fill the last
 * one, so a short run still fills its bar and a long one (up and down, or a ninth chord over two
 * octaves) plays to the end.
 */
export function timedEvents<N extends SoundingNote>(
  run: readonly N[],
  subdivision: Subdivision,
  beats?: number,
): SequenceEvent<N>[] {
  const option = subdivisions.find((candidate) => candidate.value === subdivision);
  if (!option) throw new Error(`Invalid subdivision: ${subdivision}`);
  const perBar = beats === undefined ? 0 : beats * option.perBeat;
  const count =
    perBar === 0 || run.length === 0 ? run.length : Math.ceil(run.length / perBar) * perBar;
  return Array.from(
    { length: count },
    (_, index) =>
      new SequenceEvent(index, run[index % run.length], index / option.perBeat, 1 / option.perBeat),
  );
}

/**
 * Several sequences one after another, each taking the whole bars of `beatsPerChord` beats it
 * needs: their events renumbered and moved to their place, and the index each bar starts at.
 */
export function joinParts<N extends SoundingNote>(
  parts: readonly { readonly events: readonly SequenceEvent<N>[] }[],
  beatsPerChord: number,
): { events: SequenceEvent<N>[]; barStarts: Set<number> } {
  const events: SequenceEvent<N>[] = [];
  const barStarts = new Set<number>();
  let offset = 0;
  parts.forEach((sequence, part) => {
    let end = 0;
    for (const event of sequence.events) {
      const startBeat = offset + event.startBeat;
      if (event.startBeat % beatsPerChord === 0) barStarts.add(events.length);
      events.push(
        new SequenceEvent(events.length, event.note, startBeat, event.durationBeats, part),
      );
      end = Math.max(end, event.startBeat + event.durationBeats);
    }
    offset += Math.max(1, Math.ceil(end / beatsPerChord - 1e-9)) * beatsPerChord;
  });
  return { events, barStarts };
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
    const events = timedEvents(ArpeggioSequence.run(shape, pattern), subdivision, beats);
    return new ArpeggioSequence(shape, pattern, subdivision, events);
  }

  /** The notes in play order, before any timing. Empty when the pattern does not fit the box. */
  private static run(shape: ArpeggioShape, pattern: ArpeggioPattern): FretNote[] {
    if (pattern.kind === 'ladder') return ladderRun(shape.chord, shape.notes, pattern);
    return pattern.plan.type === 'picking'
      ? pickingRun(shape, pattern.plan)
      : sweepRun(shape, pattern.plan);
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
