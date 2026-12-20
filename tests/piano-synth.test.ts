import { describe, expect, it } from 'vitest';
import {
  defaultPianoVoice,
  defaultVoice,
  defaultVoiceFor,
  instrumentOf,
  midiToFrequency,
  pianoVoices,
  renderPiano,
  soundById,
  voicesFor,
  guitarVoices,
  isOrganVoice,
  isPianoVoice,
  keyboardVoices,
  renderOrgan,
} from '../src/services';

const sampleRate = 22050;
/** Energy at one frequency (Goertzel), over the first `length` samples. */
function power(samples: Float32Array, frequency: number, length = 4096): number {
  const w = (2 * Math.PI * frequency) / sampleRate;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < length; i++) {
    const s = samples[i] + 2 * Math.cos(w) * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  return s1 * s1 + s2 * s2 - 2 * Math.cos(w) * s1 * s2;
}
const rms = (samples: Float32Array, from: number, length: number) =>
  Math.sqrt(samples.slice(from, from + length).reduce((sum, v) => sum + v * v, 0) / length);

describe('renderPiano', () => {
  it('is deterministic, finite, starts at silence, peaks at 0.9 and fades out', () => {
    const a = renderPiano(60, sampleRate);
    expect(renderPiano(60, sampleRate)).toEqual(a);
    expect(a).toHaveLength(3 * sampleRate);
    expect(a.every(Number.isFinite)).toBe(true);
    expect(Math.abs(a[0])).toBeLessThan(0.05);
    expect(Math.max(...a.map(Math.abs))).toBeCloseTo(0.9, 5);
    expect(Math.abs(a[a.length - 1])).toBe(0);
  });

  it('sounds at the pitch asked for', () => {
    for (const midi of [43, 60, 76]) {
      const samples = renderPiano(midi, sampleRate);
      const f = midiToFrequency(midi);
      const at = power(samples, f, 8192);
      expect(at, `${midi}`).toBeGreaterThan(5 * power(samples, f * 2 ** (1.5 / 12), 8192));
      expect(at, `${midi}`).toBeGreaterThan(5 * power(samples, f * 2 ** (-1.5 / 12), 8192));
    }
  });

  it('dies away, and a high note sooner than a low one', () => {
    const decay = (midi: number) => {
      const s = renderPiano(midi, sampleRate);
      return rms(s, 2 * sampleRate, 4096) / rms(s, 2048, 4096);
    };
    expect(decay(60)).toBeLessThan(0.6);
    expect(decay(84)).toBeLessThan(decay(48));
  });

  it('is darker with the soft felt hammer than with the grand', () => {
    const brightness = (samples: Float32Array) => {
      let edge = 0;
      let total = 0;
      for (let i = 1; i < 8192; i++) {
        edge += (samples[i] - samples[i - 1]) ** 2;
        total += samples[i] ** 2;
      }
      return edge / total;
    };
    const grand = renderPiano(60, sampleRate, pianoVoices[0].piano);
    const felt = renderPiano(60, sampleRate, pianoVoices[1].piano);
    expect(brightness(felt)).toBeLessThan(0.8 * brightness(grand));
  });
});

describe('keyboard voices', () => {
  it('offer Grand, Felt and Organ, with the instruments kept apart', () => {
    expect(pianoVoices.map((v) => v.id)).toEqual(['grand', 'felt']);
    expect(keyboardVoices.map((v) => v.id)).toEqual(['grand', 'felt', 'organ']);
    expect(defaultVoiceFor('keyboard')).toBe(defaultPianoVoice);
    expect(defaultVoiceFor('guitar')).toBe(defaultVoice);
    expect(voicesFor('keyboard')).toBe(keyboardVoices);
    expect(voicesFor('guitar')).toBe(guitarVoices);
    expect(instrumentOf(soundById('felt'))).toBe('keyboard');
    expect(instrumentOf(soundById('organ'))).toBe('keyboard');
    expect(isOrganVoice(soundById('organ'))).toBe(true);
    expect(isPianoVoice(soundById('organ'))).toBe(false);
    expect(instrumentOf(soundById('distortion'))).toBe('guitar');
    expect(soundById('nope')).toBe(defaultVoice);
    for (const voice of pianoVoices) expect(voice.drive).toBe(0);
  });
});

describe('renderOrgan', () => {
  const sampleRate = 22050;

  it('is the same every time and holds its level instead of decaying', () => {
    const a = renderOrgan(60, sampleRate);
    expect(Array.from(renderOrgan(60, sampleRate))).toEqual(Array.from(a));
    const rms = (from: number, to: number) => {
      let sum = 0;
      for (let i = from; i < to; i++) sum += a[i] ** 2;
      return Math.sqrt(sum / (to - from));
    };
    const early = rms(0.1 * sampleRate, 0.3 * sampleRate);
    const late = rms(2.5 * sampleRate, 2.7 * sampleRate);
    expect(late / early).toBeGreaterThan(0.95);
    expect(late / early).toBeLessThan(1.05);
  });

  it('starts and ends at silence, and peaks at 0.7', () => {
    const a = renderOrgan(57, sampleRate);
    expect(Math.abs(a[0])).toBe(0);
    expect(Math.abs(a[a.length - 1])).toBe(0);
    let peak = 0;
    for (const s of a) peak = Math.max(peak, Math.abs(s));
    expect(peak).toBeCloseTo(0.7, 2);
  });

  it('sounds the note: the 8-foot drawbar alone is a sine at the pitch', () => {
    const a = renderOrgan(69, sampleRate, { drawbars: [0, 8, 0, 0, 0, 0, 0, 0, 0], vibrato: 0 });
    // Count upward zero crossings over one second.
    let crossings = 0;
    for (let i = sampleRate + 1; i < 2 * sampleRate; i++)
      if (a[i - 1] < 0 && a[i] >= 0) crossings++;
    expect(Math.abs(crossings - midiToFrequency(69))).toBeLessThanOrEqual(1);
  });
});
