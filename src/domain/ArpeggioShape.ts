import type { Chord } from '../theory';
import { Fretboard, type ChordRole, type FretNote } from './Fretboard';

/** Frets in one position window: the reach of one hand position. */
export const defaultSpan = 4;

/**
 * The first frets of the positions that tile the neck: consecutive windows of `span` frets
 * (1–4, 5–8, and so on). If the last full window stops short of the top fret, one more window
 * ends on the top fret, overlapping its neighbour, so every fret is in some position.
 */
export function positionStarts(fretboard = new Fretboard(), span = defaultSpan): number[] {
  const starts: number[] = [];
  let start = 1;
  while (start + span - 1 <= fretboard.fretCount) {
    starts.push(start);
    start += span;
  }
  const last = fretboard.fretCount - span + 1;
  if (starts.length === 0 || starts[starts.length - 1] < last) starts.push(Math.max(1, last));
  return starts;
}

/**
 * Where a window starts when you click a fret: at that fret, so the box begins where you point.
 * The open strings count as fret 1 (the first position takes them in), and near the top of the
 * neck the window is pulled down so it still fits.
 */
export function windowStartAt(
  fret: number,
  fretboard = new Fretboard(),
  span = defaultSpan,
): number {
  const last = Math.max(1, fretboard.fretCount - span + 1);
  return Math.min(Math.max(fret, 1), last);
}

/** A run of consecutive frets one hand position covers, index finger on `start`. */
export class PositionWindow {
  constructor(
    readonly start: number,
    readonly span: number,
  ) {
    if (!Number.isInteger(start) || start < 1) throw new Error('Invalid window start');
    if (!Number.isInteger(span) || span < 1) throw new Error('Invalid window span');
  }
  get end(): number {
    return this.start + this.span - 1;
  }
  /** The first position also takes in the open strings. */
  get includesOpen(): boolean {
    return this.start === 1;
  }
  /** Fret range for display; the first position starts at the open strings, fret 0. */
  get label(): string {
    return `${this.includesOpen ? 0 : this.start}–${this.end}`;
  }
  contains(fret: number): boolean {
    return fret === 0 ? this.includesOpen : fret >= this.start && fret <= this.end;
  }
}

/**
 * One playable box of an arpeggio: the chord tones inside a position window, one note per
 * pitch, ordered from lowest to highest. Played in order it is the ascending arpeggio.
 */
export class ArpeggioShape {
  private constructor(
    readonly chord: Chord,
    readonly window: PositionWindow,
    readonly notes: readonly FretNote[],
  ) {}

  /**
   * Builds the box for a chord in the position whose window starts at fret `start` (see
   * `positionStarts`). Every such window holds every chord tone.
   */
  static forChord(
    chord: Chord,
    start: number,
    fretboard = new Fretboard(),
    span = defaultSpan,
  ): ArpeggioShape {
    if (!Number.isInteger(start) || start < 1 || start + span - 1 > fretboard.fretCount)
      throw new Error(`Invalid position: ${start}`);
    const window = new PositionWindow(start, span);
    return new ArpeggioShape(
      chord,
      window,
      ArpeggioShape.pick(fretboard.chordNotes(chord), window),
    );
  }

  /** Notes inside the window, one per pitch: where two strings give the same pitch, the lower fret wins. */
  private static pick(all: readonly FretNote[], window: PositionWindow): FretNote[] {
    const byPitch = new Map<number, FretNote>();
    for (const note of all) {
      if (!window.contains(note.fret)) continue;
      const kept = byPitch.get(note.midi);
      if (!kept || note.fret < kept.fret) byPitch.set(note.midi, note);
    }
    return [...byPitch.values()].sort((a, b) => a.midi - b.midi);
  }

  has(note: { string: number; fret: number }): boolean {
    return this.notes.some((own) => own.string === note.string && own.fret === note.fret);
  }

  get ascending(): readonly FretNote[] {
    return this.notes;
  }

  get descending(): readonly FretNote[] {
    return [...this.notes].reverse();
  }

  /**
   * The chord as a few notes to strum: the lowest note of each chord tone in the box, from low to
   * high. Every box holds every tone, so this is the whole chord, three or four notes.
   */
  get voicing(): readonly FretNote[] {
    const lowest = new Map<ChordRole, FretNote>();
    for (const note of this.notes) {
      const best = lowest.get(note.tone.role);
      if (!best || note.midi < best.midi) lowest.set(note.tone.role, note);
    }
    return [...lowest.values()].sort((a, b) => a.midi - b.midi);
  }
}
