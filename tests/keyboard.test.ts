import { describe, expect, it } from 'vitest';
import {
  ArpeggioSequence,
  ArpeggioShape,
  ProgressionPlan,
  KeyNote,
  KeyboardPlan,
  KeyboardSequence,
  KeyboardShape,
  arpeggioPatterns,
  keyboardRange,
  keyboardSpan,
  noteStripCell,
  patternsFor,
  pitchName,
  renderNoteStrip,
} from '../src/domain';
import { Chord, MusicalKey, Note, Progression } from '../src/theory';
import { ChordTone, Fretboard } from '../src/domain';

const pattern = (id: string) => arpeggioPatterns.find((p) => p.id === id)!;
const everyChord = (visit: (chord: Chord, label: string) => void) => {
  for (let index = 0; index < MusicalKey.count; index++)
    for (const mode of ['major', 'minor'] as const) {
      const key = new MusicalKey(index, mode);
      for (const chord of [
        ...key.chords,
        ...key.seventhChords,
        ...key.ninthChords,
        ...key.susChords,
      ])
        visit(chord, `${key.name}: ${chord.name}`);
    }
};

describe('keyboard notes', () => {
  it('names notes with their octave, middle C being C4, keeping the spelling', () => {
    const at = (name: string, midi: number) =>
      pitchName(new KeyNote(midi, new ChordTone(new Note(name), 'R')));
    expect(at('C', 60)).toBe('C4');
    expect(at('A', 69)).toBe('A4');
    expect(at('B♯', 60)).toBe('B♯3');
    expect(at('C♭', 71)).toBe('C♭5');
    expect(at('F♯', 54)).toBe('F♯3');
  });
});

describe('KeyboardShape', () => {
  it('starts on the root near middle C and covers two octaves, every tone twice, in all keys', () => {
    everyChord((chord, label) => {
      const shape = KeyboardShape.forChord(chord);
      const { start, end } = shape.window;
      expect(start % 12, label).toBe(chord.root.pitchClass);
      expect(start, label).toBeGreaterThanOrEqual(55);
      expect(start, label).toBeLessThanOrEqual(66);
      expect(end - start + 1, label).toBe(keyboardSpan);
      expect(end, label).toBeLessThanOrEqual(keyboardRange.high);
      expect(shape.notes, label).toHaveLength(2 * chord.notes.length);
      expect(shape.notes[0].tone.role, label).toBe('R');
      const midis = shape.notes.map((n) => n.midi);
      expect(midis, label).toEqual([...midis].sort((a, b) => a - b));
      for (const note of shape.notes) expect(note.tone.note.pitchClass, label).toBe(note.midi % 12);
      // The voicing is one of each tone, low to high, in the lower octave.
      expect(shape.voicing.map((n) => n.tone.role).sort(), label).toEqual(
        Fretboard.tones(chord)
          .map((t) => t.role)
          .sort(),
      );
      expect(shape.voicing[shape.voicing.length - 1].midi - start, label).toBeLessThan(12);
    });
  });

  it('labels its range by its first and last chord tones', () => {
    const c = new MusicalKey(0, 'major').chords[0];
    expect(KeyboardShape.forChord(c).label).toBe('C4–G5');
    expect(KeyboardShape.forChord(new MusicalKey(0, 'major').chords[4]).label).toBe('G3–D5');
  });

  it('refuses a range off the keyboard', () => {
    const c = new MusicalKey(0, 'major').chords[0];
    expect(() => KeyboardShape.forChord(c, keyboardRange.low - 1)).toThrow();
    expect(() => KeyboardShape.forChord(c, keyboardRange.high - 10)).toThrow();
  });
});

describe('KeyboardSequence', () => {
  it('plays the range low to high, and back, with the ladder patterns', () => {
    everyChord((chord, label) => {
      const shape = KeyboardShape.forChord(chord);
      const up = KeyboardSequence.build(shape, pattern('ascending'));
      expect(
        up.events.map((e) => e.note),
        label,
      ).toEqual(shape.notes);
      const down = KeyboardSequence.build(shape, pattern('descending'));
      expect(
        down.events.map((e) => e.note),
        label,
      ).toEqual([...shape.notes].reverse());
      const broken = KeyboardSequence.build(shape, pattern('broken-1-5-3-5'));
      expect(broken.events.length, label).toBeGreaterThan(0);
      for (let i = 0; i < broken.events.length; i += 4)
        expect(
          broken.events.slice(i, i + 4).map((e) => e.note.tone.role),
          label,
        ).toEqual([
          'R',
          '5',
          label.includes('sus2') ? '2' : label.includes('sus4') ? '4' : '3',
          '5',
        ]);
    });
  });

  it('plays nothing for a guitar string pattern, which the piano does not offer', () => {
    const shape = KeyboardShape.forChord(new MusicalKey(0, 'major').chords[0]);
    for (const id of ['travis', 'p-i-m-a', 'sweep'])
      expect(KeyboardSequence.build(shape, pattern(id)).events).toHaveLength(0);
    expect(patternsFor('keyboard').map((p) => p.id)).toEqual([
      'ascending',
      'descending',
      'up-down',
      'broken-1-5-3-5',
      'threes',
    ]);
    expect(patternsFor('guitar')).toEqual(arpeggioPatterns);
  });

  it('reads as note names, one cell per note, lined up with each note', () => {
    const shape = KeyboardShape.forChord(new MusicalKey(0, 'major').chords[0]);
    const sequence = KeyboardSequence.build(shape, pattern('ascending'));
    expect(sequence.toTab()).toBe('C4  E4  G4  C5  E5  G5  ');
    const plan = KeyboardPlan.build(Progression.forKey(new MusicalKey(6, 'minor'), 'ninths')[3]);
    const strip = [...plan.sequence.toTab()];
    plan.sequence.events.forEach((event, index) => {
      const { column, width } = noteStripCell(index, plan.sequence.barStarts);
      expect(
        strip
          .slice(column, column + width)
          .join('')
          .trim(),
      ).toBe(pitchName(event.note));
    });
    expect(renderNoteStrip(plan.sequence.events, plan.sequence.barStarts)).toContain('| ');
  });
});

describe('KeyboardPlan', () => {
  it('plans every progression in all keys, modes and extensions, a bar per chord', () => {
    let count = 0;
    for (let index = 0; index < MusicalKey.count; index++)
      for (const mode of ['major', 'minor'] as const)
        for (const extension of ['triads', 'sevenths', 'ninths'] as const)
          for (const progression of Progression.forKey(new MusicalKey(index, mode), extension))
            for (const p of patternsFor('keyboard')) {
              const plan = KeyboardPlan.build(progression, p, 'sixteenth');
              count++;
              const label = `${progression.label} ${p.id}`;
              expect(
                plan.steps.map((s) => s.chord.name),
                label,
              ).toEqual(progression.chords.map((c) => c.name));
              const bars = plan.steps.map((s) => s.sequence.totalBeats);
              for (const beats of bars) expect(beats % 4, label).toBe(0);
              expect(plan.sequence.totalBeats, label).toBe(bars.reduce((a, b) => a + b, 0));
              expect(plan.sequence.partLabels, label).toEqual(
                progression.chords.map((c) => c.name),
              );
              const starts = bars.map((_, i) => bars.slice(0, i).reduce((a, b) => a + b, 0));
              plan.sequence.events.forEach((event, i) => {
                expect(event.index).toBe(i);
                expect(event.startBeat, label).toBeGreaterThanOrEqual(starts[event.part]);
                expect(event.startBeat, label).toBeLessThan(starts[event.part] + bars[event.part]);
              });
            }
    expect(count).toBe(12 * 2 * 3 * 5 * 5);
  });

  it('says how far the range moves between chords', () => {
    const plan = KeyboardPlan.build(Progression.forKey(new MusicalKey(0, 'major'))[0]); // C F G
    expect(plan.steps.map((s) => s.shape.window.start)).toEqual([60, 65, 55]);
    expect(plan.handMove(1)).toEqual({ semitones: 5, from: 0 });
    expect(plan.handMove(0)).toEqual({ semitones: 5, from: 2 });
  });
});

describe('the keyboard and the neck share one position', () => {
  it('covers the range of every box, holding all its notes and every chord tone in between', () => {
    const problems: string[] = [];
    everyChord((chord, label) => {
      const pitchClasses = new Set(chord.notes.map((n) => n.pitchClass));
      for (let start = 1; start <= 19; start++) {
        const neck = ArpeggioShape.forChord(chord, start);
        const keys = KeyboardShape.forNeck(neck);
        const low = neck.notes[0].midi;
        const high = neck.notes[neck.notes.length - 1].midi;
        // Every chord tone from the box's lowest note to its highest: no gaps, nothing outside.
        const expected: number[] = [];
        for (let midi = low; midi <= high; midi++)
          if (pitchClasses.has(midi % 12)) expected.push(midi);
        const midis = keys.notes.map((n) => n.midi);
        if (
          keys.window.start !== low ||
          keys.window.end !== high ||
          midis.join() !== expected.join() ||
          !neck.notes.every((n) => midis.includes(n.midi))
        )
          problems.push(`${label} @${start}`);
      }
    });
    expect(problems).toEqual([]);
  }, 60_000);

  it('fills the gaps a box leaves: C major at frets 6–9 lacks G3 and C4, the keyboard has them', () => {
    const c = new MusicalKey(0, 'major').chords[0];
    const box = ArpeggioShape.forChord(c, 6);
    expect(box.notes.map((n) => pitchName(n))).toEqual(['C3', 'E3', 'E4', 'G4', 'C5']);
    const keys = KeyboardShape.forNeck(box);
    expect(keys.notes.map((n) => pitchName(n))).toEqual(['C3', 'E3', 'G3', 'C4', 'E4', 'G4', 'C5']);
    const up = KeyboardSequence.build(keys, pattern('ascending'), 'eighth');
    expect(up.events.slice(0, 7).map((e) => pitchName(e.note))).toEqual([
      'C3',
      'E3',
      'G3',
      'C4',
      'E4',
      'G4',
      'C5',
    ]);
  });

  it('reaches down to the open low E, so no box falls off the keys', () => {
    expect(keyboardRange.low).toBeLessThanOrEqual(40);
    const c = new MusicalKey(0, 'major').chords[0];
    expect(KeyboardShape.forNeck(ArpeggioShape.forChord(c, 1)).notes[0].midi).toBe(40); // open E2
  });

  it('plays a pattern note for note as the neck does wherever the box has no gaps', () => {
    const c = new MusicalKey(0, 'major').chords[0];
    for (const p of patternsFor('keyboard'))
      for (const start of [1, 5]) {
        const neck = ArpeggioShape.forChord(c, start);
        const onNeck = ArpeggioSequence.build(neck, p, 'eighth').events.map((e) => e.note.midi);
        const onKeys = KeyboardSequence.build(KeyboardShape.forNeck(neck), p, 'eighth').events.map(
          (e) => e.note.midi,
        );
        expect(onKeys, `${p.id} @${start}`).toEqual(onNeck);
      }
  });

  it('follows the neck’s plan through a progression, step for step, in the same ranges', () => {
    const key = new MusicalKey(7, 'minor');
    for (const extension of ['triads', 'sevenths'] as const)
      for (const progression of Progression.forKey(key, extension)) {
        const plan = ProgressionPlan.build(progression, pattern('up-down'), 'eighth');
        const keys = KeyboardPlan.forNeck(plan, pattern('up-down'), 'eighth');
        expect(keys.steps.map((s) => s.chord)).toEqual(plan.steps.map((s) => s.chord));
        keys.steps.forEach((step, i) => {
          const box = plan.steps[i].shape.notes;
          expect(step.shape.window.start).toBe(box[0].midi);
          expect(step.shape.window.end).toBe(box[box.length - 1].midi);
        });
      }
  });
});
