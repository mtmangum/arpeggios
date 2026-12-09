/**
 * Patterns are data. A pattern is a short "cell" of chord-tone steps that is repeated up the
 * arpeggio box, plus a direction. Offsets count chord tones, not frets or semitones, so the same
 * pattern fits triads and sevenths: in a triad 0 = root, 1 = third, 2 = fifth, 3 = the root an
 * octave up; in a seventh chord 3 = the seventh.
 */
export interface ArpeggioPattern {
  readonly id: string;
  readonly label: string;
  /** Chord-tone offsets from the cell's first note. */
  readonly cell: readonly number[];
  /**
   * Where the next repeat of the cell starts. `tone` moves up one chord tone, so the cell
   * climbs the whole box. `octave` moves up one full chord (an octave) and starts on a root,
   * so every repeat has the same shape against the chord.
   */
  readonly step: 'tone' | 'octave';
  /** `down` plays the whole run backwards; `updown` plays it up, then back down without repeating the ends. */
  readonly direction: 'up' | 'down' | 'updown';
}

export const arpeggioPatterns: readonly ArpeggioPattern[] = [
  { id: 'ascending', label: 'Ascending', cell: [0], step: 'tone', direction: 'up' },
  { id: 'descending', label: 'Descending', cell: [0], step: 'tone', direction: 'down' },
  { id: 'up-down', label: 'Up and down', cell: [0], step: 'tone', direction: 'updown' },
  {
    id: 'broken-1-5-3-5',
    label: 'Broken 1-5-3-5',
    cell: [0, 2, 1, 2],
    step: 'octave',
    direction: 'up',
  },
  { id: 'threes', label: 'Groups of three', cell: [0, 1, 2], step: 'tone', direction: 'up' },
];

/** How many notes fit in one beat. */
export const subdivisions = [
  { value: 'quarter', label: 'Quarter notes', perBeat: 1 },
  { value: 'eighth', label: '8th notes', perBeat: 2 },
  { value: 'triplet', label: 'Triplets', perBeat: 3 },
  { value: 'sixteenth', label: '16th notes', perBeat: 4 },
] as const;
export type Subdivision = (typeof subdivisions)[number]['value'];
