/**
 * Karplus-Strong plucked string, rendered to samples. A burst of noise circulates in a delay
 * line the length of one pitch period; each pass is averaged with its neighbour and shrunk a
 * little, so high partials die first, like a real string. Pure, so it is testable without audio.
 */

export const midiToFrequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface PluckOptions {
  /** Seconds of sound to render, ending in a short fade so it never clicks. */
  seconds?: number;
  /** Seconds for the string to fall 60 dB, ignoring the loss from the averaging filter. */
  ringSeconds?: number;
  /**
   * How much of the pick's noise burst gets through the softening filter, from 0 (a dull thud)
   * to 1 (raw, harsh noise). The default is a pick on a nylon-steel string.
   */
  brightness?: number;
}

/** Small deterministic generator, so a given note always renders the same samples. */
function noise(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

export function renderPluck(
  midi: number,
  sampleRate: number,
  { seconds = 2.6, ringSeconds = 6, brightness = 0.55 }: PluckOptions = {},
): Float32Array<ArrayBuffer> {
  const length = Math.floor(seconds * sampleRate);
  const out = new Float32Array(length);
  // The averaging step adds half a sample of delay, so the line is half a sample short.
  const delay = sampleRate / midiToFrequency(midi) - 0.5;
  const whole = Math.floor(delay);
  const fraction = delay - whole;
  const decay = 0.001 ** (delay / sampleRate / ringSeconds);

  // Excitation: noise softened by a one-pole low-pass, like a pick on a nylon-steel string.
  const next = noise(midi * 7919 + 1);
  const burst = whole + 2;
  let soft = 0;
  for (let i = 0; i < Math.min(burst, length); i++) {
    soft += brightness * (next() - soft);
    out[i] = soft;
  }
  // Scale the burst so the loudest sample is 0.95; the string only loses energy after that.
  let loudest = 0;
  for (let i = 0; i < Math.min(burst, length); i++) loudest = Math.max(loudest, Math.abs(out[i]));
  for (let i = 0; i < Math.min(burst, length); i++) out[i] *= 0.95 / loudest;
  // Delayed value with the fractional part read by linear interpolation.
  const delayed = (n: number) => (1 - fraction) * out[n - whole] + fraction * out[n - whole - 1];
  for (let n = burst; n < length; n++) out[n] = decay * 0.5 * (delayed(n) + delayed(n - 1));

  const fade = Math.min(length, Math.floor(0.05 * sampleRate));
  for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
  return out;
}
