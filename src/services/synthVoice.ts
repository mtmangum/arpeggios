import { midiToFrequency } from './pluckSynth';

/**
 * An analog-style synth note, rendered to samples: a few slightly detuned sawtooth oscillators
 * (which beat against each other, the classic thick synth sound) through a resonant low-pass
 * filter whose cutoff sweeps from one setting to another after the attack. Like an organ it holds for as long as the
 * key does, so the engine stops it at the note's length with the voice's release; this only has
 * to be long enough for the longest note. Pure, for testing.
 */
export interface SynthOptions {
  /** Seconds of sound to render; the note is cut to its length long before that. */
  seconds?: number;
  /** Detune of each oscillator in cents; one sawtooth per entry. */
  detune?: readonly number[];
  /** Level of a sine an octave below, for weight. */
  sub?: number;
  /**
   * How much of each oscillator is a square wave rather than a sawtooth, 0–1: hollower and
   * buzzier, the sound most unlike a string.
   */
  square?: number;
  /** Seconds to fade in. */
  attack?: number;
  /** Seconds for the level to fall from the attack peak to `sustain`. */
  decay?: number;
  /** Level held while the key is down, 0–1 of the peak. */
  sustain?: number;
  /** Filter cutoff as a multiple of the note's frequency, at the start of the note… */
  cutoffFrom?: number;
  /** …and where it settles, after `sweep` seconds. */
  cutoffTo?: number;
  sweep?: number;
  /** Filter resonance (Q). */
  resonance?: number;
  /** Depth of a slow wobble in the cutoff, as a fraction, to keep a held note moving. */
  wobble?: number;
  /** Depth of a pitch vibrato (about 5.5 Hz), as a fraction of the frequency. */
  vibrato?: number;
}

/**
 * A keyed analog synth, made for notes as short as a pattern's: bright and buzzy from the very
 * first moment (a square-and-saw stack with the filter already open), with a pitch vibrato and
 * no decay at all. A plucked string does the opposite on every count: it starts bright and goes
 * dull, holds a steady pitch, and dies away.
 */
export const keyedSynth: SynthOptions = {
  seconds: 5,
  detune: [-12, 0, 12],
  sub: 0.35,
  square: 0.75,
  attack: 0.01,
  decay: 0.2,
  sustain: 1,
  cutoffFrom: 6,
  cutoffTo: 6,
  sweep: 0.3,
  resonance: 1.5,
  wobble: 0,
  vibrato: 0.006,
};

/** A naive sawtooth with its jump smoothed (PolyBLEP), so high notes do not alias into grit. */
function polyBlep(t: number, step: number): number {
  if (t < step) {
    const x = t / step;
    return x + x - x * x - 1;
  }
  if (t > 1 - step) {
    const x = (t - 1) / step;
    return x * x + x + x + 1;
  }
  return 0;
}

export function renderSynth(
  midi: number,
  sampleRate: number,
  {
    seconds = 5,
    detune = [0],
    sub = 0,
    square = 0,
    attack = 0.004,
    decay = 0.3,
    sustain = 1,
    cutoffFrom = 4,
    cutoffTo = 4,
    sweep = 0.3,
    resonance = 0.7,
    wobble = 0,
    vibrato = 0,
  }: SynthOptions = {},
): Float32Array<ArrayBuffer> {
  const length = Math.floor(seconds * sampleRate);
  const out = new Float32Array(length);
  const fundamental = midiToFrequency(midi);
  const steps = detune.map((cents) => (fundamental * 2 ** (cents / 1200)) / sampleRate);
  // Spread the starting phases so the oscillators do not all jump together on the first cycle.
  const phases = detune.map((_, i) => (i * 0.37) % 1);
  let subPhase = 0;
  const subStep = (2 * Math.PI * fundamental) / 2 / sampleRate;
  // A state-variable low-pass (topology-preserving), stable when its cutoff moves every sample.
  let ic1 = 0;
  let ic2 = 0;
  const k = 1 / Math.max(0.5, resonance);
  const nyquistSafe = 0.45 * sampleRate;
  const lfo = (2 * Math.PI * 0.4) / sampleRate;
  const attackSamples = Math.max(1, attack * sampleRate);
  const decaySamples = Math.max(1, decay * sampleRate);
  const sweepSamples = Math.max(1, sweep * sampleRate);
  const vibratoStep = (2 * Math.PI * 5.5) / sampleRate;
  for (let i = 0; i < length; i++) {
    const bend = 1 + vibrato * Math.sin(vibratoStep * i);
    let wave = 0;
    for (let o = 0; o < steps.length; o++) {
      const step = steps[o] * bend;
      let t = phases[o];
      const saw = 2 * t - 1 - polyBlep(t, step);
      if (square > 0) {
        // A square is a sawtooth minus the same sawtooth half a cycle later.
        const half = t + 0.5 >= 1 ? t - 0.5 : t + 0.5;
        const late = 2 * half - 1 - polyBlep(half, step);
        wave += (1 - square) * saw + square * (saw - late) * 0.5;
      } else wave += saw;
      t += step;
      if (t >= 1) t -= 1;
      phases[o] = t;
    }
    wave /= Math.sqrt(steps.length);
    wave += sub * Math.sin(subPhase);
    subPhase += subStep * bend;

    const swept = cutoffTo + (cutoffFrom - cutoffTo) * Math.exp((-3 * i) / sweepSamples);
    const moving = swept * (1 + wobble * Math.sin(lfo * i));
    const cutoff = Math.min(nyquistSafe, Math.max(20, fundamental * moving));
    const g = Math.tan((Math.PI * cutoff) / sampleRate);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = wave - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;

    const envelope =
      i < attackSamples
        ? i / attackSamples
        : sustain + (1 - sustain) * Math.exp((-3 * (i - attackSamples)) / decaySamples);
    out[i] = v2 * envelope;
  }
  let loudest = 0;
  for (const sample of out) loudest = Math.max(loudest, Math.abs(sample));
  if (loudest > 0) for (let i = 0; i < length; i++) out[i] *= 0.7 / loudest;
  // Fade the very end, in case a note is held past what was rendered.
  const tail = Math.min(length, Math.floor(0.05 * sampleRate));
  for (let i = 0; i < tail; i++) out[length - 1 - i] *= i / tail;
  return out;
}
