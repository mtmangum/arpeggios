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
