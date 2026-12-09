import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/services';

function fakeNode() {
  const node = { connect: vi.fn((next: unknown) => next), disconnect: vi.fn() };
  return node;
}

function installFakeAudioContext() {
  const sources: any[] = [];
  const gains: any[] = [];
  const buffers: any[] = [];
  class FakeAudioContext {
    currentTime = 5;
    sampleRate = 8000;
    destination = fakeNode();
    resume = vi.fn().mockResolvedValue(undefined);
    createBuffer = vi.fn((_channels: number, length: number) => {
      const buffer = { length, copyToChannel: vi.fn() };
      buffers.push(buffer);
      return buffer;
    });
    createBufferSource = vi.fn(() => {
      const source = { ...fakeNode(), buffer: null, start: vi.fn(), stop: vi.fn(), onended: null };
      sources.push(source);
      return source;
    });
    createGain = vi.fn(() => {
      const gain = {
        ...fakeNode(),
        gain: {
          value: 1,
          cancelScheduledValues: vi.fn(),
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
      };
      gains.push(gain);
      return gain;
    });
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return { sources, gains, buffers };
}

let fake: ReturnType<typeof installFakeAudioContext>;
beforeEach(() => {
  fake = installFakeAudioContext();
});
afterEach(() => vi.unstubAllGlobals());

describe('AudioEngine', () => {
  it('has no clock until prepared, and refuses to pluck', async () => {
    const engine = new AudioEngine();
    expect(engine.currentTime).toBe(0);
    expect(() => engine.pluck(60, 1)).toThrow('Audio is not ready');
    await engine.prepare();
    expect(engine.currentTime).toBe(5);
  });

  it('starts each note at the requested audio time', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.pluck(60, 5.5);
    engine.pluck(64, 5.75);
    expect(fake.sources.map((s) => s.start.mock.calls[0][0])).toEqual([5.5, 5.75]);
  });

  it('renders each pitch once and reuses it', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.pluck(60, 5.5);
    engine.pluck(60, 6);
    engine.pluck(62, 6.5);
    expect(fake.buffers).toHaveLength(2);
    expect(fake.sources[0].buffer).toBe(fake.sources[1].buffer);
    expect(fake.sources[2].buffer).not.toBe(fake.sources[0].buffer);
  });

  it('fades out and stops every voice, including ones not yet sounding', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.pluck(60, 5.5);
    engine.pluck(64, 9);
    engine.stop();
    for (const source of fake.sources) {
      expect(source.stop).toHaveBeenCalledTimes(1);
      expect(source.stop.mock.calls[0][0]).toBeGreaterThan(5);
      expect(source.stop.mock.calls[0][0]).toBeLessThan(5.1);
    }
    for (const gain of fake.gains) {
      expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
    }
    engine.stop(); // nothing left to stop
    expect(fake.sources[0].stop).toHaveBeenCalledTimes(1);
  });

  it('frees a voice when it ends', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.pluck(60, 5.5);
    const [source] = fake.sources;
    const [gain] = fake.gains;
    source.onended();
    expect(source.disconnect).toHaveBeenCalled();
    expect(gain.disconnect).toHaveBeenCalled();
    engine.stop();
    expect(source.stop).not.toHaveBeenCalled();
  });

  it('stopping before it was ever prepared is harmless', () => {
    expect(() => new AudioEngine().stop()).not.toThrow();
  });
});
