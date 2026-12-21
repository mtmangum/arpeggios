import { describe, expect, it } from 'vitest';
import {
  ArpeggioShape,
  Fretboard,
  PositionWindow,
  windowStartAt,
  positionStarts,
} from '../src/domain';
import { Chord, MusicalKey, Note } from '../src/theory';

const board = new Fretboard();
const starts = positionStarts(board);

function everyShape(visit: (shape: ArpeggioShape, label: string, start: number) => void) {
  for (let index = 0; index < MusicalKey.count; index++) {
    for (const mode of ['major', 'minor'] as const) {
      const key = new MusicalKey(index, mode);
      for (const chord of [
        ...key.chords,
        ...key.seventhChords,
        ...key.ninthChords,
        ...key.susChords,
      ])
        for (const start of starts)
          visit(
            ArpeggioShape.forChord(chord, start),
            `${key.name}: ${chord.name} @${start}`,
            start,
          );
    }
  }
}

describe('PositionWindow', () => {
  it('covers span frets from its first, and the open strings only in first position', () => {
    const window = new PositionWindow(5, 4);
    expect(window.end).toBe(8);
    expect([4, 5, 8, 9].map((fret) => window.contains(fret))).toEqual([false, true, true, false]);
    expect(window.contains(0)).toBe(false);
    expect(new PositionWindow(1, 4).contains(0)).toBe(true);
    expect(new PositionWindow(2, 4).contains(0)).toBe(false);
  });
  it('labels its frets, starting the first position at the open strings', () => {
    expect(new PositionWindow(1, 4).label).toBe('0–4');
    expect(new PositionWindow(9, 4).label).toBe('9–12');
  });
  it('rejects an invalid start or span', () => {
    expect(() => new PositionWindow(0, 4)).toThrow('Invalid window start');
    expect(() => new PositionWindow(1, 0)).toThrow('Invalid window span');
  });
});

describe('positionStarts', () => {
  it('tiles a 22-fret neck: 1–4, 5–8, 9–12, 13–16, 17–20, then 19–22 to reach the top', () => {
    expect(starts).toEqual([1, 5, 9, 13, 17, 19]);
  });

  it('puts every fret from the nut to the last fret in some position, whatever the neck', () => {
    for (const fretCount of [12, 15, 19, 20, 21, 22, 24]) {
      for (const span of [3, 4, 5]) {
        const neck = new Fretboard(undefined, fretCount);
        const windows = positionStarts(neck, span).map((start) => new PositionWindow(start, span));
        for (let fret = 0; fret <= fretCount; fret++)
          expect(
            windows.some((window) => window.contains(fret)),
            `fret ${fret} of ${fretCount}, span ${span}`,
          ).toBe(true);
        expect(windows[windows.length - 1].end, `${fretCount}/${span}`).toBe(fretCount);
      }
    }
  });

  it('keeps every window on the neck and in ascending order', () => {
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(positionStarts(new Fretboard(undefined, 12), 4)).toEqual([1, 5, 9]);
  });
});

describe('windowStartAt', () => {
  it('starts the window at the clicked fret, so the box begins where you point', () => {
    for (let fret = 1; fret <= 19; fret++) expect(windowStartAt(fret), `fret ${fret}`).toBe(fret);
  });

  it('treats the open strings as fret 1, the first position', () => {
    expect(windowStartAt(0)).toBe(1);
  });

  it('pulls the window down near the top so it still fits on the neck', () => {
    expect([20, 21, 22].map((fret) => windowStartAt(fret))).toEqual([19, 19, 19]);
    expect(windowStartAt(10, new Fretboard(undefined, 12))).toBe(9);
    expect(new PositionWindow(windowStartAt(22), 4).end).toBe(22);
  });

  it('always gives a window that covers the clicked fret', () => {
    for (let fret = 0; fret <= board.fretCount; fret++)
      expect(new PositionWindow(windowStartAt(fret), 4).contains(fret), `fret ${fret}`).toBe(true);
  });
});

describe('ArpeggioShape from any start fret', () => {
  it('holds every chord tone wherever the window starts, in all keys, both modes, triads, sevenths and ninths', () => {
    for (let index = 0; index < MusicalKey.count; index++) {
      for (const mode of ['major', 'minor'] as const) {
        const key = new MusicalKey(index, mode);
        for (const chord of [
          ...key.chords,
          ...key.seventhChords,
          ...key.ninthChords,
          ...key.susChords,
        ]) {
          for (let start = 1; start <= 19; start++) {
            const shape = ArpeggioShape.forChord(chord, start);
            const roles = new Set(shape.notes.map((n) => n.tone.role));
            expect(roles.size, `${chord.name} @${start}`).toBe(chord.notes.length);
          }
        }
      }
    }
  });
});

describe('ArpeggioShape', () => {
  it('finds the open C major box in first position', () => {
    const shape = ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 1);
    expect(shape.window.start).toBe(1);
    expect(shape.notes.map((n) => `${n.string}:${n.fret}`)).toEqual([
      '0:0', // E
      '0:3', // G
      '1:3', // C
      '2:2', // E
      '3:0', // G
      '4:1', // C
      '5:0', // E
      '5:3', // G
    ]);
    expect(shape.notes.map((n) => n.tone.role)).toEqual(['3', '5', 'R', '3', '5', 'R', '3', '5']);
  });

  it('holds every chord tone and several notes, in every position, all 12 keys, both modes, triads, sevenths and ninths', () => {
    everyShape((shape, label) => {
      const roles = new Set(shape.notes.map((n) => n.tone.role));
      expect(roles.size, label).toBe(shape.chord.notes.length);
      expect(shape.notes.length, label).toBeGreaterThanOrEqual(shape.chord.notes.length);
    });
  });

  it('keeps every note inside its window, on the neck, and in the chord', () => {
    everyShape((shape, label, start) => {
      expect(shape.window.start, label).toBe(start);
      expect(shape.window.end, label).toBeLessThanOrEqual(board.fretCount);
      const names = shape.chord.notes.map((n) => n.name);
      for (const note of shape.notes) {
        expect(shape.window.contains(note.fret), label).toBe(true);
        expect(note.midi, label).toBe(board.midi(note.string, note.fret));
        expect(names, label).toContain(note.tone.note.name);
      }
    });
  });

  it('together the positions reach every place the chord sounds on the neck', () => {
    for (const chord of new MusicalKey(3, 'minor').seventhChords) {
      const reached = new Set<string>();
      for (const start of starts)
        for (const note of ArpeggioShape.forChord(chord, start).notes)
          reached.add(`${note.string}:${note.fret}`);
      // A place can be skipped only when another string gives the same pitch at a lower fret.
      for (const note of board.chordNotes(chord)) {
        const sameSoundLower = board
          .chordNotes(chord)
          .some((other) => other.midi === note.midi && other.fret < note.fret);
        if (!sameSoundLower) expect(reached, chord.name).toContain(`${note.string}:${note.fret}`);
      }
    }
  });

  it('lists each pitch once, ascending, and descending is the reverse', () => {
    everyShape((shape, label) => {
      for (let i = 1; i < shape.notes.length; i++)
        expect(shape.notes[i].midi, label).toBeGreaterThan(shape.notes[i - 1].midi);
      expect(
        shape.descending.map((n) => n.midi),
        label,
      ).toEqual([...shape.ascending.map((n) => n.midi)].reverse());
    });
  });

  it('keeps one-fret-per-pitch when a window sees the same pitch on two strings', () => {
    // B on the G string (fret 4) and the open B string are the same pitch.
    const chord = new Chord(new Note('G'), 'major', 'I');
    const shape = ArpeggioShape.forChord(chord, 1);
    const pitches = shape.notes.map((n) => n.midi);
    expect(new Set(pitches).size).toBe(pitches.length);
    expect(shape.has({ string: 4, fret: 0 })).toBe(true);
    expect(shape.has({ string: 3, fret: 4 })).toBe(false);
  });

  it('rejects a position that is not on the neck', () => {
    const chord = new Chord(new Note('C'), 'major', 'I');
    for (const start of [0, -1, 1.5, 20, 23])
      expect(() => ArpeggioShape.forChord(chord, start), `${start}`).toThrow('Invalid position');
    expect(() => ArpeggioShape.forChord(chord, 19)).not.toThrow();
    expect(() => ArpeggioShape.forChord(chord, 9, new Fretboard(undefined, 10))).toThrow(
      'Invalid position',
    );
  });
});

describe('voicing', () => {
  it('is one note of each chord tone, low to high, from inside the box', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (let index = 0; index < MusicalKey.count; index++) {
        const key = new MusicalKey(index, mode);
        for (const chord of [
          ...key.chords,
          ...key.seventhChords,
          ...key.ninthChords,
          ...key.susChords,
        ]) {
          for (const start of starts) {
            const shape = ArpeggioShape.forChord(chord, start);
            const voicing = shape.voicing;
            const label = `${chord.name} @${start}`;
            expect(voicing.map((n) => n.tone.role).sort(), label).toEqual(
              Fretboard.tones(chord)
                .map((tone) => tone.role)
                .sort(),
            );
            expect(
              voicing.map((n) => n.midi),
              label,
            ).toEqual([...voicing.map((n) => n.midi)].sort((a, b) => a - b));
            for (const note of voicing) expect(shape.has(note), label).toBe(true);
            // The lowest note of each tone that the box holds.
            for (const note of voicing) {
              const sameTone = shape.notes.filter((n) => n.tone.role === note.tone.role);
              expect(note.midi, label).toBe(Math.min(...sameTone.map((n) => n.midi)));
            }
          }
        }
      }
    }
  });
});
