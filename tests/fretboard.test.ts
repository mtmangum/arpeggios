import { describe, expect, it } from 'vitest';
import { ChordTone, Fretboard, standardTuning } from '../src/domain';
import { Chord, MusicalKey, Note } from '../src/theory';

const board = new Fretboard();
const modes = ['major', 'minor'] as const;

function everyChord(visit: (chord: Chord, label: string) => void) {
  for (let index = 0; index < MusicalKey.count; index++) {
    for (const mode of modes) {
      const key = new MusicalKey(index, mode);
      for (const chord of [...key.chords, ...key.seventhChords])
        visit(chord, `${key.name}: ${chord.name}`);
    }
  }
}

describe('Fretboard', () => {
  it('uses standard tuning with 22 frets by default', () => {
    expect(board.tuning).toEqual([40, 45, 50, 55, 59, 64]);
    expect(standardTuning).toEqual(board.tuning);
    expect(board.stringCount).toBe(6);
    expect(board.fretCount).toBe(22);
  });

  it('maps string and fret to MIDI', () => {
    expect(board.midi(0, 0)).toBe(40); // low E open
    expect(board.midi(1, 7)).toBe(52); // E on the A string
    expect(board.midi(5, 22)).toBe(86); // top of the neck
    expect(board.midi(2, 5)).toBe(board.midi(3, 0)); // D string 5th fret = G string open
    expect(board.midi(3, 4)).toBe(board.midi(4, 0)); // the G–B string major third
  });

  it('rejects invalid strings, frets, tunings, and sizes', () => {
    expect(() => board.midi(6, 0)).toThrow('Invalid string');
    expect(() => board.midi(-1, 0)).toThrow('Invalid string');
    expect(() => board.midi(0, 23)).toThrow('Invalid fret');
    expect(() => board.midi(0, 1.5)).toThrow('Invalid fret');
    expect(() => new Fretboard([])).toThrow('Invalid tuning');
    expect(() => new Fretboard(standardTuning, 0)).toThrow('Invalid fret count');
  });

  it('labels chord tones R, 3, 5, and 7', () => {
    const [c7] = new MusicalKey(0, 'major').seventhChords;
    expect(Fretboard.tones(c7).map((tone) => tone.role)).toEqual(['R', '3', '5', '7']);
    const [c] = new MusicalKey(0, 'major').chords;
    expect(Fretboard.tones(c).map((tone) => tone.role)).toEqual(['R', '3', '5']);
    expect(Fretboard.tones(c)[0]).toBeInstanceOf(ChordTone);
  });

  it('maps every chord tone to the right pitch class in all 12 keys, both modes, triads and sevenths', () => {
    everyChord((chord, label) => {
      const names = chord.notes.map((note) => note.name);
      for (const found of board.chordNotes(chord)) {
        expect(found.midi % 12, label).toBe(found.tone.note.pitchClass);
        expect(found.midi, label).toBe(board.midi(found.string, found.fret));
        expect(names, label).toContain(found.tone.note.name);
      }
    });
  });

  it('finds every occurrence of every tone and nothing else', () => {
    everyChord((chord, label) => {
      const pitchClasses = new Set(chord.notes.map((note) => note.pitchClass));
      let expected = 0;
      for (const open of board.tuning)
        for (let fret = 0; fret <= board.fretCount; fret++)
          if (pitchClasses.has((open + fret) % 12)) expected++;
      expect(board.chordNotes(chord), label).toHaveLength(expected);
    });
  });

  it('keeps enharmonic spelling and roles from the chord', () => {
    const fSharpMajor = new Chord(new Note('F♯'), 'major', 'I');
    const gFlatMajor = new Chord(new Note('G♭'), 'major', 'I');
    const sharpNames = new Set(board.chordNotes(fSharpMajor).map((n) => n.tone.note.name));
    const flatNames = new Set(board.chordNotes(gFlatMajor).map((n) => n.tone.note.name));
    expect([...sharpNames].sort()).toEqual(['A♯', 'C♯', 'F♯']);
    expect([...flatNames].sort()).toEqual(['B♭', 'D♭', 'G♭']);

    const cDim7 = new Chord(new Note('C'), 'diminished7', 'vii°7');
    const seventh = board.chordNotes(cDim7).filter((n) => n.tone.role === '7');
    expect(new Set(seventh.map((n) => n.tone.note.name))).toEqual(new Set(['B𝄫']));
    expect(seventh.every((n) => n.midi % 12 === 9)).toBe(true);
  });

  it('orders notes from low to high pitch, lower string first on ties', () => {
    everyChord((chord, label) => {
      const notes = board.chordNotes(chord);
      for (let i = 1; i < notes.length; i++) {
        const [a, b] = [notes[i - 1], notes[i]];
        expect(a.midi < b.midi || (a.midi === b.midi && a.string < b.string), label).toBe(true);
      }
    });
  });

  it('includes open strings and flags them', () => {
    const e = new Chord(new Note('E'), 'minor', 'i');
    const notes = board.chordNotes(e);
    expect(notes[0].midi).toBe(40);
    expect(notes[0].isOpen).toBe(true);
    expect(notes[0].tone.role).toBe('R');
    expect(notes.filter((n) => n.isOpen).map((n) => n.string)).toEqual([0, 3, 4, 5]); // E, G, B, E
  });

  it('respects a custom tuning and fret count', () => {
    const dropD = new Fretboard([38, 45, 50, 55, 59, 64], 12);
    const d = new Chord(new Note('D'), 'major', 'I');
    const notes = dropD.chordNotes(d);
    expect(notes[0]).toMatchObject({ string: 0, fret: 0, midi: 38 });
    expect(Math.max(...notes.map((n) => n.fret))).toBeLessThanOrEqual(12);
  });
});
