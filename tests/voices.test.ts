import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AudioEngine,
  defaultVoice,
  distortionCurve,
  guitarVoices,
  renderPluck,
  voiceById,
} from '../src/services';

const sampleRate = 44100;
const rms = (samples: Float32Array, from: number, length: number) =>
  Math.sqrt(samples.slice(from, from + length).reduce((sum, v) => sum + v * v, 0) / length);

describe('guitar voices', () => {
  it('start with Clean, which is the original plucked sound, and have unique ids', () => {
    expect(defaultVoice.id).toBe('clean');
    expect(defaultVoice.drive).toBe(0);
    expect(defaultVoice.pluck).toEqual({});
    expect(new Set(guitarVoices.map((v) => v.id)).size).toBe(guitarVoices.length);
    expect(guitarVoices.map((v) => v.id)).toEqual(['clean', 'muted', 'overdrive', 'distortion']);
  });

  it('look voices up by id, falling back to Clean', () => {
    expect(voiceById('distortion').label).toBe('Distortion');
    expect(voiceById('nope')).toBe(defaultVoice);
  });

  it('render finite, bounded, silent-ended samples for every voice across the guitar range', () => {
    for (const voice of guitarVoices) {
      for (const midi of [40, 52, 64, 76, 88]) {
        const samples = renderPluck(midi, sampleRate, voice.pluck);
        expect(samples.every(Number.isFinite), `${voice.id} ${midi}`).toBe(true);
        const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        expect(peak, `${voice.id} ${midi}`).toBeLessThanOrEqual(1);
        expect(Math.abs(samples[samples.length - 1])).toBe(0);
      }
    }
  });

  it('mutes a string much faster than a ringing one', () => {
    const muted = renderPluck(52, sampleRate, voiceById('muted').pluck);
    const clean = renderPluck(52, sampleRate, voiceById('clean').pluck);
    const late = Math.floor(0.7 * sampleRate);
    expect(muted.length).toBeLessThan(clean.length);
    expect(rms(muted, late, 2000) / rms(muted, 0, 2000)).toBeLessThan(
      0.2 * (rms(clean, late, 2000) / rms(clean, 0, 2000)),
    );
  });

  it('makes the attack duller as brightness falls, deterministically', () => {
    const roughness = (samples: Float32Array) => {
      let sum = 0;
      for (let i = 1; i < 400; i++) sum += Math.abs(samples[i] - samples[i - 1]);
      return sum;
    };
    const dull = renderPluck(40, sampleRate, { brightness: 0.2 });
    const bright = renderPluck(40, sampleRate, { brightness: 0.9 });
    expect(roughness(dull)).toBeLessThan(roughness(bright));
    expect(renderPluck(40, sampleRate, { brightness: 0.2 })).toEqual(dull);
  });
});

describe('distortionCurve', () => {
  it('is bounded, odd-symmetric, never falls, and reaches ±1 at its ends', () => {
    for (const drive of [1, 4, 18]) {
      const curve = distortionCurve(drive, 513);
      expect(curve[0]).toBeCloseTo(-1, 6);
      expect(curve[512]).toBeCloseTo(1, 6);
      expect(curve[256]).toBeCloseTo(0, 6);
      for (let i = 0; i < curve.length; i++) {
        expect(Math.abs(curve[i])).toBeLessThanOrEqual(1);
        expect(curve[i] + curve[512 - i]).toBeCloseTo(0, 6);
        if (i > 0) expect(curve[i]).toBeGreaterThanOrEqual(curve[i - 1]);
      }
      expect(curve[300]).toBeGreaterThan(curve[256]); // it does rise through the middle
    }
  });

  it('flattens quiet-to-loud differences more as drive rises', () => {
    const at = (drive: number, x: number) => {
      const curve = distortionCurve(drive, 1025);
      return curve[Math.round(((x + 1) / 2) * 1024)];
    };
    expect(at(18, 0.3)).toBeGreaterThan(at(4, 0.3));
    expect(at(4, 0.3)).toBeGreaterThan(at(1, 0.3));
  });
});

function installFakeContext() {
  const nodes: Record<string, any[]> = Object.fromEntries(
    ['destination', 'compressor', 'buffer', 'source', 'gain', 'shaper', 'filter', 'delay'].map(
      (k) => [k, []],
    ),
  );
  const track = (kind: string, node: any) => {
    nodes[kind].push(node);
    return node;
  };
  const base = () => ({ connect: vi.fn((next: unknown) => next), disconnect: vi.fn() });
  const param = () => ({
    value: 0,
    cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  });
  class FakeAudioContext {
    state = 'running';
    currentTime = 5;
    sampleRate = 8000;
    destination = track('destination', base());
    close = vi.fn().mockResolvedValue(undefined);
    resume = vi.fn().mockResolvedValue(undefined);
    createDynamicsCompressor = () =>
      track('compressor', {
        ...base(),
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
      });
    createBuffer = (_c: number, length: number) =>
      track('buffer', { length, copyToChannel: vi.fn() });
    createBufferSource = () =>
      track('source', { ...base(), buffer: null, start: vi.fn(), stop: vi.fn(), onended: null });
    createGain = () => track('gain', { ...base(), gain: param() });
    createDelay = () => track('delay', { ...base(), delayTime: param() });
    createAnalyser = () => ({ ...base(), fftSize: 0, getFloatTimeDomainData: vi.fn() });
    createWaveShaper = () => track('shaper', { ...base(), curve: null, oversample: 'none' });
    createBiquadFilter = () => track('filter', { ...base(), type: '', frequency: param() });
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return nodes;
}

describe('AudioEngine voices', () => {
  let nodes: ReturnType<typeof installFakeContext>;
  beforeEach(() => {
    nodes = installFakeContext();
  });
  afterEach(() => vi.unstubAllGlobals());

  async function ready() {
    const engine = new AudioEngine();
    await engine.prepare();
    nodes.source.length = 0;
    nodes.buffer.length = 0;
    nodes.gain.length = 0; // the delay bus's nodes come with the context
    nodes.filter.length = 0;
    return engine;
  }

  it('plays Clean straight into the compressor, with no amp', async () => {
    const engine = await ready();
    engine.pluck(60, 6);
    expect(nodes.gain[0].connect).toHaveBeenCalledWith(nodes.compressor[0]);
    expect(nodes.shaper).toHaveLength(0);
  });

  it('plays a driven voice through distortion, then a speaker low-pass, then the compressor', async () => {
    const engine = await ready();
    engine.setVoice(voiceById('distortion'));
    engine.pluck(60, 6);
    const [shaper] = nodes.shaper;
    const [speaker] = nodes.filter;
    const level = nodes.gain[nodes.gain.length - 1];
    expect(nodes.gain[0].connect).toHaveBeenCalledWith(shaper);
    expect(shaper.connect).toHaveBeenCalledWith(speaker);
    expect(speaker.connect).toHaveBeenCalledWith(level);
    expect(level.connect).toHaveBeenCalledWith(nodes.compressor[0]);
    expect(shaper.curve).toEqual(distortionCurve(voiceById('distortion').drive));
    expect(speaker.type).toBe('lowpass');
    expect(speaker.frequency.value).toBe(voiceById('distortion').cutoff);
    expect(level.gain.value).toBe(voiceById('distortion').level);
  });

  it('builds each amp once and shares it between notes', async () => {
    const engine = await ready();
    engine.setVoice(voiceById('overdrive'));
    engine.pluck(60, 6);
    engine.pluck(64, 6.5);
    expect(nodes.shaper).toHaveLength(1);
    expect(nodes.gain[0].connect).toHaveBeenCalledWith(nodes.shaper[0]);
    // gain[1] is the amp's output level, built on the first note
    expect(nodes.gain[2].connect).toHaveBeenCalledWith(nodes.shaper[0]);
  });

  it('changes only the notes plucked after the change, rendering them separately per voice', async () => {
    const engine = await ready();
    engine.pluck(60, 6);
    engine.setVoice(voiceById('muted'));
    engine.pluck(60, 6.5);
    engine.setVoice(voiceById('clean'));
    engine.pluck(60, 7);
    expect(nodes.buffer).toHaveLength(2); // clean and muted; the third note reuses the first
    expect(nodes.source[0].buffer).toBe(nodes.source[2].buffer);
    expect(nodes.source[1].buffer).not.toBe(nodes.source[0].buffer);
    expect(nodes.buffer[1].length).toBeLessThan(nodes.buffer[0].length);
  });

  it('keeps the chosen voice across a restart and rebuilds its amp on the new context', async () => {
    const engine = await ready();
    engine.setVoice(voiceById('overdrive'));
    engine.pluck(60, 6);
    await engine.prepare();
    engine.pluck(60, 6);
    expect(nodes.shaper).toHaveLength(2);
  });
});
