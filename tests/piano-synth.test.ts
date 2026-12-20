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
  isSynthVoice,
  renderSynth,
  keyedSynth,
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
});

describe('keyboard voices', () => {
  it('offer Grand, Organ and Synth, with the instruments kept apart', () => {
    expect(pianoVoices.map((v) => v.id)).toEqual(['grand']);
    expect(keyboardVoices.map((v) => v.id)).toEqual(['grand', 'organ', 'synth']);
    expect(isSynthVoice(soundById('synth'))).toBe(true);
    expect(instrumentOf(soundById('synth'))).toBe('keyboard');
    expect(isSynthVoice(soundById('organ'))).toBe(false);
    expect(defaultVoiceFor('keyboard')).toBe(defaultPianoVoice);
    expect(defaultVoiceFor('guitar')).toBe(defaultVoice);
    expect(voicesFor('keyboard')).toBe(keyboardVoices);
    expect(voicesFor('guitar')).toBe(guitarVoices);
    expect(instrumentOf(soundById('grand'))).toBe('keyboard');
    // Removed in 0.16.0: an old link's sound falls back.
    expect(soundById('felt')).toBe(defaultVoice);
    expect(soundById('pad')).toBe(defaultVoice);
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

describe('renderSynth', () => {
  const sampleRate = 22050;
  const rms = (samples: Float32Array, from: number, to: number) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += samples[i] ** 2;
    return Math.sqrt(sum / (to - from));
  };
  const at = (seconds: number) => Math.floor(seconds * sampleRate);
  /** How much of the signal is high frequency: the mean step between samples against the level. */
  const brightness = (samples: Float32Array, from: number, to: number) => {
    let steps = 0;
    for (let i = from + 1; i < to; i++) steps += Math.abs(samples[i] - samples[i - 1]);
    return steps / (to - from) / rms(samples, from, to);
  };

  it('peaks at 0.7, starts and ends silent, with no runaway filter', () => {
    for (const midi of [36, 60, 96]) {
      const note = renderSynth(midi, sampleRate, keyedSynth);
      let peak = 0;
      for (const s of note) {
        expect(Number.isFinite(s)).toBe(true);
        peak = Math.max(peak, Math.abs(s));
      }
      expect(peak).toBeCloseTo(0.7, 6);
      expect(Math.abs(note[0])).toBeLessThan(0.01);
      expect(Math.abs(note[note.length - 1])).toBeLessThan(0.01);
    }
  });

  it('starts at once, and holds at full level, unlike a string that dies away', () => {
    const synth = renderSynth(60, sampleRate, keyedSynth);
    expect(rms(synth, at(0.02), at(0.07))).toBeGreaterThan(0.5 * rms(synth, at(0.5), at(1)));
    expect(rms(synth, at(3), at(3.5))).toBeGreaterThan(0.85 * rms(synth, at(0.3), at(0.8)));
  });

  it('is as bright a second in as at the start, where a string goes dull', () => {
    const synth = renderSynth(60, sampleRate, keyedSynth);
    expect(brightness(synth, at(1), at(1.5))).toBeGreaterThan(
      0.85 * brightness(synth, at(0.02), at(0.1)),
    );
  });

  it('wavers in pitch (vibrato), where a string holds steady', () => {
    const still = renderSynth(60, sampleRate, { ...keyedSynth, vibrato: 0 });
    const moving = renderSynth(60, sampleRate, keyedSynth);
    let differs = 0;
    for (let i = at(1); i < at(1.2); i++) differs += Math.abs(still[i] - moving[i]);
    expect(differs / at(0.2)).toBeGreaterThan(0.05);
  });
});
