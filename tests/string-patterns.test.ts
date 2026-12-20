import { describe, expect, it } from 'vitest';
import {
  ArpeggioSequence,
  ArpeggioShape,
  arpeggioPatterns,
  type ArpeggioPattern,
} from '../src/domain';
import { Chord, MusicalKey, Note } from '../src/theory';

const pattern = (id: string): ArpeggioPattern => arpeggioPatterns.find((p) => p.id === id)!;
const cMajor = new Chord(new Note('C'), 'major', 'I');
const midis = (sequence: ArpeggioSequence) => sequence.events.map((e) => e.note.midi);
const strings = (sequence: ArpeggioSequence) => sequence.events.map((e) => e.note.string);

function everyBox(visit: (shape: ArpeggioShape, label: string) => void) {
  for (let index = 0; index < MusicalKey.count; index++)
    for (const mode of ['major', 'minor'] as const) {
      const key = new MusicalKey(index, mode);
      for (const chord of [...key.chords, ...key.seventhChords])
        for (let start = 1; start <= 19; start++)
          visit(ArpeggioShape.forChord(chord, start), `${key.name}: ${chord.name} @${start}`);
    }
}

describe('string patterns, by hand on open C major', () => {
  const box = ArpeggioShape.forChord(cMajor, 1);

  it('Travis picking alternates root and fifth in the bass under two treble notes', () => {
    const sequence = ArpeggioSequence.build(box, pattern('travis'));
    // C on the A string and G on the low E string, answered by C on the B string and E on the top.
    expect(midis(sequence)).toEqual([48, 60, 43, 64, 48, 60, 43, 64]);
    expect(strings(sequence)).toEqual([1, 4, 0, 5, 1, 4, 0, 5]);
    expect(sequence.totalBeats).toBe(4);
  });

  it('p-i-m-a puts the thumb on the root and the fingers up the top three strings and back', () => {
    const sequence = ArpeggioSequence.build(box, pattern('p-i-m-a'));
    expect(midis(sequence)).toEqual([48, 55, 60, 64, 60, 55]);
    expect(strings(sequence)).toEqual([1, 3, 4, 5, 4, 3]);
  });

  it('a sweep takes one note per string up all six, then back down', () => {
    const sequence = ArpeggioSequence.build(box, pattern('sweep'));
    expect(midis(sequence)).toEqual([40, 48, 52, 55, 60, 64, 60, 55, 52, 48]);
    expect(strings(sequence)).toEqual([0, 1, 2, 3, 4, 5, 4, 3, 2, 1]);
  });

  it('draws where each note is played in the tab', () => {
    expect(ArpeggioSequence.build(box, pattern('p-i-m-a')).toTab()).toBe(
      [
        'e|-----------0-------|',
        'B|--------1-----1----|',
        'G|-----0-----------0-|',
        'D|-------------------|',
        'A|--3----------------|',
        'E|-------------------|',
      ].join('\n'),
    );
  });
});

describe('string patterns in every box', () => {
  it('Travis: root and fifth in the bass, two treble strings above them, repeated twice', () => {
    let fitted = 0;
    everyBox((shape, label) => {
      const { events } = ArpeggioSequence.build(shape, pattern('travis'));
      if (events.length === 0) return;
      fitted++;
      expect(events, label).toHaveLength(8);
      const [b0, f0, b1, f1] = events.map((e) => e.note);
      expect(
        [...events.slice(4)].map((e) => e.note),
        label,
      ).toEqual([b0, f0, b1, f1]);
      expect(b0.tone.role, label).toBe('R');
      expect(b1.tone.role, label).toBe('5');
      expect(b0.string, label).not.toBe(b1.string);
      expect(Math.max(b0.string, b1.string), label).toBeLessThan(f0.string);
      expect(f0.string, label).toBeLessThan(f1.string);
      for (const note of [b0, f0, b1, f1]) expect(shape.has(note), label).toBe(true);
    });
    expect(fitted).toBeGreaterThan(0);
  });

  it('p-i-m-a: a root in the bass, then three strings climbing, then back down two', () => {
    everyBox((shape, label) => {
      const { events } = ArpeggioSequence.build(shape, pattern('p-i-m-a'));
      if (events.length === 0) return;
      expect(events, label).toHaveLength(6);
      const [p, i, m, a, m2, i2] = events.map((e) => e.note);
      expect(p.tone.role, label).toBe('R');
      expect([p.string, i.string, m.string, a.string], label).toEqual(
        [...new Set([p.string, i.string, m.string, a.string])].sort((x, y) => x - y),
      );
      // The fingers end on the top string of the box.
      expect(a.string, label).toBe(Math.max(...shape.notes.map((n) => n.string)));
      expect([m2, i2], label).toEqual([m, i]);
    });
  });

  it('sweep: neighbouring strings, each note higher than the last, then back without repeats', () => {
    everyBox((shape, label) => {
      const { events } = ArpeggioSequence.build(shape, pattern('sweep'));
      expect(events.length, label).toBeGreaterThanOrEqual(4);
      const total = events.length;
      const climb = (total + 2) / 2;
      const up = events.slice(0, climb).map((e) => e.note);
      up.forEach((note, i) => {
        if (i === 0) return;
        expect(note.string, label).toBe(up[i - 1].string + 1);
        expect(note.midi, label).toBeGreaterThan(up[i - 1].midi);
      });
      expect(
        events.slice(climb).map((e) => e.note),
        label,
      ).toEqual(up.slice(1, -1).reverse());
    });
  });

  it('every chord has a box where each string pattern fits, in triads and sevenths', () => {
    for (const id of ['travis', 'p-i-m-a', 'sweep']) {
      const fits = new Map<string, boolean>();
      everyBox((shape, label) => {
        const chord = label.split(' @')[0];
        const fit = ArpeggioSequence.build(shape, pattern(id)).events.length > 0;
        fits.set(chord, (fits.get(chord) ?? false) || fit);
      });
      const none = [...fits].filter(([, fit]) => !fit).map(([chord]) => chord);
      expect(none, id).toEqual([]);
    }
  });

  it('fits most boxes, and says so with an empty sequence when it does not', () => {
    for (const id of ['travis', 'p-i-m-a']) {
      let total = 0;
      let empty = 0;
      everyBox((shape) => {
        total++;
        if (ArpeggioSequence.build(shape, pattern(id)).events.length === 0) empty++;
      });
      expect(empty / total, id).toBeLessThan(0.25);
      expect(empty, id).toBeGreaterThan(0);
    }
  });

  it('fills whole bars, playing the pattern through and cycling it', () => {
    const shape = ArpeggioShape.forChord(cMajor, 1);
    for (const id of ['travis', 'p-i-m-a', 'sweep']) {
      const run = ArpeggioSequence.build(shape, pattern(id), 'eighth');
      const bar = ArpeggioSequence.build(shape, pattern(id), 'eighth', 4);
      expect(bar.events.length % 8, id).toBe(0);
      expect(bar.events.length, id).toBeGreaterThanOrEqual(run.events.length);
      expect(bar.totalBeats, id).toBe(bar.events.length / 2);
    }
    const pima = midis(ArpeggioSequence.build(shape, pattern('p-i-m-a'), 'eighth', 4));
    expect(pima).toEqual([48, 55, 60, 64, 60, 55, 48, 55]);
  });
});
