import { describe, expect, it } from 'vitest';
import {
  ArpeggioSequence,
  ArpeggioShape,
  arpeggioPatterns,
  Fretboard,
  positionStarts,
} from '../src/domain';
import { Chord, MusicalKey, Note, Progression, type Ninth } from '../src/theory';

const semitones = (chord: Chord) =>
  chord.notes.map((note) => (note.pitchClass - chord.root.pitchClass + 12) % 12);
/** Above the root within an octave: the ninth is a step or two up, not 13 or 14. */
const expected: Record<Ninth, number[]> = {
  major9: [0, 4, 7, 11, 2],
  minor9: [0, 3, 7, 10, 2],
  dominant9: [0, 4, 7, 10, 2],
  minor7flat9: [0, 3, 7, 10, 1],
  halfDiminishedFlat9: [0, 3, 6, 10, 1],
  dominant7flat9: [0, 4, 7, 10, 1],
};
const scaleOf = (key: MusicalKey) =>
  new Set(
    (key.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]).map(
      (step) => (key.root.pitchClass + step) % 12,
    ),
  );
const everyKey = (visit: (key: MusicalKey) => void) => {
  for (let index = 0; index < MusicalKey.count; index++)
    for (const mode of ['major', 'minor'] as const) visit(new MusicalKey(index, mode));
};

describe('ninth chords', () => {
  it('spells each quality with the correct intervals on every root, on five letters', () => {
    everyKey((key) => {
      for (const root of key.chords.map((chord) => chord.root)) {
        for (const [quality, intervals] of Object.entries(expected)) {
          const chord = new Chord(root, quality as Ninth, '');
          expect(semitones(chord), chord.name).toEqual(intervals);
          expect(new Set(chord.notes.map((note) => note.name[0])).size, chord.name).toBe(5);
          expect(chord.isNinth && chord.isSeventh, chord.name).toBe(true);
        }
      }
    });
  });

  it('names and spells familiar chords', () => {
    const c = new Note('C');
    const spell = (quality: Ninth) => {
      const chord = new Chord(c, quality, '');
      return `${chord.name}: ${chord.notes.map((note) => note.name).join(' ')}`;
    };
    expect(spell('major9')).toBe('Cmaj9: C E G B D');
    expect(spell('minor9')).toBe('Cm9: C E♭ G B♭ D');
    expect(spell('dominant9')).toBe('C9: C E G B♭ D');
    expect(spell('minor7flat9')).toBe('Cm7♭9: C E♭ G B♭ D♭');
    expect(spell('halfDiminishedFlat9')).toBe('Cm7♭5♭9: C E♭ G♭ B♭ D♭');
    expect(spell('dominant7flat9')).toBe('C7♭9: C E G B♭ D♭');
  });

  it('builds the diatonic ninth chords', () => {
    const names = (key: MusicalKey) => key.ninthChords.map((chord) => chord.name);
    expect(names(new MusicalKey(0, 'major'))).toEqual([
      'Cmaj9',
      'Dm9',
      'Em7♭9',
      'Fmaj9',
      'G9',
      'Am9',
      'Bm7♭5♭9',
    ]);
    expect(names(new MusicalKey(0, 'minor'))).toEqual([
      'Am9',
      'Bm7♭5♭9',
      'Cmaj9',
      'Dm9',
      'Em7♭9',
      'Fmaj9',
      'G9',
    ]);
    expect(new MusicalKey(0, 'major').ninthChords.map((chord) => chord.degree)).toEqual([
      'Imaj9',
      'ii9',
      'iii7♭9',
      'IVmaj9',
      'V9',
      'vi9',
      'viiø7♭9',
    ]);
  });

  it('stacks a ninth on each diatonic seventh chord, inside the scale, in every key and mode', () => {
    everyKey((key) => {
      const scale = scaleOf(key);
      key.ninthChords.forEach((chord, i) => {
        const label = `${key.name}: ${chord.name}`;
        expect(
          chord.notes.slice(0, 4).map((n) => n.name),
          label,
        ).toEqual(key.seventhChords[i].notes.map((n) => n.name));
        for (const note of chord.notes) expect(scale.has(note.pitchClass), label).toBe(true);
        // A ninth is the second degree above the root, a whole or a half step over it.
        expect(chord.notes[4].name[0], label).toBe(key.chords[(i + 1) % 7].root.name[0]);
      });
    });
  });

  it('picks the chords by extension', () => {
    const key = new MusicalKey(2, 'minor');
    expect(key.chordsFor('triads')).toEqual(key.chords);
    expect(key.chordsFor('sevenths')).toEqual(key.seventhChords);
    expect(key.chordsFor('ninths')).toEqual(key.ninthChords);
  });

  it('turns progressions into ninth-chord progressions, with a V7♭9 in harmonic minor', () => {
    const iiVI = Progression.forKey(new MusicalKey(0, 'major'), 'ninths')[2];
    expect(iiVI.label).toBe('ii9 – V9 – Imaj9');
    expect(iiVI.chords.map((chord) => chord.name)).toEqual(['Dm9', 'G9', 'Cmaj9']);
    const harmonic = Progression.forKey(new MusicalKey(0, 'minor'), 'ninths')[3];
    expect(harmonic.chords.map((chord) => chord.name)).toEqual(['Am9', 'Dm9', 'E7♭9']);
    expect(harmonic.chords[2].notes.map((note) => note.name)).toEqual(['E', 'G♯', 'B', 'D', 'F']);
    expect(harmonic.label).toBe('i9 – iv9 – V7♭9');
    everyKey((key) => {
      for (const progression of Progression.forKey(key, 'ninths'))
        for (const chord of progression.chords) expect(chord.isNinth).toBe(true);
    });
  });
});

describe('ninth chords on the neck', () => {
  it('gives the ninth its own role, after the seventh', () => {
    const chord = new MusicalKey(0, 'major').ninthChords[0];
    expect(Fretboard.tones(chord).map((tone) => `${tone.role} ${tone.note.name}`)).toEqual([
      'R C',
      '3 E',
      '5 G',
      '7 B',
      '9 D',
    ]);
  });

  it('holds all five tones in every box and can strum them all', () => {
    everyKey((key) => {
      for (const chord of key.ninthChords) {
        for (const start of positionStarts()) {
          const shape = ArpeggioShape.forChord(chord, start);
          const label = `${key.name}: ${chord.name} @${start}`;
          expect(new Set(shape.notes.map((n) => n.tone.role)).size, label).toBe(5);
          expect(shape.voicing, label).toHaveLength(5);
        }
      }
    });
  });

  it('keeps the ladder patterns in pitch order, with 1-5-3-5 still on the root, fifth and third', () => {
    const pattern = (id: string) => arpeggioPatterns.find((p) => p.id === id)!;
    const chord = new MusicalKey(0, 'major').ninthChords[4]; // G9
    for (const start of positionStarts()) {
      const shape = ArpeggioShape.forChord(chord, start);
      const threes = ArpeggioSequence.build(shape, pattern('threes'));
      for (let i = 0; i < threes.events.length; i += 3) {
        const group = threes.events.slice(i, i + 3).map((e) => shape.notes.indexOf(e.note));
        // Three neighbouring notes of the box, each higher than the last.
        expect(group, `@${start} ${i}`).toEqual([group[0], group[0] + 1, group[0] + 2]);
      }
      const broken = ArpeggioSequence.build(shape, pattern('broken-1-5-3-5'));
      for (let i = 0; i < broken.events.length; i += 4)
        expect(
          broken.events.slice(i, i + 4).map((e) => e.note.tone.role),
          `@${start}`,
        ).toEqual(['R', '5', '3', '5']);
    }
  });
});
