import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AudioEngine,
  defaultDivision,
  delayDivisions,
  delaySettings,
  divisionById,
  maxDelaySeconds,
  maxFeedback,
} from '../src/services';

describe('delay settings', () => {
  it('looks divisions up by id, falling back to the dotted eighth', () => {
    expect(new Set(delayDivisions.map((d) => d.id)).size).toBe(delayDivisions.length);
    expect(delayDivisions.every((d) => d.beats > 0)).toBe(true);
    expect(divisionById('quarter').label).toBe('1/4');
    expect(divisionById('nope')).toBe(defaultDivision);
    expect(defaultDivision.id).toBe('dotted-8th');
  });

  it('times the echo as a note value of the tempo', () => {
    expect(delaySettings('quarter', 120, 0.4, 0.3)?.seconds).toBeCloseTo(0.5);
    expect(delaySettings('8th', 120, 0.4, 0.3)?.seconds).toBeCloseTo(0.25);
    expect(delaySettings('dotted-8th', 100, 0.4, 0.3)?.seconds).toBeCloseTo(0.45);
    expect(delaySettings('16th', 100, 0.4, 0.3)?.seconds).toBeCloseTo(0.15);
  });

  it('has no settings when the tempo is unusable', () => {
    expect(delaySettings('8th', 0, 0.4, 0.3)).toBeUndefined();
    expect(delaySettings('8th', Number.NaN, 0.4, 0.3)).toBeUndefined();
  });

  it('keeps every echo inside the delay line and the feedback below runaway', () => {
    for (const division of delayDivisions) {
      for (const bpm of [40, 100, 220]) {
        const settings = delaySettings(division.id, bpm, 5, 5);
        if (!settings) continue;
        expect(settings.seconds).toBeGreaterThan(0);
        expect(settings.seconds).toBeLessThanOrEqual(maxDelaySeconds);
        expect(settings.feedback).toBeLessThanOrEqual(maxFeedback);
        expect(settings.feedback).toBeLessThan(1);
        expect(settings.mix).toBe(1);
      }
    }
    expect(delaySettings('8th', 100, -1, -1)).toMatchObject({ feedback: 0, mix: 0 });
    expect(delaySettings('8th', 100, Number.NaN, Number.NaN)).toMatchObject({
      feedback: 0,
      mix: 0,
    });
  });
});

function installFakeContext() {
  const made: Record<string, any[]> = { gain: [], delay: [], filter: [], compressor: [] };
  const param = () => ({
    value: 0,
    cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  });
  const base = () => ({ connect: vi.fn((next: unknown) => next), disconnect: vi.fn() });
  const destination = base();
  class FakeAudioContext {
    state = 'running';
    currentTime = 5;
    sampleRate = 8000;
    destination = destination;
    close = vi.fn().mockResolvedValue(undefined);
    resume = vi.fn().mockResolvedValue(undefined);
    createDynamicsCompressor = () => {
      const node = {
        ...base(),
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
      };
      made.compressor.push(node);
      return node;
    };
    createBuffer = () => ({ copyToChannel: vi.fn() });
    createBufferSource = () => ({ ...base(), start: vi.fn(), stop: vi.fn() });
    createGain = () => {
      const node = { ...base(), gain: param() };
      made.gain.push(node);
      return node;
    };
    createAnalyser = () => ({ ...base(), fftSize: 0, getFloatTimeDomainData: vi.fn() });
    createDelay = vi.fn((max: number) => {
      const node = { ...base(), maxDelay: max, delayTime: param() };
      made.delay.push(node);
      return node;
    });
    createBiquadFilter = () => {
      const node = { ...base(), type: '', frequency: param() };
      made.filter.push(node);
      return node;
    };
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return { made, destination };
}

describe('AudioEngine delay', () => {
  let fake: ReturnType<typeof installFakeContext>;
  beforeEach(() => {
    fake = installFakeContext();
  });
  afterEach(() => vi.unstubAllGlobals());

  /**
   * The bus's nodes: send, wet, and feedback gains, the delay line, and its tone filter. The
   * first gain is the output trim after the limiter, built with every context.
   */
  const bus = () => {
    const [, send, feedback, wet] = fake.made.gain;
    return { send, feedback, wet, delay: fake.made.delay[0], tone: fake.made.filter[0] };
  };

  it('builds nothing for the echo until a delay is switched on', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    expect(fake.made.delay).toHaveLength(0);
    expect(fake.made.filter).toHaveLength(0);
    expect(fake.made.gain).toHaveLength(1); // only the output trim
    engine.setDelay(undefined); // still nothing to switch off
    expect(fake.made.delay).toHaveLength(0);
    engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 });
    expect(fake.made.delay).toHaveLength(1);
    engine.setDelay({ seconds: 0.2, feedback: 0.5, mix: 0.25 }); // built once, then reused
    expect(fake.made.delay).toHaveLength(1);
  });

  it('taps the compressor into a delay line whose echoes go to the limiter and back round', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 });
    const { send, feedback, wet, delay, tone } = bus();
    const [compressor, limiter] = fake.made.compressor;
    expect(compressor.connect).toHaveBeenCalledWith(limiter);
    expect(compressor.connect).toHaveBeenCalledWith(send);
    expect(send.connect).toHaveBeenCalledWith(delay);
    expect(delay.connect).toHaveBeenCalledWith(wet);
    // The echoes meet the plain sound at the limiter, so together they cannot clip.
    expect(wet.connect).toHaveBeenCalledWith(limiter);
    expect(wet.connect).not.toHaveBeenCalledWith(fake.destination);
    expect(delay.connect).toHaveBeenCalledWith(tone);
    expect(tone.connect).toHaveBeenCalledWith(feedback);
    expect(feedback.connect).toHaveBeenCalledWith(delay);
    expect(tone.type).toBe('lowpass');
    expect(delay.maxDelay).toBeGreaterThanOrEqual(maxDelaySeconds);
  });

  it('winds down when switched off: the send closes over four echoes instead of cutting', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 });
    const { send, feedback, wet } = bus();
    expect(send.gain.value).toBe(1);
    engine.setDelay(undefined);
    // Time is 5 s: the send fades to nothing over four echoes (1.2 s), not at once.
    expect(send.gain.setValueAtTime).toHaveBeenLastCalledWith(1, 5);
    expect(send.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 5 + 1.2);
    expect(send.gain.value).toBe(1); // still open when it is switched off
    // What is already in the delay line is left to repeat and fade by itself.
    expect(feedback.gain.value).toBe(0.5);
    expect(wet.gain.value).toBe(0.25);
  });

  it('winds down over at least 0.4 s and at most 2 s, whatever the echo time', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.setDelay({ seconds: 0.01, feedback: 0.5, mix: 0.25 });
    engine.setDelay(undefined);
    expect(bus().send.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 5.4);
    engine.setDelay({ seconds: 2.5, feedback: 0.5, mix: 0.25 });
    engine.setDelay(undefined);
    expect(bus().send.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 7);
  });

  it('opens the send again at once when switched back on mid wind-down', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 });
    engine.setDelay(undefined);
    const { send } = bus();
    send.gain.cancelScheduledValues.mockClear();
    engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 });
    expect(send.gain.cancelScheduledValues).toHaveBeenCalledWith(5); // drops the pending ramp
    expect(send.gain.value).toBe(1);
  });

  it('applies settings at once, and turning off stops feeding new notes in', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.setDelay({ seconds: 0.45, feedback: 0.5, mix: 0.3 });
    const { send, feedback, wet, delay } = bus();
    expect(send.gain.value).toBe(1);
    expect(delay.delayTime.value).toBe(0.45);
    expect(feedback.gain.value).toBe(0.5);
    expect(wet.gain.value).toBe(0.3);
    engine.setDelay({ seconds: 0.2, feedback: 0.6, mix: 0.4 });
    expect(delay.delayTime.value).toBe(0.2);
    engine.setDelay(undefined);
    expect(send.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, expect.any(Number));
    expect(feedback.gain.value).toBe(0.6); // echoes already out still decay
  });

  it('remembers the settings across the fresh context built on each Play, and before the first', async () => {
    const engine = new AudioEngine();
    engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 }); // before any audio exists
    await engine.prepare();
    expect(bus().delay.delayTime.value).toBe(0.3);
    fake.made.gain.length = 0;
    fake.made.delay.length = 0;
    fake.made.filter.length = 0;
    await engine.prepare();
    expect(bus().send.gain.value).toBe(1);
    expect(bus().wet.gain.value).toBe(0.25);
  });

  it('fades the echoes out on a hard stop, but leaves them to ring on release', async () => {
    const engine = new AudioEngine();
    await engine.prepare();
    engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 });
    const { wet } = bus();
    engine.release();
    expect(wet.gain.linearRampToValueAtTime).not.toHaveBeenCalled();
    engine.stop();
    expect(wet.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
  });

  it('is harmless to set before audio exists, or to stop with no context', () => {
    const engine = new AudioEngine();
    expect(() => engine.setDelay({ seconds: 0.3, feedback: 0.5, mix: 0.25 })).not.toThrow();
    expect(() => engine.setDelay(undefined)).not.toThrow();
    expect(() => engine.stop()).not.toThrow();
  });
});
