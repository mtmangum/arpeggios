import { midiToFrequency } from './pluckSynth';

/**
 * A drawbar organ note, rendered to samples: steady sines at the organ's footages, with no decay.
 * An organ sounds for as long as the key is held, so the engine stops it at the note's end with
 * a short release; this only has to be long enough for the longest note. Pure, for testing.
 */

/**
 * How far out each drawbar is, 0 to 8, in the usual order: 16′ (an octave below), 8′ (the
 * note), 5⅓′, 4′, 2⅔′, 2′, 1⅗′, 1⅓′ and 1′.
 */
export type Drawbars = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** The harmonic each drawbar sounds, as a multiple of the note's frequency. */
const footages = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8];

export interface OrganOptions {
  /** Seconds of sound to render; the note is cut to its length long before that. */
  seconds?: number;
  drawbars?: Drawbars;
  /** Depth of the slow wobble in pitch, as a fraction of the frequency (a touch of vibrato). */
  vibrato?: number;
}

/** A full, classic registration: 88 8000 000. */
export const fullDrawbars: Drawbars = [8, 8, 8, 0, 0, 0, 0, 0, 0];

export function renderOrgan(
  midi: number,
  sampleRate: number,
  { seconds = 4, drawbars = fullDrawbars, vibrato = 0.002 }: OrganOptions = {},
): Float32Array<ArrayBuffer> {
  const length = Math.floor(seconds * sampleRate);
  const out = new Float32Array(length);
  const fundamental = midiToFrequency(midi);
  // Each step out on a drawbar is about 3 dB.
  const levels = drawbars.map((stop) => (stop > 0 ? 10 ** ((3 * (stop - 8)) / 20) : 0));
  const wobble = (2 * Math.PI * 6) / sampleRate;
  footages.forEach((multiple, bar) => {
    const level = levels[bar];
    const frequency = fundamental * multiple;
    if (level === 0 || frequency >= 0.45 * sampleRate) return;
    let phase = 0;
    for (let i = 0; i < length; i++) {
      phase += ((2 * Math.PI * frequency) / sampleRate) * (1 + vibrato * Math.sin(wobble * i));
      out[i] += level * Math.sin(phase);
    }
  });
  let loudest = 0;
  for (const sample of out) loudest = Math.max(loudest, Math.abs(sample));
  // A few milliseconds of fade-in, the key's contact closing, so the start never clicks.
  const attack = Math.min(length, Math.floor(0.004 * sampleRate));
  for (let i = 0; i < length; i++) out[i] *= (0.7 / (loudest || 1)) * Math.min(1, i / attack);
  const fade = Math.min(length, Math.floor(0.05 * sampleRate));
  for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
  return out;
}
