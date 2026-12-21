import { describe, expect, it } from 'vitest';
import {
  ArpeggioSequence,
  ArpeggioShape,
  Fretboard,
  KeyboardSequence,
  KeyboardShape,
  arpeggioPatterns,
} from '../src/domain';
import { Chord, MusicalKey, Note, Progression } from '../src/theory';

const above = (chord: Chord) =>
  chord.notes.map((note) => (note.pitchClass - chord.root.pitchClass + 12) % 12);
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
const names = (chords: readonly Chord[]) => chords.map((chord) => chord.name);

describe('sus chords', () => {
  it('spells sus2 and sus4 on three letters, over a perfect fifth', () => {
    const c = new Note('C');
    const spell = (chord: Chord) => `${chord.name}: ${chord.notes.map((n) => n.name).join(' ')}`;
    expect(spell(new Chord(c, 'sus2', ''))).toBe('Csus2: C D G');
    expect(spell(new Chord(c, 'sus4', ''))).toBe('Csus4: C F G');
    expect(spell(new Chord(new Note('B♭'), 'sus4', ''))).toBe('B♭sus4: B♭ E♭ F');
    expect(spell(new Chord(new Note('F♯'), 'sus2', ''))).toBe('F♯sus2: F♯ G♯ C♯');
    const sus = new Chord(c, 'sus4', '');
    expect(sus.isSus && !sus.isSeventh).toBe(true);
    expect(sus.intervals).toEqual([1, 4, 5]);
    expect(new Chord(c, 'sus2', '').intervals).toEqual([1, 2, 5]);
  });

  it('gives each key its ten true sus chords, all in the scale, in all 12 keys and both modes', () => {
    everyKey((key) => {
      const sus = key.susChords;
      expect(sus, key.name).toHaveLength(10);
      expect(
        sus.slice(0, 5).every((c) => c.quality === 'sus2'),
        key.name,
      ).toBe(true);
      expect(
        sus.slice(5).every((c) => c.quality === 'sus4'),
        key.name,
      ).toBe(true);
      const scale = scaleOf(key);
      for (const chord of sus) {
        const label = `${key.name} ${chord.name}`;
        expect(above(chord), label).toEqual(chord.quality === 'sus2' ? [0, 2, 7] : [0, 5, 7]);
        for (const note of chord.notes) expect(scale.has(note.pitchClass), label).toBe(true);
        expect(new Set(chord.notes.map((n) => n.name[0])).size, label).toBe(3);
        // Its root is a degree of the key, spelled as the key spells it.
        expect(
          key.chords.some((c) => c.root.name === chord.root.name),
          label,
        ).toBe(true);
      }
      expect(key.chordsFor('sus2')).toEqual(sus.filter((c) => c.quality === 'sus2'));
      expect(key.chordsFor('sus4')).toEqual(sus.filter((c) => c.quality === 'sus4'));
      expect(key.chordsFor('sus2')).toHaveLength(5);
      expect(key.chordsFor('sus4')).toHaveLength(5);
    });
  });

  it('leaves out the degrees whose sus is not true: C major has no Fsus4, Bsus4, Esus2 or Bsus2', () => {
    const c = new MusicalKey(0, 'major');
    expect(names(c.susChords)).toEqual([
      'Csus2',
      'Dsus2',
      'Fsus2',
      'Gsus2',
      'Asus2',
      'Csus4',
      'Dsus4',
      'Esus4',
      'Gsus4',
      'Asus4',
    ]);
    expect(c.susChords.map((chord) => chord.degree)).toEqual([
      'Isus2',
      'iisus2',
      'IVsus2',
      'Vsus2',
      'visus2',
      'Isus4',
      'iisus4',
      'iiisus4',
      'Vsus4',
      'visus4',
    ]);
    expect(names(new MusicalKey(0, 'minor').susChords)).toEqual([
      'Asus2',
      'Csus2',
      'Dsus2',
      'Fsus2',
      'Gsus2',
      'Asus4',
      'Csus4',
      'Dsus4',
      'Esus4',
      'Gsus4',
    ]);
  });

  it('holds progressions as sus chords of one kind, else the plain triad, in all keys', () => {
    const c = new MusicalKey(0, 'major');
    const progressions = (kind: 'sus2' | 'sus4') =>
      Progression.forKey(c, kind).map((p) => names(p.chords).join(' '));
    expect(progressions('sus2')).toEqual([
      'Csus2 Fsus2 Gsus2',
      'Csus2 Gsus2 Asus2 Fsus2',
      'Dsus2 Gsus2 Csus2',
      'Csus2 Asus2 Fsus2 Gsus2',
      'Asus2 Fsus2 Csus2 Gsus2',
    ]);
    expect(progressions('sus4')).toEqual([
      'Csus4 F Gsus4',
      'Csus4 Gsus4 Asus4 F',
      'Dsus4 Gsus4 Csus4',
      'Csus4 Asus4 F Gsus4',
      'Asus4 F Csus4 Gsus4',
    ]);
    expect(Progression.forKey(c, 'sus4')[0].label).toBe('Isus4 – IV – Vsus4');
    everyKey((key) => {
      const triads = Progression.forKey(key, 'triads');
      for (const kind of ['sus2', 'sus4'] as const)
        Progression.forKey(key, kind).forEach((progression, p) => {
          expect(progression.chords, key.name).toHaveLength(triads[p].chords.length);
          progression.chords.forEach((chord, i) => {
            const label = `${key.name} ${kind} ${chord.name}`;
            expect(chord.root.name, label).toBe(triads[p].chords[i].root.name);
            // Suspended where the key allows it, else the plain triad of that degree.
            if (chord.isSus) expect(chord.quality, label).toBe(kind);
            else expect(triads[p].chords[i].name, label).toBe(chord.name); // the triads' own chord
          });
        });
    });
  });

  it('marks the suspended tone 2 or 4, in the third’s place', () => {
    const c = new MusicalKey(0, 'major');
    const roles = (chord: Chord) => Fretboard.tones(chord).map((tone) => tone.role);
    expect(roles(c.susChords[0])).toEqual(['R', '2', '5']);
    expect(roles(c.susChords[5])).toEqual(['R', '4', '5']);
    expect(roles(c.chords[0])).toEqual(['R', '3', '5']);
    expect(roles(c.ninthChords[0])).toEqual(['R', '3', '5', '7', '9']);
  });

  it('plays the patterns on sus chords: Broken 1-5-3-5 becomes 1-5-4-5', () => {
    const csus4 = new MusicalKey(0, 'major').susChords[5];
    const broken = arpeggioPatterns.find((p) => p.id === 'broken-1-5-3-5')!;
    const box = ArpeggioShape.forChord(csus4, 5);
    const run = ArpeggioSequence.build(box, broken, 'eighth');
    expect(run.events.length).toBeGreaterThan(0);
    expect(run.events.slice(0, 4).map((e) => e.note.tone.role)).toEqual(['R', '5', '4', '5']);
    const keys = KeyboardSequence.build(
      KeyboardShape.forNeck(box),
      arpeggioPatterns.find((p) => p.id === 'ascending')!,
      'eighth',
    );
    expect(keys.events.slice(0, 3).map((e) => e.note.tone.role)).toEqual(['R', '4', '5']);
  });
});
