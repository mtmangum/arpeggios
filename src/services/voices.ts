import type { Instrument } from '../domain';
import { fullDrawbars, type OrganOptions } from './organSynth';
import type { PianoOptions } from './pianoSynth';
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
}

export const guitarVoices: readonly GuitarVoice[] = [
  { id: 'clean', label: 'Clean', pluck: {}, drive: 0, cutoff: 20000, level: 1 },
  {
    // Palm muting: the string is damped almost at once and the pick sounds duller.
    id: 'muted',
    label: 'Muted',
    pluck: { seconds: 0.9, ringSeconds: 0.45, brightness: 0.3 },
    drive: 0,
    cutoff: 20000,
    level: 1,
  },
  {
    id: 'overdrive',
    label: 'Overdrive',
    pluck: { ringSeconds: 8 },
    drive: 4,
    cutoff: 5000,
    level: 0.7,
  },
  {
    id: 'distortion',
    label: 'Distortion',
    pluck: { ringSeconds: 10, brightness: 0.7 },
    drive: 18,
    cutoff: 3800,
    level: 0.45,
  },
];

export const defaultVoice: GuitarVoice = guitarVoices[0];

export const voiceById = (id: string): GuitarVoice =>
  guitarVoices.find((voice) => voice.id === id) ?? defaultVoice;

/**
 * A piano sound: how the note is rendered (`renderPiano`). It goes straight to the output, so
 * the amp fields are those of a clean guitar.
 */
export interface PianoVoice {
  readonly id: string;
  readonly label: string;
  readonly piano: PianoOptions;
  readonly drive: number;
  readonly cutoff: number;
  readonly level: number;
}

export const pianoVoices: readonly PianoVoice[] = [
  { id: 'grand', label: 'Grand', piano: {}, drive: 0, cutoff: 20000, level: 1 },
  {
    // A soft felt hammer: fewer, weaker overtones and a shorter ring, for a hushed, round sound.
    id: 'felt',
    label: 'Felt',
    piano: { hardness: 0.2, ringSeconds: 3, seconds: 2.6 },
    drive: 0,
    cutoff: 20000,
    level: 1,
  },
];

export const defaultPianoVoice: PianoVoice = pianoVoices[0];

/**
 * An organ sound (`renderOrgan`). Unlike a piano it holds for as long as the key does, so the
 * engine stops each note at its length.
 */
export interface OrganVoice {
  readonly id: string;
  readonly label: string;
  readonly organ: OrganOptions;
  readonly drive: number;
  readonly cutoff: number;
  readonly level: number;
}

export const organVoices: readonly OrganVoice[] = [
  {
    id: 'organ',
    label: 'Organ',
    organ: { drawbars: fullDrawbars },
    drive: 0,
    cutoff: 20000,
    level: 1,
  },
];

/** The keyboard's sounds, pianos first. */
export const keyboardVoices: readonly (PianoVoice | OrganVoice)[] = [
  ...pianoVoices,
  ...organVoices,
];

/** Any sound, guitar or keyboard. */
export type Voice = GuitarVoice | PianoVoice | OrganVoice;

export const isPianoVoice = (voice: Voice): voice is PianoVoice => 'piano' in voice;
export const isOrganVoice = (voice: Voice): voice is OrganVoice => 'organ' in voice;

export const instrumentOf = (voice: Voice): Instrument =>
  isPianoVoice(voice) || isOrganVoice(voice) ? 'keyboard' : 'guitar';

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
