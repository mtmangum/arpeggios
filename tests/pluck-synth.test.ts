import { describe, expect, it } from 'vitest';
import { midiToFrequency, renderPluck } from '../src/services';

const sampleRate = 44100;

/** Pitch from the strongest autocorrelation peak, refined to a fraction of a sample. */
function estimateFrequency(samples: Float32Array, midi: number): number {
  const start = 2000;
  const window = 6000;
  const expected = sampleRate / midiToFrequency(midi);
  const correlate = (lag: number) => {
    let sum = 0;
    for (let i = start; i < start + window; i++) sum += samples[i] * samples[i + lag];
    return sum;
  };
  const low = Math.floor(expected * 0.7);
  const high = Math.ceil(expected * 1.3);
  let best = low;
  for (let lag = low; lag <= high; lag++) if (correlate(lag) > correlate(best)) best = lag;
  const [a, b, c] = [correlate(best - 1), correlate(best), correlate(best + 1)];
  const lag = best + (0.5 * (a - c)) / (a - 2 * b + c);
  return sampleRate / lag;
}

describe('pluck synth', () => {
  it('converts MIDI numbers to frequencies', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440);
    expect(midiToFrequency(40)).toBeCloseTo(82.41, 1); // low E
    expect(midiToFrequency(64)).toBeCloseTo(329.63, 1); // high E open
  });

  it('is in tune across the guitar range, to within 8 cents', () => {
    for (let midi = 40; midi <= 88; midi++) {
      const heard = estimateFrequency(renderPluck(midi, sampleRate), midi);
      const cents = 1200 * Math.log2(heard / midiToFrequency(midi));
      expect(Math.abs(cents), `midi ${midi}: ${cents.toFixed(1)} cents`).toBeLessThan(8);
    }
  });

  it('decays, stays within range, and ends silent', () => {
    const samples = renderPluck(52, sampleRate);
    const peak = (from: number, to: number) =>
      samples.slice(from, to).reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(peak(0, 4000)).toBeGreaterThan(0.2);
    expect(peak(0, samples.length)).toBeLessThanOrEqual(1);
    expect(peak(sampleRate, sampleRate + 4000)).toBeLessThan(peak(0, 4000));
    expect(Math.abs(samples[samples.length - 1])).toBe(0);
    expect(samples.every(Number.isFinite)).toBe(true);
  });

  it('dulls high notes faster than low ones, as a real string does', () => {
    const energy = (samples: Float32Array, from: number) =>
      samples.slice(from, from + 4000).reduce((sum, v) => sum + v * v, 0);
    const lowRatio = (m: number) => {
      const s = renderPluck(m, sampleRate);
      return energy(s, sampleRate * 1.5) / energy(s, 0);
    };
    expect(lowRatio(84)).toBeLessThan(lowRatio(45));
  });

  it('renders the same samples every time, and the requested length', () => {
    const a = renderPluck(60, sampleRate, { seconds: 1 });
    expect(a).toHaveLength(sampleRate);
    expect(renderPluck(60, sampleRate, { seconds: 1 })).toEqual(a);
    expect(renderPluck(61, sampleRate, { seconds: 1 })).not.toEqual(a);
  });
});
