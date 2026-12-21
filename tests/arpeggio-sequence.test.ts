import { describe, expect, it } from 'vitest';
import {
  ArpeggioSequence,
  ArpeggioShape,
  arpeggioPatterns,
  positionStarts,
  subdivisions,
  type ArpeggioPattern,
} from '../src/domain';
import { Chord, MusicalKey, Note } from '../src/theory';

const pattern = (id: string): ArpeggioPattern => arpeggioPatterns.find((p) => p.id === id)!;
const roles = (sequence: ArpeggioSequence) => sequence.events.map((e) => e.note.tone.role);
const cMajor = new Chord(new Note('C'), 'major', 'I');

function everyShape(visit: (shape: ArpeggioShape, label: string) => void) {
  for (let index = 0; index < MusicalKey.count; index++) {
    for (const mode of ['major', 'minor'] as const) {
      const key = new MusicalKey(index, mode);
      for (const chord of [
        ...key.chords,
        ...key.seventhChords,
        ...key.ninthChords,
        ...key.susChords,
      ])
        for (const start of positionStarts())
          visit(ArpeggioShape.forChord(chord, start), `${key.name}: ${chord.name} @${start}`);
    }
  }
}

describe('ArpeggioSequence', () => {
  it('plays the box low to high for the ascending pattern, and reversed for descending', () => {
    everyShape((shape, label) => {
      const up = ArpeggioSequence.build(shape, pattern('ascending'));
      expect(
        up.events.map((e) => e.note),
        label,
      ).toEqual(shape.notes);
      const down = ArpeggioSequence.build(shape, pattern('descending'));
      expect(
        down.events.map((e) => e.note),
        label,
      ).toEqual(shape.descending);
    });
  });

  it('goes up then back down without repeating the top or bottom note', () => {
    everyShape((shape, label) => {
      const { events } = ArpeggioSequence.build(shape, pattern('up-down'));
      const n = shape.notes.length;
      expect(events, label).toHaveLength(2 * n - 2);
      expect(events[0].note, label).toBe(shape.notes[0]);
      expect(events[n - 1].note, label).toBe(shape.notes[n - 1]);
      expect(events[events.length - 1].note, label).toBe(shape.notes[1]); // loops back to the bottom
    });
  });

  it('starts every 1-5-3-5 repeat on a root, with the right tones, in triads, sevenths and ninths', () => {
    const fits = new Map<string, boolean>();
    let shapes = 0;
    let empty = 0;
    everyShape((shape, label) => {
      const sequence = ArpeggioSequence.build(shape, pattern('broken-1-5-3-5'));
      expect(sequence.events.length % 4, label).toBe(0);
      const chord = label.split(' @')[0];
      shapes++;
      if (sequence.events.length === 0) empty++;
      fits.set(chord, (fits.get(chord) ?? false) || sequence.events.length > 0);
      for (let i = 0; i < sequence.events.length; i += 4)
        expect(roles(sequence).slice(i, i + 4), label).toEqual([
          'R',
          '5',
          label.includes('sus2') ? '2' : label.includes('sus4') ? '4' : '3',
          '5',
        ]);
      const pitches = sequence.events.map((e) => e.note.midi);
      for (let i = 4; i < pitches.length; i += 4)
        expect((pitches[i] - pitches[i - 4]) % 12, label).toBe(0); // each repeat is an octave up
    });
    // A box too narrow for a whole 1-5-3-5 repeat plays nothing rather than a wrong pattern.
    // That is a minority of boxes (about 29% today), and every chord has some position where it fits.
    expect(empty / shapes).toBeLessThan(0.35);
    expect([...fits].filter(([, ok]) => !ok)).toEqual([]);
  });

  it('climbs in groups of three consecutive chord tones', () => {
    const triad = ArpeggioSequence.build(ArpeggioShape.forChord(cMajor, 1), pattern('threes'));
    expect(roles(triad).slice(0, 9)).toEqual(['3', '5', 'R', '5', 'R', '3', 'R', '3', '5']);
    const seventh = ArpeggioShape.forChord(new MusicalKey(0, 'major').seventhChords[4], 1);
    const sequence = ArpeggioSequence.build(seventh, pattern('threes'));
    for (let i = 0; i < sequence.events.length; i += 3) {
      const [a, b, c] = sequence.events.slice(i, i + 3).map((e) => e.note.midi);
      expect(a, `${i}`).toBeLessThan(b);
      expect(b, `${i}`).toBeLessThan(c);
    }
  });

  it('never invents notes: every event is a note of the box', () => {
    everyShape((shape, label) => {
      for (const p of arpeggioPatterns)
        for (const event of ArpeggioSequence.build(shape, p).events)
          expect(shape.has(event.note), `${label} ${p.id}`).toBe(true);
    });
  });
});

describe('timing', () => {
  it('spaces notes evenly by subdivision', () => {
    const shape = ArpeggioShape.forChord(cMajor, 1);
    for (const { value, perBeat } of subdivisions) {
      const sequence = ArpeggioSequence.build(shape, pattern('ascending'), value);
      sequence.events.forEach((event, i) => {
        expect(event.index).toBe(i);
        expect(event.startBeat).toBeCloseTo(i / perBeat);
        expect(event.durationBeats).toBeCloseTo(1 / perBeat);
      });
      expect(sequence.totalBeats).toBeCloseTo(8 / perBeat);
    }
  });

  it('converts beats to seconds at a tempo', () => {
    const shape = ArpeggioShape.forChord(cMajor, 1);
    const sequence = ArpeggioSequence.build(shape, pattern('ascending'), 'eighth');
    expect(sequence.totalBeats).toBe(4);
    expect(sequence.durationSeconds(120)).toBeCloseTo(2);
    expect(sequence.events[2].startSeconds(120)).toBeCloseTo(0.5);
    expect(sequence.events[2].durationSeconds(120)).toBeCloseTo(0.25);
  });

  it('defaults to ascending 8th notes and rejects an unknown subdivision', () => {
    const shape = ArpeggioShape.forChord(cMajor, 1);
    expect(ArpeggioSequence.build(shape).events).toHaveLength(8);
    expect(ArpeggioSequence.build(shape).subdivision).toBe('eighth');
    expect(() => ArpeggioSequence.build(shape, pattern('ascending'), 'nope' as never)).toThrow(
      'Invalid subdivision',
    );
  });
});

describe('toTab', () => {
  it('draws the open C major arpeggio', () => {
    const tab = ArpeggioSequence.build(ArpeggioShape.forChord(cMajor, 1)).toTab();
    expect(tab).toBe(
      [
        'e|--------------------0--3-|',
        'B|-----------------1-------|',
        'G|--------------0----------|',
        'D|-----------2-------------|',
        'A|--------3----------------|',
        'E|--0--3-------------------|',
      ].join('\n'),
    );
  });
});
