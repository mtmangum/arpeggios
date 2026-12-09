import { describe, expect, it } from 'vitest';
import { Chord, MusicalKey, Note, Progression, type Seventh } from '../src/theory';

const semitones = (chord: Chord) =>
  chord.notes.map((note) => (note.pitchClass - chord.root.pitchClass + 12) % 12);
const expected: Record<Seventh, number[]> = {
  major7: [0, 4, 7, 11],
  minor7: [0, 3, 7, 10],
  dominant7: [0, 4, 7, 10],
  halfDiminished: [0, 3, 6, 10],
  diminished7: [0, 3, 6, 9],
};

describe('seventh chords', () => {
  it('spells each quality with the correct intervals on every root', () => {
    for (let index = 0; index < MusicalKey.count; index++) {
      for (const mode of ['major', 'minor'] as const) {
        for (const root of new MusicalKey(index, mode).chords.map((chord) => chord.root)) {
          for (const [quality, intervals] of Object.entries(expected)) {
            const chord = new Chord(root, quality as Seventh, '');
            expect(semitones(chord), chord.name).toEqual(intervals);
            const letters = chord.notes.map((note) => note.name[0]);
            expect(new Set(letters).size, chord.name).toBe(4);
          }
        }
      }
    }
  });
  it('names and spells familiar chords', () => {
    const c = new Note('C');
    const names = (quality: Seventh) =>
      new Chord(c, quality, '').notes.map((note) => note.name).join(' ');
    expect(new Chord(c, 'major7', '').name).toBe('Cmaj7');
    expect(names('major7')).toBe('C E G B');
    expect(new Chord(c, 'dominant7', '').name).toBe('C7');
    expect(names('dominant7')).toBe('C E G B♭');
    expect(new Chord(c, 'halfDiminished', '').name).toBe('Cm7♭5');
    expect(names('halfDiminished')).toBe('C E♭ G♭ B♭');
    expect(names('diminished7')).toBe('C E♭ G♭ B𝄫');
  });
  it('builds the diatonic seventh chords for every key and mode', () => {
    expect(new MusicalKey(0, 'major').seventhChords.map((chord) => chord.name)).toEqual([
      'Cmaj7',
      'Dm7',
      'Em7',
      'Fmaj7',
      'G7',
      'Am7',
      'Bm7♭5',
    ]);
    expect(new MusicalKey(0, 'minor').seventhChords.map((chord) => chord.name)).toEqual([
      'Am7',
      'Bm7♭5',
      'Cmaj7',
      'Dm7',
      'Em7',
      'Fmaj7',
      'G7',
    ]);
    for (let index = 0; index < MusicalKey.count; index++) {
      for (const mode of ['major', 'minor'] as const) {
        const key = new MusicalKey(index, mode);
        key.seventhChords.forEach((chord, i) => {
          expect(chord.isSeventh).toBe(true);
          expect(chord.notes.slice(0, 3).map((n) => n.name)).toEqual(
            key.chords[i].notes.map((n) => n.name),
          );
        });
      }
    }
  });
  it('turns progressions into seventh-chord progressions', () => {
    const iiVI = Progression.forKey(new MusicalKey(0, 'major'), 'sevenths')[2];
    expect(iiVI.label).toBe('ii7 – V7 – Imaj7');
    expect(iiVI.chords.map((chord) => chord.name)).toEqual(['Dm7', 'G7', 'Cmaj7']);
    const harmonic = Progression.forKey(new MusicalKey(0, 'minor'), 'sevenths')[3];
    expect(harmonic.chords.map((chord) => chord.name)).toEqual(['Am7', 'Dm7', 'E7']);
    expect(harmonic.chords[2].notes.map((note) => note.name)).toEqual(['E', 'G♯', 'B', 'D']);
    expect(Progression.forKey(new MusicalKey(0, 'major'))[2].label).toBe('ii – V – I');
  });
});
