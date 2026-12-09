import { describe, expect, it } from 'vitest';
import { Chord, MusicalKey, Note, Progression } from '../src/theory';

describe('music theory', () => {
  it('spells F sharp major and its diminished chord correctly', () => {
    const key = new MusicalKey(6, 'major');
    expect(key.chords.map((c) => c.root.name)).toEqual(['F♯', 'G♯', 'A♯', 'B', 'C♯', 'D♯', 'E♯']);
    expect(key.chords[6].notes.map((n) => n.name)).toEqual(['E♯', 'G♯', 'B']);
  });
  it('uses a raised seventh for the harmonic minor dominant', () => {
    const progression = Progression.forKey(new MusicalKey(0, 'minor'))[3];
    expect(progression.chords.map((c) => c.name)).toEqual(['Am', 'Dm', 'E']);
    expect(progression.chords[2].notes.map((n) => n.name)).toEqual(['E', 'G♯', 'B']);
  });
  it('spells the Andalusian cadence with a major V in A minor', () => {
    const progression = Progression.forKey(new MusicalKey(0, 'minor'))[4];
    expect(progression.chords.map((c) => c.name)).toEqual(['Am', 'G', 'F', 'E']);
  });
  it('supports double accidentals and rejects invalid notes and keys', () => {
    expect(new Note('F𝄪').pitchClass).toBe(7);
    expect(new Note('B𝄫').pitchClass).toBe(9);
    expect(() => new Note('H')).toThrow();
    expect(() => new MusicalKey(12, 'major')).toThrow();
    expect(new Chord(new Note('B'), 'diminished', 'vii°').notes.map((n) => n.name)).toEqual([
      'B',
      'D',
      'F',
    ]);
  });
});
