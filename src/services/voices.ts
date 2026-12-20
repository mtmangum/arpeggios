import type { Instrument } from '../domain';
import { fullDrawbars, type OrganOptions } from './organSynth';
import { keyedSynth, type SynthOptions } from './synthVoice';
import type { PianoOptions } from './pianoSynth';
import type { SampleSetId } from './sampleBank';
import type { PluckOptions } from './pluckSynth';

/**
 * A guitar sound: how the string is plucked, then how hard it is pushed through an amp. Plain
 * data, so the engine and the tests can both read it without any audio running.
 */
export interface GuitarVoice {
  readonly id: string;
  readonly label: string;
  /** How the string is rendered: how long it rings and how bright the pick attack is. */
  readonly pluck: PluckOptions;
  /** Amp gain ahead of the distortion curve. 0 skips the amp entirely (a clean sound). */
  readonly drive: number;
  /** Cutoff in Hz of the speaker low-pass that tames the fizz after the distortion. */
  readonly cutoff: number;
  /** Gain after the amp, since a hard-driven signal is much louder than a clean one. */
  readonly level: number;
  /**
   * Recorded notes of this sound (FluidR3's electric guitars), already played through their own
   * amp, so they skip the app's: the drive, cutoff and level above are for the synthesised pluck
   * that stands in until they load.
   */
  readonly samples: SampleSetId;
  /** Gain for the recordings, which are much quieter than the synth. */
  readonly recordedLevel: number;
  /**
   * Whether a recorded note is damped at the end of its length, as a player mutes the string
   * before the next note. A driven guitar needs it: left to ring, every note of a pattern piles
   * up under the distortion into a mush. A clean one rings on.
   */
  readonly damped: boolean;
}

export const guitarVoices: readonly GuitarVoice[] = [
  {
    id: 'clean',
    label: 'Clean',
    pluck: {},
    drive: 0,
    cutoff: 20000,
    level: 1,
    samples: 'guitar-clean',
    recordedLevel: 4,
    damped: false,
  },
  {
    // Palm muting: the string is damped almost at once and the pick sounds duller.
    id: 'muted',
    label: 'Muted',
    pluck: { seconds: 0.9, ringSeconds: 0.45, brightness: 0.3 },
    drive: 0,
    cutoff: 20000,
    level: 1,
    samples: 'guitar-muted',
    recordedLevel: 4.5,
    damped: false,
  },
  {
    id: 'overdrive',
    label: 'Overdrive',
    pluck: { ringSeconds: 8 },
    drive: 4,
    cutoff: 5000,
    level: 0.7,
    samples: 'guitar-overdrive',
    recordedLevel: 2,
    damped: true,
  },
  {
    id: 'distortion',
    label: 'Distortion',
    pluck: { ringSeconds: 10, brightness: 0.7 },
    drive: 18,
    cutoff: 3800,
    level: 0.45,
    samples: 'guitar-distortion',
    recordedLevel: 1.8,
    damped: true,
  },
];

export const defaultVoice: GuitarVoice = guitarVoices[0];

export const voiceById = (id: string): GuitarVoice =>
  guitarVoices.find((voice) => voice.id === id) ?? defaultVoice;

/**
 * A piano sound: recorded notes (`samples`, the Salamander Grand), with the `renderPiano`
 * synth as a stand-in until they have loaded or if they cannot. A piano note is struck and rings
 * on, but not for ever: after `ringSeconds` the damper falls, as if the pedal were let up.
 */
export interface PianoVoice {
  readonly id: string;
  readonly label: string;
  readonly piano: PianoOptions;
  readonly samples: SampleSetId;
  readonly ringSeconds: number;
  readonly drive: number;
  readonly cutoff: number;
  readonly level: number;
}

export const pianoVoices: readonly PianoVoice[] = [
  {
    id: 'grand',
    label: 'Grand',
    piano: {},
    samples: 'piano',
    ringSeconds: 3.5,
    drive: 0,
    cutoff: 20000,
    level: 1,
  },
];

export const defaultPianoVoice: PianoVoice = pianoVoices[0];

/**
 * An organ sound: recorded drawbar-organ notes (`samples`), with the `renderOrgan` synth as a
 * stand-in until they have loaded. Unlike a piano it holds for as long as the key does, so the
 * engine stops each note at its length.
 */
export interface OrganVoice {
  readonly id: string;
  readonly label: string;
  readonly organ: OrganOptions;
  readonly samples: SampleSetId;
  readonly drive: number;
  readonly cutoff: number;
  readonly level: number;
}

export const organVoices: readonly OrganVoice[] = [
  {
    id: 'organ',
    label: 'Organ',
    organ: { drawbars: fullDrawbars },
    samples: 'organ',
    drive: 0,
    cutoff: 20000,
    // The recordings are quieter than the piano's. Matched to it by RMS (1.6), then raised by
    // ear.
    level: 2.4,
  },
];

/**
 * An electronic sound: detuned square-and-saw oscillators through a sweeping resonant filter
 * (`renderSynth`), rendered rather than recorded. Held for as long as the note, then faded over
 * `releaseSeconds`.
 */
export interface SynthVoice {
  readonly id: string;
  readonly label: string;
  readonly synth: SynthOptions;
  readonly releaseSeconds: number;
  readonly drive: number;
  readonly cutoff: number;
  readonly level: number;
}

export const synthVoices: readonly SynthVoice[] = [
  {
    id: 'synth',
    label: 'Synth',
    synth: keyedSynth,
    // Long enough that each note blurs into the next, where a guitar string is damped.
    releaseSeconds: 0.35,
    drive: 0,
    cutoff: 20000,
    level: 0.8,
  },
];

/** The keyboard's sounds: piano, organ, then synth. */
export const keyboardVoices: readonly (PianoVoice | OrganVoice | SynthVoice)[] = [
  ...pianoVoices,
  ...organVoices,
  ...synthVoices,
];

/** The recordings a sound plays, if it uses any. */
export const samplesOf = (voice: Voice): SampleSetId | undefined =>
  'samples' in voice ? voice.samples : undefined;

/** Any sound, guitar or keyboard. */
export type Voice = GuitarVoice | PianoVoice | OrganVoice | SynthVoice;

export const isGuitarVoice = (voice: Voice): voice is GuitarVoice => 'pluck' in voice;
export const isPianoVoice = (voice: Voice): voice is PianoVoice => 'piano' in voice;
export const isOrganVoice = (voice: Voice): voice is OrganVoice => 'organ' in voice;
export const isSynthVoice = (voice: Voice): voice is SynthVoice => 'synth' in voice;

export const instrumentOf = (voice: Voice): Instrument =>
  isPianoVoice(voice) || isOrganVoice(voice) || isSynthVoice(voice) ? 'keyboard' : 'guitar';

/** The sounds an instrument offers, and the one it starts with. */
export const voicesFor = (instrument: Instrument): readonly Voice[] =>
  instrument === 'keyboard' ? keyboardVoices : guitarVoices;
export const defaultVoiceFor = (instrument: Instrument): Voice =>
  instrument === 'keyboard' ? defaultPianoVoice : defaultVoice;

/** A guitar or keyboard sound by id; an unknown id is the clean guitar. */
export const soundById = (id: string): Voice =>
  [...guitarVoices, ...keyboardVoices].find((voice) => voice.id === id) ?? defaultVoice;

/**
 * The transfer curve of an amp: tanh bends loud peaks smoothly into a ceiling, so more drive
 * flattens more of the wave, which adds the odd harmonics heard as crunch. Scaled so the curve
 * still reaches exactly ±1 at its ends, however hard it is driven.
 */
export function distortionCurve(drive: number, points = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  const ceiling = Math.tanh(drive);
  for (let i = 0; i < points; i++) {
    const x = (2 * i) / (points - 1) - 1;
    curve[i] = Math.tanh(drive * x) / ceiling;
  }
  return curve;
}
