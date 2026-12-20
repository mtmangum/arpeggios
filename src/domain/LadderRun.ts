import type { Chord } from '../theory';
import type { LadderPattern } from './ArpeggioPattern';
import type { ChordRole, SoundingNote } from './Fretboard';

const roleOrder: readonly ChordRole[] = ['R', '3', '5', '7', '9'];

/**
 * The notes of a ladder pattern, in play order, from the notes of a box (or any run of keys): one
 * per pitch, ordered low to high. Works for any instrument, since it only reads pitches and chord
 * tones. Empty when the pattern does not fit.
 */
export function ladderRun<N extends SoundingNote>(
  chord: Chord,
  notes: readonly N[],
  pattern: LadderPattern,
): N[] {
  const size = chord.notes.length;
  const rootPitchClass = chord.root.pitchClass;
  // Where each role falls among the chord's tones in pitch order within an octave above the
  // root. For triads and sevenths that is the order of the roles; the ninth is a step or two
  // over the root, so it comes before the third.
  const slot = new Map(
    chord.notes
      .map((note, index) => ({
        role: roleOrder[index],
        above: (note.pitchClass - rootPitchClass + 12) % 12,
      }))
      .sort((a, b) => a.above - b.above)
      .map(({ role }, index) => [role, index] as const),
  );
  // Number each note by chord tone, counting up through the octaves, so a missing tone
  // leaves a gap instead of shifting every later note.
  const byDegree = new Map<number, N>();
  for (const note of notes) {
    const octave = Math.floor((note.midi - rootPitchClass) / 12);
    byDegree.set(octave * size + slot.get(note.tone.role)!, note);
  }
  const cellOffsets = pattern.cellRoles?.map((role) => slot.get(role) ?? Infinity) ?? pattern.cell;
  const degrees = [...byDegree.keys()].sort((a, b) => a - b);
  if (degrees.length === 0) return [];

  let first = degrees[0];
  if (pattern.step === 'octave') {
    const root = degrees.find((degree) => degree % size === 0);
    if (root === undefined) return [];
    first = root;
  }
  const stride = pattern.step === 'octave' ? size : 1;
  const up: N[] = [];
  for (let base = first; base <= degrees[degrees.length - 1]; base += stride) {
    const cell = cellOffsets.map((offset) => byDegree.get(base + offset));
    if (cell.every((note): note is N => note !== undefined)) up.push(...cell);
  }
  if (pattern.direction === 'down') return up.reverse();
  if (pattern.direction === 'updown') return [...up, ...up.slice(1, -1).reverse()];
  return up;
}
