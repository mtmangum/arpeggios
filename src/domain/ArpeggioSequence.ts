import {
  arpeggioPatterns,
  subdivisions,
  type ArpeggioPattern,
  type Subdivision,
} from './ArpeggioPattern';
import type { ArpeggioShape } from './ArpeggioShape';
import type { ChordRole, FretNote } from './Fretboard';

const roleOrder: readonly ChordRole[] = ['R', '3', '5', '7'];

/** One note of the sequence, placed in time. Beats count from the start of the loop. */
export class SequenceEvent {
  constructor(
    readonly index: number,
    readonly note: FretNote,
    readonly startBeat: number,
    readonly durationBeats: number,
  ) {}
  startSeconds(bpm: number): number {
    return (this.startBeat * 60) / bpm;
  }
  durationSeconds(bpm: number): number {
    return (this.durationBeats * 60) / bpm;
  }
}

/** A pattern played over one arpeggio box: a timed list of notes that loops. */
export class ArpeggioSequence {
  private constructor(
    readonly shape: ArpeggioShape,
    readonly pattern: ArpeggioPattern,
    readonly subdivision: Subdivision,
    readonly events: readonly SequenceEvent[],
  ) {}

  static build(
    shape: ArpeggioShape,
    pattern: ArpeggioPattern = arpeggioPatterns[0],
    subdivision: Subdivision = 'eighth',
  ): ArpeggioSequence {
    const option = subdivisions.find((candidate) => candidate.value === subdivision);
    if (!option) throw new Error(`Invalid subdivision: ${subdivision}`);
    const run = ArpeggioSequence.run(shape, pattern);
    const events = run.map(
      (note, index) => new SequenceEvent(index, note, index / option.perBeat, 1 / option.perBeat),
    );
    return new ArpeggioSequence(shape, pattern, subdivision, events);
  }

  /** The notes in play order, before any timing. */
  private static run(shape: ArpeggioShape, pattern: ArpeggioPattern): FretNote[] {
    const size = shape.chord.notes.length;
    const rootPitchClass = shape.chord.root.pitchClass;
    // Number each box note by chord tone, counting up through the octaves, so a missing tone
    // leaves a gap instead of shifting every later note.
    const byDegree = new Map<number, FretNote>();
    for (const note of shape.notes) {
      const octave = Math.floor((note.midi - rootPitchClass) / 12);
      byDegree.set(octave * size + roleOrder.indexOf(note.tone.role), note);
    }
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
      const cell = pattern.cell.map((offset) => byDegree.get(base + offset));
      if (cell.every((note): note is FretNote => note !== undefined)) up.push(...cell);
    }
    if (pattern.direction === 'down') return up.reverse();
    if (pattern.direction === 'updown') return [...up, ...up.slice(1, -1).reverse()];
    return up;
  }

  get totalBeats(): number {
    const last = this.events[this.events.length - 1];
    return last ? last.startBeat + last.durationBeats : 0;
  }

  durationSeconds(bpm: number): number {
    return (this.totalBeats * 60) / bpm;
  }

  /**
   * ASCII tab, one column per note. `labels` name the strings from lowest to highest; the
   * default suits standard tuning.
   */
  toTab(labels: readonly string[] = ['E', 'A', 'D', 'G', 'B', 'e']): string {
    return labels
      .map((label, string) => {
        const cells = this.events.map(({ note }) =>
          note.string === string ? String(note.fret).padStart(3, '-') : '---',
        );
        return `${label}|${cells.join('')}-|`;
      })
      .reverse()
      .join('\n');
  }
}
