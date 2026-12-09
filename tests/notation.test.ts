import { describe, expect, it } from 'vitest';
import {
  ArpeggioSequence,
  ArpeggioShape,
  Fretboard,
  accidentalsToShow,
  arpeggioPatterns,
  barOf,
  beamCount,
  beamGroups,
  isTriplet,
  keySignature,
  signatureAlters,
  signatureMarks,
  staffPitch,
  subdivisions,
} from '../src/domain';
import { Chord, MusicalKey, Note, type Mode } from '../src/theory';

const modes: Mode[] = ['major', 'minor'];
const allKeys = () =>
  modes.flatMap((mode) =>
    Array.from({ length: MusicalKey.count }, (_, index) => new MusicalKey(index, mode)),
  );

describe('staffPitch', () => {
  it('writes guitar notes an octave above where they sound', () => {
    // Low E (E2) is written E3: seven steps below the bottom line, which is E4.
    expect(staffPitch('E', 40)).toMatchObject({ letter: 2, octave: 3, alter: 0, step: -7 });
    // Open high E (E4) is written E5, the top space... seven steps above the bottom line.
    expect(staffPitch('E', 64).step).toBe(7);
    // B3 sounds, B4 is written: the middle line.
    expect(staffPitch('B', 59).step).toBe(4);
    // Middle C is written for the C below it.
    expect(staffPitch('C', 48).step).toBe(-2);
  });

  it('keeps the spelling: enharmonic notes sit on different lines', () => {
    expect(staffPitch('C♯', 61)).toMatchObject({ octave: 5, alter: 1, step: 5 });
    expect(staffPitch('D♭', 61)).toMatchObject({ octave: 5, alter: -1, step: 6 });
    // B♯ and C♭ belong to the octave of their letter, not of their sound.
    expect(staffPitch('B♯', 60)).toMatchObject({ letter: 6, octave: 4, alter: 1 });
    expect(staffPitch('C♭', 59)).toMatchObject({ letter: 0, octave: 5, alter: -1 });
    expect(staffPitch('F𝄪', 55)).toMatchObject({ letter: 3, alter: 2 });
    expect(staffPitch('B𝄫', 57)).toMatchObject({ letter: 6, alter: -2 });
  });

  it('refuses a name that cannot be that pitch', () => {
    expect(() => staffPitch('H', 60)).toThrow();
    expect(() => staffPitch('C', 61)).toThrow();
  });

  it('places every note of every arpeggio box on a pitch that sounds right', () => {
    const board = new Fretboard();
    for (const key of allKeys())
      for (const chord of [...key.chords, ...key.seventhChords])
        for (const note of board.chordNotes(chord)) {
          const label = `${chord.name} ${note.string}:${note.fret}`;
          const pitch = staffPitch(note.tone.note.name, note.midi);
          expect(pitch.letter < 0 || pitch.letter > 6, label).toBe(false);
          // Written pitch is the sounding pitch plus an octave.
          const natural = [0, 2, 4, 5, 7, 9, 11][pitch.letter];
          expect(natural + pitch.alter + 12 * (pitch.octave + 1), label).toBe(note.midi + 12);
        }
  });
});

describe('key signatures', () => {
  it('counts sharps and flats for all 12 keys, and natural minor shares its relative major', () => {
    const expected = [0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1];
    expected.forEach((fifths, index) => {
      expect(keySignature(new MusicalKey(index, 'major')), `major ${index}`).toBe(fifths);
      expect(keySignature(new MusicalKey(index, 'minor')), `minor ${index}`).toBe(fifths);
    });
  });

  it('matches the spelling of every scale tone in all 12 keys, both modes', () => {
    for (const key of allKeys()) {
      const alters = signatureAlters(keySignature(key));
      for (const chord of [...key.chords, ...key.seventhChords])
        for (const note of chord.notes) {
          const { letter, alter } = staffPitch(note.name, 48 + note.pitchClass);
          // Diatonic notes are the signature's, except the raised sevenths of harmonic minor
          // progressions, which are not in these chord lists.
          expect(alter, `${key.name} ${chord.name} ${note.name}`).toBe(alters[letter]);
        }
    }
  });

  it('lists the accidentals left to right, F C G D A E B for sharps and B E A D G C F for flats', () => {
    expect(signatureMarks(0)).toEqual([]);
    expect(signatureMarks(3)).toEqual([
      { step: 8, alter: 1 },
      { step: 5, alter: 1 },
      { step: 9, alter: 1 },
    ]);
    expect(signatureMarks(-2)).toEqual([
      { step: 4, alter: -1 },
      { step: 7, alter: -1 },
    ]);
    expect(signatureMarks(7)).toHaveLength(7);
    expect(signatureMarks(-7)).toHaveLength(7);
    expect(signatureAlters(2)).toEqual([1, 0, 0, 1, 0, 0, 0]); // C and F sharp
    expect(signatureAlters(-3)).toEqual([0, 0, -1, 0, 0, -1, -1]); // E, A, B flat
  });
});

describe('accidentalsToShow', () => {
  const pitches = (names: [string, number][]) =>
    names.map(([name, midi]) => staffPitch(name, midi));

  it('shows nothing for notes in the key, in all 12 keys, both modes', () => {
    for (const key of allKeys()) {
      const notes = key.chords.flatMap((chord) => chord.notes);
      const list = notes.map((note) => staffPitch(note.name, 48 + note.pitchClass));
      expect(
        accidentalsToShow(
          list,
          list.map(() => 0),
          keySignature(key),
        ),
        key.name,
      ).toEqual(list.map(() => undefined));
    }
  });

  it('shows a sharp on a note outside the key, once, until the bar ends', () => {
    // E major's G♯ in A minor, played three times in one bar and then once in the next.
    const list = pitches([
      ['G♯', 56],
      ['G♯', 56],
      ['G♯', 56],
      ['G♯', 56],
    ]);
    expect(accidentalsToShow(list, [0, 0, 0, 1], 0)).toEqual([1, undefined, undefined, 1]);
  });

  it('shows a natural to cancel an earlier accidental or the signature', () => {
    expect(
      accidentalsToShow(
        pitches([
          ['G♯', 56],
          ['G', 55],
        ]),
        [0, 0],
        0,
      ),
    ).toEqual([1, 0]);
    // F is sharp in G major; a plain F in the bar needs a natural.
    expect(accidentalsToShow(pitches([['F', 53]]), [0], 1)).toEqual([0]);
    expect(accidentalsToShow(pitches([['F♯', 54]]), [0], 1)).toEqual([undefined]);
  });

  it('does not carry an accidental to the same letter in another octave', () => {
    const list = pitches([
      ['G♯', 56],
      ['G♯', 68],
    ]);
    expect(accidentalsToShow(list, [0, 0], 0)).toEqual([1, 1]);
    const octaveApart = pitches([
      ['G♯', 56],
      ['G', 67],
    ]);
    expect(accidentalsToShow(octaveApart, [0, 0], 0)).toEqual([1, undefined]);
  });

  it('shows double sharps and flats', () => {
    const list = pitches([
      ['F𝄪', 55],
      ['B𝄫', 57],
    ]);
    expect(accidentalsToShow(list, [0, 0], 0)).toEqual([2, -2]);
  });
});

describe('beaming', () => {
  const shape = ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 1);
  const bar = (subdivision: (typeof subdivisions)[number]['value'], beats = 4) =>
    ArpeggioSequence.build(shape, arpeggioPatterns[0], subdivision, beats).events;

  it('measures bars in four beats', () => {
    expect([0, 3.99, 4, 7.5, 8].map(barOf)).toEqual([0, 0, 1, 1, 2]);
  });

  it('knows how many beams or flags a note carries', () => {
    expect(subdivisions.map((s) => beamCount(1 / s.perBeat))).toEqual([0, 1, 1, 2]);
    expect(beamCount(2)).toBe(0);
    expect(isTriplet(1 / 3)).toBe(true);
    expect(isTriplet(0.5)).toBe(false);
  });

  it('joins a beat of eighths, triplets, or sixteenths, and leaves quarters alone', () => {
    expect(beamGroups(bar('quarter'))).toEqual([]);
    expect(beamGroups(bar('eighth'))).toEqual(
      [0, 1, 2, 3].map((i) => ({ first: i * 2, last: i * 2 + 1 })),
    );
    expect(beamGroups(bar('triplet'))).toEqual(
      [0, 1, 2, 3].map((i) => ({ first: i * 3, last: i * 3 + 2 })),
    );
    expect(beamGroups(bar('sixteenth'))).toEqual(
      [0, 1, 2, 3].map((i) => ({ first: i * 4, last: i * 4 + 3 })),
    );
  });

  it('beams across more than one bar, still a beat at a time', () => {
    const groups = beamGroups(bar('eighth', 8));
    expect(groups).toHaveLength(8);
    expect(groups[7]).toEqual({ first: 14, last: 15 });
  });

  it('leaves a lone note at the end of an odd length unbeamed', () => {
    const events = bar('eighth', 4).slice(0, 5);
    expect(beamGroups(events)).toEqual([
      { first: 0, last: 1 },
      { first: 2, last: 3 },
    ]);
  });
});
