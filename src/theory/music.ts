/** Instrument-independent music theory. Must not import from outside src/theory. */

export type Mode = 'major' | 'minor';
export type Triad = 'major' | 'minor' | 'diminished';
export type Seventh = 'major7' | 'minor7' | 'dominant7' | 'halfDiminished' | 'diminished7';
export type Quality = Triad | Seventh;
export type Extension = 'triads' | 'sevenths';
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
  get isSeventh(): boolean {
    return chordShapes[this.quality].tones.length === 4;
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
    const sevenths = extension === 'sevenths';
    const chords = sevenths ? key.seventhChords : key.chords;
    return progressionDefinitions[key.mode].map((definition, index) => {
      const sequence = definition.degrees.map((degree) => {
        const chord = chords[degree];
        if (!definition.harmonicDominant || degree !== 4) return chord;
        return new Chord(chord.root, sevenths ? 'dominant7' : 'major', sevenths ? 'V7' : 'V');
      });
      const label = sevenths ? sequence.map((chord) => chord.degree).join(' – ') : definition.label;
      return new Progression(`progression-${index}`, label, definition.style, sequence);
    });
  }
}
