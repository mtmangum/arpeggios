import { MusicalKey } from '../theory';
import type { SequenceEvent } from './ArpeggioSequence';
import type { SoundingNote } from './Fretboard';

/**
 * The musical side of standard notation for the guitar: where a spelled note sits on a treble
 * staff, which key signature to draw, which accidentals are needed, and how notes beam. Pure,
 * with no sizes or pixels; `components/notation` turns it into a drawing.
 */

/** Guitar music is written an octave above where it sounds. */
export const writtenOctaveShift = 12;
/** Notation is engraved in bars of this many beats. */
export const beatsPerBar = 4;

const letters = 'CDEFGAB';
const naturals = [0, 2, 4, 5, 7, 9, 11];
const alters: Record<string, number> = { '♯': 1, '♭': -1, '𝄪': 2, '𝄫': -2 };
/** Letter steps from C0 to E4, the bottom line of the treble staff. */
const bottomLine = 4 * 7 + 2;
const eps = 1e-6;

/** A note as written on the staff. */
export interface StaffPitch {
  /** 0 to 6 for C to B. */
  readonly letter: number;
  /** Written octave, with middle C starting octave 4. */
  readonly octave: number;
  /** Semitones the spelling moves the letter: -2 𝄫, -1 ♭, 0, 1 ♯, 2 𝄪. */
  readonly alter: number;
  /** Half-spaces above the bottom line: 0 is the bottom line, 1 the space above it, and so on. */
  readonly step: number;
}

/**
 * Where a spelled note of a given sounding pitch is written. Enharmonic spelling is kept. `shift`
 * is how far above the sound it is written: an octave for guitar, nothing for piano.
 */
export function staffPitch(
  noteName: string,
  soundingMidi: number,
  shift = writtenOctaveShift,
): StaffPitch {
  const letter = letters.indexOf(noteName[0]);
  if (letter < 0) throw new Error(`Invalid note: ${noteName}`);
  const alter = alters[noteName.slice(1)] ?? 0;
  const octaves = (soundingMidi + shift - alter - naturals[letter]) / 12 - 1;
  if (!Number.isInteger(octaves)) throw new Error(`${noteName} cannot be MIDI ${soundingMidi}`);
  return { letter, octave: octaves, alter, step: octaves * 7 + letter - bottomLine };
}

/** Sharps (positive) or flats (negative) in a key's signature, from -7 to 7. */
const fifthsByMajorRoot: Record<string, number> = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F♯': 6,
  'C♯': 7,
  F: -1,
  'B♭': -2,
  'E♭': -3,
  'A♭': -4,
  'D♭': -5,
  'G♭': -6,
  'C♭': -7,
};

/**
 * The key signature of a key, as a count of sharps (positive) or flats (negative). Natural minor
 * shares the signature of its relative major, which has the same index.
 */
export function keySignature(key: MusicalKey): number {
  const major = new MusicalKey(key.index, 'major').root.name;
  const fifths = fifthsByMajorRoot[major];
  if (fifths === undefined) throw new Error(`No key signature for ${major}`);
  return fifths;
}

/** Letters in the order sharps (and, reversed, flats) join a key signature: F C G D A E B. */
const sharpOrder = [3, 0, 4, 1, 5, 2, 6];
/** Where each signature accidental is drawn on a treble staff, as steps above the bottom line. */
const sharpSteps = [8, 5, 9, 6, 3, 7, 4];
const flatSteps = [4, 7, 3, 6, 2, 5, 1];

/** The accidentals to draw after the clef, left to right. */
export function signatureMarks(fifths: number): { step: number; alter: 1 | -1 }[] {
  const count = Math.abs(fifths);
  return Array.from({ length: count }, (_, i) =>
    fifths > 0
      ? { step: sharpSteps[i], alter: 1 as const }
      : { step: flatSteps[i], alter: -1 as const },
  );
}

/** How much each letter (C to B) is altered by the key signature. */
export function signatureAlters(fifths: number): number[] {
  const result = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < Math.abs(fifths); i++)
    if (fifths > 0) result[sharpOrder[i]] = 1;
    else result[sharpOrder[6 - i]] = -1;
  return result;
}

export const barOf = (startBeat: number): number => Math.floor(startBeat / beatsPerBar + eps);

/**
 * The accidental to print before each note, or `undefined` for none. A note needs one when its
 * spelling differs from what is in force: the key signature, or an earlier accidental on the
 * same line or space earlier in the same bar. A natural sign (0) cancels either.
 */
export function accidentalsToShow(
  pitches: readonly StaffPitch[],
  bars: readonly number[],
  fifths: number,
): (number | undefined)[] {
  const signature = signatureAlters(fifths);
  let bar = Number.NaN;
  let inForce = new Map<string, number>();
  return pitches.map((pitch, i) => {
    if (bars[i] !== bar) {
      bar = bars[i];
      inForce = new Map();
    }
    const place = `${pitch.letter}:${pitch.octave}`;
    const current = inForce.get(place) ?? signature[pitch.letter];
    if (current === pitch.alter) return undefined;
    inForce.set(place, pitch.alter);
    return pitch.alter;
  });
}

/** A run of notes joined by one beam: indexes into the events, both ends included. */
export interface BeamGroup {
  readonly first: number;
  readonly last: number;
}

/** Beams (or flags) a note of this length carries: none for a quarter or longer. */
export function beamCount(durationBeats: number): 0 | 1 | 2 {
  if (durationBeats >= 1 - eps) return 0;
  return durationBeats >= 0.3 ? 1 : 2;
}

export const isTriplet = (durationBeats: number): boolean => Math.abs(durationBeats - 1 / 3) < eps;

/** Notes shorter than a beat are beamed together a beat at a time. Single notes are left out. */
export function beamGroups(events: readonly SequenceEvent<SoundingNote>[]): BeamGroup[] {
  const groups: BeamGroup[] = [];
  let start = 0;
  const beatOf = (event: SequenceEvent<SoundingNote>) => Math.floor(event.startBeat + eps);
  for (let i = 1; i <= events.length; i++) {
    const continues =
      i < events.length &&
      beamCount(events[i].durationBeats) > 0 &&
      beamCount(events[start].durationBeats) > 0 &&
      beatOf(events[i]) === beatOf(events[start]);
    if (continues) continue;
    if (i - start >= 2 && beamCount(events[start].durationBeats) > 0)
      groups.push({ first: start, last: i - 1 });
    start = i;
  }
  return groups;
}
