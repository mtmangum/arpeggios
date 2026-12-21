/** Instrument-independent music theory. Must not import from outside src/theory. */

export type Mode = 'major' | 'minor';
export type Triad = 'major' | 'minor' | 'diminished';
export type Seventh = 'major7' | 'minor7' | 'dominant7' | 'halfDiminished' | 'diminished7';
export type Ninth =
  'major9' | 'minor9' | 'dominant9' | 'minor7flat9' | 'halfDiminishedFlat9' | 'dominant7flat9';
/** A suspended chord: the third replaced by a major 2nd or a perfect 4th, over a perfect 5th. */
export type Sus = 'sus2' | 'sus4';
export type Quality = Triad | Seventh | Ninth | Sus;
export type Extension = 'triads' | 'sevenths' | 'ninths' | Sus;
const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const naturals = [0, 2, 4, 5, 7, 9, 11];
const modulo = (value: number) => ((value % 12) + 12) % 12;

/** Immutable, spelled pitch class; enharmonic names remain distinct. */
export class Note {
  readonly pitchClass: number;
  constructor(readonly name: string) {
    const match = /^([A-G])(♯|♭|𝄪|𝄫)?$/u.exec(name);
    if (!match) throw new Error(`Invalid note: ${name}`);
    const offsets: Record<string, number> = { '♯': 1, '♭': -1, '𝄪': 2, '𝄫': -2 };
    this.pitchClass = modulo(naturals[letters.indexOf(match[1])] + (offsets[match[2]] ?? 0));
  }
  interval(letterSteps: number, semitones: number): Note {
    const letter = letters[(letters.indexOf(this.name[0]) + letterSteps) % 7];
    const delta = modulo(this.pitchClass + semitones - new Note(letter).pitchClass);
    const accidentals: Record<number, string> = { 0: '', 1: '♯', 2: '𝄪', 10: '𝄫', 11: '♭' };
    if (!(delta in accidentals)) throw new Error('Unsupported interval spelling');
    return new Note(letter + accidentals[delta]);
  }
}

/** Each chord tone as [letter steps above the root, semitones above the root]. */
const chordShapes: Record<
  Quality,
  { suffix: string; tones: readonly (readonly [number, number])[] }
> = {
  major: {
    suffix: '',
    tones: [
      [0, 0],
      [2, 4],
      [4, 7],
    ],
  },
  minor: {
    suffix: 'm',
    tones: [
      [0, 0],
      [2, 3],
      [4, 7],
    ],
  },
  diminished: {
    suffix: 'dim',
    tones: [
      [0, 0],
      [2, 3],
      [4, 6],
    ],
  },
  sus2: {
    suffix: 'sus2',
    tones: [
      [0, 0],
      [1, 2],
      [4, 7],
    ],
  },
  sus4: {
    suffix: 'sus4',
    tones: [
      [0, 0],
      [3, 5],
      [4, 7],
    ],
  },
  major7: {
    suffix: 'maj7',
    tones: [
      [0, 0],
      [2, 4],
      [4, 7],
      [6, 11],
    ],
  },
  minor7: {
    suffix: 'm7',
    tones: [
      [0, 0],
      [2, 3],
      [4, 7],
      [6, 10],
    ],
  },
  dominant7: {
    suffix: '7',
    tones: [
      [0, 0],
      [2, 4],
      [4, 7],
      [6, 10],
    ],
  },
  halfDiminished: {
    suffix: 'm7♭5',
    tones: [
      [0, 0],
      [2, 3],
      [4, 6],
      [6, 10],
    ],
  },
  diminished7: {
    suffix: 'dim7',
    tones: [
      [0, 0],
      [2, 3],
      [4, 6],
      [6, 9],
    ],
  },
  major9: {
    suffix: 'maj9',
    tones: [
      [0, 0],
      [2, 4],
      [4, 7],
      [6, 11],
      [8, 14],
    ],
  },
  minor9: {
    suffix: 'm9',
    tones: [
      [0, 0],
      [2, 3],
      [4, 7],
      [6, 10],
      [8, 14],
    ],
  },
  dominant9: {
    suffix: '9',
    tones: [
      [0, 0],
      [2, 4],
      [4, 7],
      [6, 10],
      [8, 14],
    ],
  },
  minor7flat9: {
    suffix: 'm7♭9',
    tones: [
      [0, 0],
      [2, 3],
      [4, 7],
      [6, 10],
      [8, 13],
    ],
  },
  halfDiminishedFlat9: {
    suffix: 'm7♭5♭9',
    tones: [
      [0, 0],
      [2, 3],
      [4, 6],
      [6, 10],
      [8, 13],
    ],
  },
  dominant7flat9: {
    suffix: '7♭9',
    tones: [
      [0, 0],
      [2, 4],
      [4, 7],
      [6, 10],
      [8, 13],
    ],
  },
};

export class Chord {
  constructor(
    readonly root: Note,
    readonly quality: Quality,
    readonly degree: string,
  ) {}
  get name(): string {
    return this.root.name + chordShapes[this.quality].suffix;
  }
  get notes(): readonly Note[] {
    return chordShapes[this.quality].tones.map(([steps, semitones]) =>
      steps === 0 ? this.root : this.root.interval(steps, semitones),
    );
  }
  /**
   * Each tone's place above the root, as a number: 1 for the root, then 2, 3, 4, 5, 7 or 9. A
   * triad is 1, 3, 5; a sus4 is 1, 4, 5.
   */
  get intervals(): readonly number[] {
    return chordShapes[this.quality].tones.map(([steps]) => steps + 1);
  }
  get isSus(): boolean {
    return this.quality === 'sus2' || this.quality === 'sus4';
  }
  /** True for a seventh chord, and for a ninth chord, which has the seventh too. */
  get isSeventh(): boolean {
    return chordShapes[this.quality].tones.length >= 4;
  }
  get isNinth(): boolean {
    return chordShapes[this.quality].tones.length === 5;
  }
}

const majorRoots = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F'];
const majorIntervals = [0, 2, 4, 5, 7, 9, 11];
const minorIntervals = [0, 2, 3, 5, 7, 8, 10];
const qualities: Record<Mode, Quality[]> = {
  major: ['major', 'minor', 'minor', 'major', 'major', 'minor', 'diminished'],
  minor: ['minor', 'diminished', 'major', 'minor', 'minor', 'major', 'major'],
};
const seventhQualities: Record<Mode, Seventh[]> = {
  major: ['major7', 'minor7', 'minor7', 'major7', 'dominant7', 'minor7', 'halfDiminished'],
  minor: ['minor7', 'halfDiminished', 'major7', 'minor7', 'minor7', 'major7', 'dominant7'],
};
/**
 * The diatonic ninth chords, a third above the sevenths. Where the scale puts the ninth a half
 * step over the root (the chords on iii and vii in major, ii and v in natural minor) the chord
 * carries a ♭9.
 */
const ninthQualities: Record<Mode, Ninth[]> = {
  major: [
    'major9',
    'minor9',
    'minor7flat9',
    'major9',
    'dominant9',
    'minor9',
    'halfDiminishedFlat9',
  ],
  minor: [
    'minor9',
    'halfDiminishedFlat9',
    'major9',
    'minor9',
    'minor7flat9',
    'major9',
    'dominant9',
  ],
};
const ninthDegrees: Record<Mode, string[]> = {
  major: ['Imaj9', 'ii9', 'iii7♭9', 'IVmaj9', 'V9', 'vi9', 'viiø7♭9'],
  minor: ['i9', 'iiø7♭9', 'IIImaj9', 'iv9', 'v7♭9', 'VImaj9', 'VII9'],
};
const seventhDegrees: Record<Mode, string[]> = {
  major: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'],
  minor: ['i7', 'iiø7', 'IIImaj7', 'iv7', 'v7', 'VImaj7', 'VII7'],
};
const degrees: Record<Mode, string[]> = {
  major: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
  minor: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
};

export class MusicalKey {
  static readonly count = majorRoots.length;
  readonly root: Note;
  constructor(
    readonly index: number,
    readonly mode: Mode,
  ) {
    if (!Number.isInteger(index) || index < 0 || index >= MusicalKey.count)
      throw new Error('Invalid key index');
    const majorRoot = new Note(majorRoots[index]);
    this.root = mode === 'major' ? majorRoot : majorRoot.interval(5, 9);
  }
  get name(): string {
    return `${this.root.name} ${this.mode === 'major' ? 'major' : 'natural minor'}`;
  }
  get label(): string {
    return this.root.name + (this.mode === 'minor' ? 'm' : '');
  }
  get chords(): readonly Chord[] {
    return this.diatonic(qualities[this.mode], degrees[this.mode]);
  }
  /** The seven diatonic seventh chords, built by stacking thirds within the scale. */
  get seventhChords(): readonly Chord[] {
    return this.diatonic(seventhQualities[this.mode], seventhDegrees[this.mode]);
  }
  /** The seven diatonic ninth chords. */
  get ninthChords(): readonly Chord[] {
    return this.diatonic(ninthQualities[this.mode], ninthDegrees[this.mode]);
  }
  /**
   * The sus chords the key really has: on each degree, a sus2 if the scale's next note is a
   * major 2nd above and its fifth is perfect, and a sus4 if its fourth is perfect and its fifth
   * is too. The sus2 chords first, then the sus4s, each in degree order. Every major and natural
   * minor key has five of each (they are rotations of the same scale): in C major, C, D, F, G and
   * A take a sus2 and C, D, E, G and A a sus4.
   */
  get susChords(): readonly Chord[] {
    return [...this.susChordsOf('sus2'), ...this.susChordsOf('sus4')];
  }
  /** The key's sus chords of one kind, in degree order: five in every key. */
  susChordsOf(kind: Sus): readonly Chord[] {
    const result: Chord[] = [];
    for (let degree = 0; degree < 7; degree++) {
      const chord = this.susOn(degree, kind);
      if (chord) result.push(chord);
    }
    return result;
  }
  /** The sus chord of a kind on a degree (0 for the tonic), if the key has it. */
  susOn(degree: number, kind: Sus): Chord | undefined {
    const steps = this.mode === 'major' ? majorIntervals : minorIntervals;
    const above = (by: number) => (steps[(degree + by) % 7] - steps[degree] + 12) % 12;
    const fits = above(4) === 7 && (kind === 'sus2' ? above(1) === 2 : above(3) === 5);
    if (!fits) return undefined;
    const root = this.root.interval(degree, steps[degree]);
    const numeral = degrees[this.mode][degree].replace('°', '');
    return new Chord(root, kind, numeral + kind);
  }
  /**
   * The chords of the chosen kind: the seven diatonic triads, sevenths or ninths, or the key's
   * five sus2 or five sus4 chords.
   */
  chordsFor(extension: Extension): readonly Chord[] {
    if (extension === 'sus2' || extension === 'sus4') return this.susChordsOf(extension);
    if (extension === 'ninths') return this.ninthChords;
    return extension === 'sevenths' ? this.seventhChords : this.chords;
  }
  private diatonic(chordQualities: readonly Quality[], chordDegrees: readonly string[]) {
    return (this.mode === 'major' ? majorIntervals : minorIntervals).map(
      (interval, i) =>
        new Chord(this.root.interval(i, interval), chordQualities[i], chordDegrees[i]),
    );
  }
}

interface ProgressionDefinition {
  label: string;
  style: string;
  degrees: readonly number[];
  harmonicDominant?: boolean;
}

const progressionDefinitions: Record<Mode, readonly ProgressionDefinition[]> = {
  major: [
    { label: 'I – IV – V', style: 'Blues / rock', degrees: [0, 3, 4] },
    { label: 'I – V – vi – IV', style: 'Pop / rock', degrees: [0, 4, 5, 3] },
    { label: 'ii – V – I', style: 'Jazz / pop', degrees: [1, 4, 0] },
    { label: 'I – vi – IV – V', style: 'Classic pop', degrees: [0, 5, 3, 4] },
    { label: 'vi – IV – I – V', style: 'Alternative rock', degrees: [5, 3, 0, 4] },
  ],
  minor: [
    { label: 'i – VI – III – VII', style: 'Rock / alternative', degrees: [0, 5, 2, 6] },
    { label: 'i – iv – v', style: 'Natural minor', degrees: [0, 3, 4] },
    { label: 'i – VII – VI – VII', style: 'Rock', degrees: [0, 6, 5, 6] },
    {
      label: 'i – iv – V',
      style: 'Harmonic minor · raised seventh',
      degrees: [0, 3, 4],
      harmonicDominant: true,
    },
    {
      label: 'i – VII – VI – V',
      style: 'Andalusian cadence',
      degrees: [0, 6, 5, 4],
      harmonicDominant: true,
    },
  ],
};

export class Progression {
  constructor(
    readonly id: string,
    readonly label: string,
    readonly style: string,
    readonly chords: readonly Chord[],
  ) {}
  static forKey(key: MusicalKey, extension: Extension = 'triads'): Progression[] {
    if (extension === 'sus2' || extension === 'sus4') return Progression.susForKey(key, extension);
    const chords = key.chordsFor(extension);
    // The raised seventh of harmonic minor turns the v into a major chord: a plain V, a V7, or
    // a V7♭9 (the ninth stays the natural minor's own sixth degree).
    const dominant: Record<Exclude<Extension, Sus>, [Quality, string]> = {
      triads: ['major', 'V'],
      sevenths: ['dominant7', 'V7'],
      ninths: ['dominant7flat9', 'V7♭9'],
    };
    return progressionDefinitions[key.mode].map((definition, index) => {
      const sequence = definition.degrees.map((degree) => {
        const chord = chords[degree];
        if (!definition.harmonicDominant || degree !== 4) return chord;
        return new Chord(chord.root, ...dominant[extension]);
      });
      const label =
        extension === 'triads'
          ? definition.label
          : sequence.map((chord) => chord.degree).join(' – ');
      return new Progression(`progression-${index}`, label, definition.style, sequence);
    });
  }

  /**
   * The same progressions held as sus chords of one kind: each chord is suspended where the key
   * has that sus chord on its degree, and otherwise stays the plain triad (in C major the IV has
   * no sus4, since B♭ is not in the key). The raised dominant of harmonic minor has no third left
   * to raise, so it is the v's sus chord; where there is none it is the major V, as with triads.
   */
  private static susForKey(key: MusicalKey, kind: Sus): Progression[] {
    const triads = key.chords;
    return progressionDefinitions[key.mode].map((definition, index) => {
      const sequence = definition.degrees.map((degree) => {
        const sus = key.susOn(degree, kind);
        if (sus) return sus;
        const triad = triads[degree];
        return definition.harmonicDominant && degree === 4
          ? new Chord(triad.root, 'major', 'V')
          : triad;
      });
      const label = sequence.map((chord) => chord.degree).join(' – ');
      return new Progression(`progression-${index}`, label, definition.style, sequence);
    });
  }
}
