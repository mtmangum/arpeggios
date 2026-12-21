import type { Chord, Note } from '../theory';

/** Open-string MIDI numbers, low E to high E (as in Chord Atlas's `GuitarVoicing.tuning`). */
export const standardTuning = [40, 45, 50, 55, 59, 64] as const;

/**
 * A tone's part in its chord. A sus chord's 2nd or 4th stands where the third would be; the 9th
 * of a ninth chord is the same pitch class as a 2nd but sits over the 7th.
 */
export type ChordRole = 'R' | '2' | '3' | '4' | '5' | '7' | '9';
const roleOf: Record<number, ChordRole> = {
  1: 'R',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  7: '7',
  9: '9',
};

/** One tone of a chord: its spelled note and its role in the chord. */
export class ChordTone {
  constructor(
    readonly note: Note,
    readonly role: ChordRole,
  ) {}
}

/** What every instrument's note has in common: a pitch and the chord tone it is. */
export interface SoundingNote {
  readonly midi: number;
  readonly tone: ChordTone;
}

/** A chord tone sounding at one place on the neck. String 0 is the lowest-pitched string. */
export class FretNote implements SoundingNote {
  constructor(
    readonly string: number,
    readonly fret: number,
    readonly midi: number,
    readonly tone: ChordTone,
  ) {}
  get isOpen(): boolean {
    return this.fret === 0;
  }
}

export class Fretboard {
  constructor(
    readonly tuning: readonly number[] = standardTuning,
    readonly fretCount = 22,
  ) {
    if (tuning.length === 0 || !tuning.every(Number.isInteger)) throw new Error('Invalid tuning');
    if (!Number.isInteger(fretCount) || fretCount < 1) throw new Error('Invalid fret count');
  }

  get stringCount(): number {
    return this.tuning.length;
  }

  /** MIDI number sounding at a string and fret. Fret 0 is the open string. */
  midi(string: number, fret: number): number {
    if (!Number.isInteger(string) || string < 0 || string >= this.stringCount)
      throw new Error(`Invalid string: ${string}`);
    if (!Number.isInteger(fret) || fret < 0 || fret > this.fretCount)
      throw new Error(`Invalid fret: ${fret}`);
    return this.tuning[string] + fret;
  }

  /**
   * The chord's tones in order (root, then the 3rd, or a sus chord's 2nd or 4th, the 5th, and the
   * 7th and 9th if present), with their roles.
   */
  static tones(chord: Chord): readonly ChordTone[] {
    const { intervals } = chord;
    return chord.notes.map((note, index) => new ChordTone(note, roleOf[intervals[index]]));
  }

  /**
   * Every place a chord tone can be played across the whole neck, open strings included,
   * ordered from lowest to highest pitch (ties go to the lower string).
   */
  chordNotes(chord: Chord): readonly FretNote[] {
    const tones = Fretboard.tones(chord);
    const found: FretNote[] = [];
    this.tuning.forEach((open, string) => {
      for (let fret = 0; fret <= this.fretCount; fret++) {
        const midi = open + fret;
        const tone = tones.find((candidate) => candidate.note.pitchClass === midi % 12);
        if (tone) found.push(new FretNote(string, fret, midi, tone));
      }
    });
    return found.sort((a, b) => a.midi - b.midi || a.string - b.string);
  }
}
