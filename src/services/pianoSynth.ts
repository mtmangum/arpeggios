import { midiToFrequency } from './pluckSynth';

/**
 * A piano note, rendered to samples by adding up its partials. Each partial is a decaying sine
 * made by rotating a point round a circle a little each sample, which is cheap enough to render
 * a note in a few milliseconds. Pure and deterministic, so it is testable without audio.
 *
 * What makes it sound like a piano rather than an organ: the partials are stretched sharp (a
 * piano's stiff strings), the higher ones die sooner, the hammer's strike point thins some of
 * them out, each note has two strings tuned a hair apart so it shimmers, and the hammer adds a
 * short knock at the start.
 */

export interface PianoOptions {
  /** Seconds of sound to render, ending in a short fade so it never clicks. */
  seconds?: number;
  /**
   * How hard the hammer is, from 0 (soft felt, a round, dark tone) to 1 (bright and ringing). It
   * sets how many overtones there are and how strong they are.
   */
  hardness?: number;
  /** Seconds for middle C's fundamental to fall 60 dB. Lower notes ring longer, higher shorter. */
  ringSeconds?: number;
}

/** Small deterministic generator, so a given note always renders the same samples. */
function noise(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

/** The two strings of a note, tuned about a cent apart. */
const strings = [1 - 0.0006, 1 + 0.0006];

export function renderPiano(
  midi: number,
  sampleRate: number,
  { seconds = 3, hardness = 0.55, ringSeconds = 4 }: PianoOptions = {},
): Float32Array<ArrayBuffer> {
  const length = Math.floor(seconds * sampleRate);
  const out = new Float32Array(length);
  const fundamental = midiToFrequency(midi);
  const octavesFromMiddleC = (midi - 60) / 12;
  // String stiffness: the n-th partial sits at n·f·√(1 + B·n²), sharper the higher the note.
  const stiffness = 0.0004 * 2 ** octavesFromMiddleC;
  const ring = ringSeconds * 2 ** (-octavesFromMiddleC / 2);
  const partials = Math.max(3, Math.round(5 + 9 * hardness));
  // A softer hammer leaves the upper partials weaker.
  const tilt = 1.2 + 1.4 * (1 - hardness);

  for (let n = 1; n <= partials; n++) {
    const frequency = n * fundamental * Math.sqrt(1 + stiffness * n * n);
    if (frequency * strings[1] >= 0.45 * sampleRate) break;
    // Struck an eighth of the way along the string, so partials near the 8th are thin.
    const strike = 0.25 + 0.75 * Math.abs(Math.sin((Math.PI * n) / 8));
    const amplitude = (0.5 * strike) / n ** tilt;
    const decay = 0.001 ** (1 / ((ring / (1 + 0.5 * (n - 1))) * sampleRate));
    for (const detune of strings) {
      const step = (2 * Math.PI * frequency * detune) / sampleRate;
      const c = decay * Math.cos(step);
      const s = decay * Math.sin(step);
      // A point on the unit circle; its height is the sine, starting at 0 so nothing clicks.
      let x = 1;
      let y = 0;
      for (let i = 0; i < length; i++) {
        out[i] += amplitude * y;
        const nextX = x * c - y * s;
        y = x * s + y * c;
        x = nextX;
      }
    }
  }

  // The hammer's knock: a few milliseconds of softened noise, stronger for a harder hammer.
  const next = noise(midi * 104729 + 7);
  const knock = Math.min(length, Math.floor(0.008 * sampleRate));
  let soft = 0;
  for (let i = 0; i < knock; i++) {
    soft += 0.3 * (next() - soft);
    out[i] += 0.06 * hardness * soft * (1 - i / knock);
  }

  let loudest = 0;
  for (const sample of out) loudest = Math.max(loudest, Math.abs(sample));
  if (loudest > 0) for (let i = 0; i < length; i++) out[i] *= 0.9 / loudest;
  const fade = Math.min(length, Math.floor(0.05 * sampleRate));
  for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
  return out;
}
