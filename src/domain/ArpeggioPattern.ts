import type { ChordRole } from './Fretboard';

/**
 * Patterns are data. There are two families.
 *
 * A **ladder** pattern is a short "cell" of chord-tone steps repeated up the arpeggio box, plus a
 * direction. Offsets count chord tones, not frets or semitones, so the same pattern fits triads
 * and sevenths: in a triad 0 = root, 1 = third, 2 = fifth, 3 = the root an octave up; in a
 * seventh chord 3 = the seventh. Tones are counted in pitch order within an octave, so in a ninth
 * chord, whose ninth sits just above the root, 1 = the ninth, 2 = the third, and so on. A cell
 * that means particular tones says so with `cellRoles`. Which string a note lands on does not
 * matter to it.
 *
 * A **string** pattern cares which string each note is on, the way a right hand does: a thumb on
 * the bass strings and fingers on the top ones, or a pick sweeping across neighbouring strings.
 * It needs the box to have the right strings, and plays nothing when it does not.
 */
interface PatternBase {
  readonly id: string;
  readonly label: string;
}

export interface LadderPattern extends PatternBase {
  readonly kind: 'ladder';
  /** Chord-tone offsets from the cell's first note. */
  readonly cell: readonly number[];
  /**
   * The same cell as chord roles, for a pattern that means those tones whatever the chord (1-5-3-5
   * is the root, fifth, third and fifth even when a ninth sits between the root and the third).
   * It wins over `cell`; every role in it must be in the chord.
   */
  readonly cellRoles?: readonly ChordRole[];
  /**
   * Where the next repeat of the cell starts. `tone` moves up one chord tone, so the cell
   * climbs the whole box. `octave` moves up one full chord (an octave) and starts on a root,
   * so every repeat has the same shape against the chord.
   */
  readonly step: 'tone' | 'octave';
  /** `down` plays the whole run backwards; `updown` plays it up, then back down without repeating the ends. */
  readonly direction: 'up' | 'down' | 'updown';
}

/** One note of a picking cycle: a bass note of the thumb or one of the finger strings. */
export type Pick = 'b0' | 'b1' | 'f0' | 'f1' | 'f2';

/**
 * A thumb-and-fingers pattern. The thumb plays the lowest note of each role in `bass` ('b0' is
 * the first, 'b1' the second); the fingers play the `fingers` highest strings of the box, all of
 * them above the bass strings ('f0' is the lowest of those, the last the top string). `cycle` is
 * the order they are picked in, and repeats.
 */
export interface PickingPlan {
  readonly type: 'picking';
  readonly bass: readonly ChordRole[];
  readonly fingers: number;
  readonly cycle: readonly Pick[];
}

/** One note on each of several neighbouring strings, climbing, then back down. */
export interface SweepPlan {
  readonly type: 'sweep';
  readonly minStrings: number;
  readonly maxStrings: number;
}

export interface StringPattern extends PatternBase {
  readonly kind: 'strings';
  readonly plan: PickingPlan | SweepPlan;
}

export type ArpeggioPattern = LadderPattern | StringPattern;

export const arpeggioPatterns: readonly ArpeggioPattern[] = [
  { kind: 'ladder', id: 'ascending', label: 'Ascending', cell: [0], step: 'tone', direction: 'up' },
  {
    kind: 'ladder',
    id: 'descending',
    label: 'Descending',
    cell: [0],
    step: 'tone',
    direction: 'down',
  },
  {
    kind: 'ladder',
    id: 'up-down',
    label: 'Up and down',
    cell: [0],
    step: 'tone',
    direction: 'updown',
  },
  {
    kind: 'ladder',
    id: 'broken-1-5-3-5',
    label: 'Broken 1-5-3-5',
    cell: [0, 2, 1, 2],
    cellRoles: ['R', '5', '3', '5'],
    step: 'octave',
    direction: 'up',
  },
  {
    kind: 'ladder',
    id: 'threes',
    label: 'Groups of three',
    cell: [0, 1, 2],
    step: 'tone',
    direction: 'up',
  },
  {
    // Thumb alternates root and fifth on the bass strings while two fingers answer on the top two.
    kind: 'strings',
    id: 'travis',
    label: 'Travis picking',
    plan: {
      type: 'picking',
      bass: ['R', '5'],
      fingers: 2,
      cycle: ['b0', 'f0', 'b1', 'f1', 'b0', 'f0', 'b1', 'f1'],
    },
  },
  {
    // p-i-m-a-m-i: thumb on the root, then index, middle, ring up the top three strings and back.
    kind: 'strings',
    id: 'p-i-m-a',
    label: 'Fingerpicking p-i-m-a',
    plan: { type: 'picking', bass: ['R'], fingers: 3, cycle: ['b0', 'f0', 'f1', 'f2', 'f1', 'f0'] },
  },
  {
    kind: 'strings',
    id: 'sweep',
    label: 'Sweep',
    plan: { type: 'sweep', minStrings: 3, maxStrings: 6 },
  },
];

/** How many notes fit in one beat. */
export const subdivisions = [
  { value: 'quarter', label: 'Quarter notes', perBeat: 1 },
  { value: 'eighth', label: '8th notes', perBeat: 2 },
  { value: 'triplet', label: 'Triplets', perBeat: 3 },
  { value: 'sixteenth', label: '16th notes', perBeat: 4 },
] as const;
export type Subdivision = (typeof subdivisions)[number]['value'];
