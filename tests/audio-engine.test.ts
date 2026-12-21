import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AudioEngine,
  heldNoteSeconds,
  idleContextMs,
  damperSeconds,
  letRingSeconds,
  limiterThreshold,
  outputTrim,
  muteSeconds,
  organReleaseSeconds,
  notesOf,
  sampleSets,
  sampleWaitMs,
  soundById,
  type SampleSetId,
  type SampleSource,
} from '../src/services';

function fakeNode() {
  const node = { connect: vi.fn((next: unknown) => next), disconnect: vi.fn() };
  return node;
}

function installFakeAudioContext() {
  const sources: any[] = [];
  const gains: any[] = [];
  const buffers: any[] = [];
  const compressors: any[] = [];
  const analysers: any[] = [];
  const destinations: any[] = [];
  const contexts: any[] = [];
  class FakeAudioContext {
    constructor() {
      contexts.push(this);
    }
    close = vi.fn().mockResolvedValue(undefined);
    static state = 'running';
    state = FakeAudioContext.state;
    currentTime = 5;
    sampleRate = 8000;
    destination = (() => {
      const node = fakeNode();
      destinations.push(node);
      return node;
    })();
    resume = vi.fn().mockResolvedValue(undefined);
    createDynamicsCompressor = vi.fn(() => {
      const compressor = {
        ...fakeNode(),
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 0 },
        attack: { value: 0 },
        release: { value: 0 },
      };
      compressors.push(compressor);
      return compressor;
    });
    createBuffer = vi.fn((_channels: number, length: number) => {
      const buffer = { length, copyToChannel: vi.fn() };
      buffers.push(buffer);
      return buffer;
    });
    createBufferSource = vi.fn(() => {
      const source = {
        ...fakeNode(),
        buffer: null,
        playbackRate: { value: 1 },
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      sources.push(source);
      return source;
    });
    createAnalyser = vi.fn(() => {
      const analyser = {
        ...fakeNode(),
        fftSize: 0,
        getFloatTimeDomainData: vi.fn((_samples: Float32Array) => undefined),
      };
      analysers.push(analyser);
      return analyser;
    });
    createDelay = vi.fn(() => ({ ...fakeNode(), delayTime: { value: 0 } }));
    createBiquadFilter = vi.fn(() => ({ ...fakeNode(), type: '', frequency: { value: 0 } }));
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
  const setState = (state: string) => {
    FakeAudioContext.state = state;
  };
  return {
    setState,
    contexts,
    sources,
    gains,
    buffers,
    compressors,
    analysers,
    destinations,
  };
}

let fake: ReturnType<typeof installFakeAudioContext>;

/** A sample bank with nothing loaded and nothing to load: every sound uses its synth. */
const emptyBank: SampleSource = {
  get: () => undefined,
  load: () => Promise.reject(new Error('no recordings in tests')),
};

/** A bank holding a recording for every sampled note of every set, each a recognisable object. */
function loadedBank() {
  const recordings = (set: SampleSetId) =>
    new Map(notesOf(set).map((midi) => [midi, { set, midi } as unknown as AudioBuffer]));
  const sets = new Map(sampleSets.map((set) => [set, recordings(set)]));
  return { get: (set: SampleSetId) => sets.get(set), load: vi.fn(() => Promise.resolve()) };
}

/** Prepares an engine, then forgets the silent unlock note so tests see only the notes they play. */
async function ready(bank: SampleSource = emptyBank) {
  const engine = new AudioEngine(bank);
  await engine.prepare();
  fake.sources.length = 0;
  fake.buffers.length = 0;
  fake.gains.length = 0; // the delay bus's gains, built with the context
  return engine;
}
beforeEach(() => {
  fake = installFakeAudioContext();
});
afterEach(() => vi.unstubAllGlobals());

describe('AudioEngine.ensure', () => {
  it('starts a context when there is none, as prepare does', async () => {
    const engine = new AudioEngine(emptyBank);
    await engine.ensure();
    expect(fake.contexts).toHaveLength(1);
    expect(engine.currentTime).toBe(5);
    expect(() => engine.pluck(60, 5.5)).not.toThrow();
  });

  it('keeps a running context, so a loop that is playing is not cut off', async () => {
    const engine = await ready();
    const [context] = fake.contexts;
    await engine.ensure();
    await engine.ensure();
    expect(fake.contexts).toHaveLength(1);
    expect(context.close).not.toHaveBeenCalled();
    // The notes already built on that context are still there to be reused.
    engine.pluck(60, 5.5);
    await engine.ensure();
    engine.pluck(60, 6);
    expect(fake.buffers).toHaveLength(1);
  });

  it('replaces a running context that has sat idle, since Safari can leave it silent', async () => {
    let now = 10_000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const engine = await ready();
    now += idleContextMs - 1;
    await engine.ensure();
    expect(fake.contexts).toHaveLength(1);
    now += 2;
    await engine.ensure();
    expect(fake.contexts).toHaveLength(2);
    expect(fake.contexts[0].close).toHaveBeenCalled();
    clock.mockRestore();
  });

  it('counts every note played as use, so a loop keeps its context', async () => {
    let now = 10_000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const engine = await ready();
    for (let i = 0; i < 5; i++) {
      now += idleContextMs - 100;
      engine.pluck(60, 5.5);
      await engine.ensure();
    }
    expect(fake.contexts).toHaveLength(1);
    clock.mockRestore();
  });

  it('replaces a context that is not running, which Safari can leave stuck', async () => {
    const engine = await ready();
    fake.contexts[0].state = 'interrupted';
    fake.setState('running');
    await engine.ensure();
    expect(fake.contexts).toHaveLength(2);
    expect(fake.contexts[0].close).toHaveBeenCalled();
  });
});

describe('AudioEngine', () => {
  it('has no clock until prepared, and refuses to pluck', async () => {
    const engine = new AudioEngine(emptyBank);
    expect(engine.currentTime).toBe(0);
    expect(() => engine.pluck(60, 1)).toThrow('Audio is not ready');
    await engine.prepare();
    expect(engine.currentTime).toBe(5);
  });

  it('routes every note through a compressor to the speakers', async () => {
    const engine = await ready();
    engine.pluck(60, 5.5);
    const [gain] = fake.gains;
    const [compressor] = fake.compressors;
    expect(gain.connect).toHaveBeenCalledWith(compressor);
    expect(compressor.ratio.value).toBeGreaterThan(1);
    // Then a hard limiter, and a trim to the speakers, so nothing reaches full scale.
    const limiter = fake.compressors[1];
    expect(compressor.connect).toHaveBeenCalledWith(limiter);
    expect(compressor.connect).not.toHaveBeenCalledWith(fake.destinations[0]);
    expect(limiter.ratio.value).toBeGreaterThanOrEqual(20);
    expect(limiter.threshold.value).toBe(limiterThreshold);
    const trim = limiter.connect.mock.calls[0][0];
    expect(trim.gain.value).toBe(outputTrim);
    expect(trim.connect).toHaveBeenCalledWith(fake.destinations[0]);
  });

  it('starts each note at the requested audio time', async () => {
    const engine = await ready();
    engine.pluck(60, 5.5);
    engine.pluck(64, 5.75);
    expect(fake.sources.map((s) => s.start.mock.calls[0][0])).toEqual([5.5, 5.75]);
  });

  it('holds an organ note for its length, then lets go with a short release', async () => {
    const engine = await ready();
    engine.setVoice(soundById('organ'));
    engine.pluck(60, 5.5, 0.25);
    engine.pluck(64, 6); // no length: a click, held briefly
    const [held, clicked] = fake.sources;
    expect(held.stop).toHaveBeenCalledWith(expect.closeTo(5.75 + organReleaseSeconds + 0.01, 6));
    expect(fake.gains[0].gain.setValueAtTime).toHaveBeenCalledWith(expect.any(Number), 5.75);
    expect(fake.gains[0].gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0,
      expect.closeTo(5.75 + organReleaseSeconds, 6),
    );
    expect(clicked.stop).toHaveBeenCalledWith(
      expect.closeTo(6 + heldNoteSeconds + organReleaseSeconds + 0.01, 6),
    );
  });

  it('lets plucked and struck notes ring whatever their length', async () => {
    const engine = await ready();
    engine.pluck(60, 5.5, 0.25);
    engine.setVoice(soundById('grand'));
    engine.pluck(60, 6, 0.25);
    for (const source of fake.sources) expect(source.stop).not.toHaveBeenCalled();
    for (const gain of fake.gains.slice(0, 2))
      expect(gain.gain.linearRampToValueAtTime ?? vi.fn()).not.toHaveBeenCalled();
  });

  it('renders each pitch once and reuses it', async () => {
    const engine = await ready();
    engine.pluck(60, 5.5);
    engine.pluck(60, 6);
    engine.pluck(62, 6.5);
    expect(fake.buffers).toHaveLength(2);
    expect(fake.sources[0].buffer).toBe(fake.sources[1].buffer);
    expect(fake.sources[2].buffer).not.toBe(fake.sources[0].buffer);
  });

  it('fades out and stops every voice, including ones not yet sounding', async () => {
    const engine = await ready();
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

  it('on release, cancels notes still waiting but lets sounding ones ring out', async () => {
    const engine = await ready();
    engine.pluck(60, 4.9); // already sounding (the clock is at 5)
    engine.pluck(64, 5); // starts right now
    engine.pluck(67, 5.1); // not yet
    engine.release();
    const [ringing, atNow, waiting] = fake.sources;
    expect(ringing.stop).not.toHaveBeenCalled();
    expect(atNow.stop).not.toHaveBeenCalled();
    expect(waiting.stop).toHaveBeenCalledTimes(1);
    expect(fake.gains[2].gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
    expect(fake.gains[0].gain.linearRampToValueAtTime).not.toHaveBeenCalled();
  });

  it('still silences ringing notes on a later hard stop, and not twice', async () => {
    const engine = await ready();
    engine.pluck(60, 4.9);
    engine.pluck(67, 5.1);
    engine.release();
    engine.stop();
    for (const source of fake.sources) expect(source.stop).toHaveBeenCalledTimes(1);
    engine.stop();
    for (const source of fake.sources) expect(source.stop).toHaveBeenCalledTimes(1);
  });

  it('release before it was ever prepared is harmless', () => {
    expect(() => new AudioEngine().release()).not.toThrow();
  });

  it('reads the output level from a passive tap on the compressor, ignoring anything not a number', async () => {
    const engine = new AudioEngine(emptyBank);
    expect(engine.outputLevel()).toBe(0); // no audio yet
    await engine.prepare();
    const [analyser] = fake.analysers;
    expect(fake.compressors[0].connect).toHaveBeenCalledWith(analyser);
    expect(analyser.connect).not.toHaveBeenCalled(); // it only listens
    const fill = (values: number[]) =>
      analyser.getFloatTimeDomainData.mockImplementation((samples: Float32Array) => {
        samples.fill(0);
        samples.set(values);
      });
    fill([0, 0, 0]);
    expect(engine.outputLevel()).toBe(0);
    fill([0.1, -0.4, 0.2]);
    expect(engine.outputLevel()).toBeCloseTo(0.4);
    fill([Number.NaN, Number.NaN]);
    expect(engine.outputLevel()).toBe(0);
    engine.reset();
    expect(engine.outputLevel()).toBe(0);
  });

  it('frees a voice when it ends', async () => {
    const engine = await ready();
    engine.pluck(60, 5.5);
    const [source] = fake.sources;
    const [gain] = fake.gains;
    source.onended();
    expect(source.disconnect).toHaveBeenCalled();
    expect(gain.disconnect).toHaveBeenCalled();
    engine.stop();
    expect(source.stop).not.toHaveBeenCalled();
  });

  it('unlocks audio inside the gesture, before anything has been awaited', () => {
    const engine = new AudioEngine(emptyBank);
    const pending = engine.prepare();
    // Safari needs the silent note started synchronously within the click.
    expect(fake.sources).toHaveLength(1);
    expect(fake.sources[0].start).toHaveBeenCalledWith(0);
    return pending;
  });

  it('reports blocked audio instead of staying silent', async () => {
    vi.useFakeTimers();
    fake.setState('suspended');
    const engine = new AudioEngine(emptyBank);
    const result = expect(engine.prepare()).rejects.toThrow('blocking audio (suspended)');
    await vi.advanceTimersByTimeAsync(400);
    await result;
    vi.useRealTimers();
  });

  it('falls back to the prefixed constructor in older Safari', async () => {
    const Context = (globalThis as any).AudioContext;
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', Context);
    const engine = new AudioEngine(emptyBank);
    await expect(engine.prepare()).resolves.toBeUndefined();
  });

  it('says so when the browser has no Web Audio at all', async () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    await expect(new AudioEngine().prepare()).rejects.toThrow('no Web Audio');
  });

  it('starts every Play on a fresh context and closes the one before, so a stuck one cannot linger', async () => {
    const engine = new AudioEngine(emptyBank);
    await engine.prepare();
    await engine.prepare();
    await engine.prepare();
    expect(fake.contexts).toHaveLength(3);
    expect(fake.contexts[0].close).toHaveBeenCalledTimes(1);
    expect(fake.contexts[1].close).toHaveBeenCalledTimes(1);
    expect(fake.contexts[2].close).not.toHaveBeenCalled();
  });

  it('plays on the new context after a restart, rendering pitches again for it', async () => {
    const engine = await ready();
    engine.pluck(60, 5.5);
    await engine.prepare();
    fake.sources.length = 0;
    fake.buffers.length = 0;
    engine.pluck(60, 6);
    expect(fake.sources).toHaveLength(1);
    expect(fake.buffers).toHaveLength(1);
    expect(fake.contexts[1].createBufferSource).toHaveBeenCalled();
  });

  it('reset drops the context: no clock, no notes, until it is prepared again', async () => {
    const engine = await ready();
    engine.reset();
    expect(fake.contexts[0].close).toHaveBeenCalledTimes(1);
    expect(engine.currentTime).toBe(0);
    expect(() => engine.pluck(60, 1)).toThrow('Audio is not ready');
    expect(() => engine.stop()).not.toThrow();
    await engine.prepare();
    expect(engine.currentTime).toBe(5);
  });

  it('copes with an old Safari whose close() returns nothing, or fails', async () => {
    const engine = await ready();
    fake.contexts[0].close = vi.fn(() => undefined);
    await expect(engine.prepare()).resolves.toBeUndefined();
    fake.contexts[1].close = vi.fn(() => Promise.reject(new Error('already closed')));
    await expect(engine.prepare()).resolves.toBeUndefined();
  });

  it('stopping before it was ever prepared is harmless', () => {
    expect(() => new AudioEngine().stop()).not.toThrow();
  });
});

describe('AudioEngine with recorded sounds', () => {
  const recordingOf = (source: any) => source.buffer as { set: string; midi: number };

  it('plays the nearest recording, sped up or slowed to the note, instead of the synth', async () => {
    const engine = await ready(loadedBank());
    engine.setVoice(soundById('grand'));
    engine.pluck(60, 5.5);
    engine.pluck(64, 6);
    expect(fake.buffers).toHaveLength(0); // nothing synthesised
    expect(recordingOf(fake.sources[0])).toEqual({ set: 'piano', midi: 60 });
    expect(fake.sources[0].playbackRate.value).toBe(1);
    expect(recordingOf(fake.sources[1])).toEqual({ set: 'piano', midi: 63 });
    expect(fake.sources[1].playbackRate.value).toBeCloseTo(2 ** (1 / 12), 12);
  });

  it('drops the piano damper after the ring time, or after a longer note', async () => {
    const engine = await ready(loadedBank());
    const grand = soundById('grand') as { ringSeconds: number };
    engine.setVoice(soundById('grand'));
    engine.pluck(60, 5.5, 0.25);
    engine.pluck(60, 6, 10);
    const [short, long] = fake.sources;
    expect(short.stop).toHaveBeenCalledWith(
      expect.closeTo(5.5 + grand.ringSeconds + damperSeconds + 0.01, 6),
    );
    expect(long.stop).toHaveBeenCalledWith(expect.closeTo(6 + 10 + damperSeconds + 0.01, 6));
  });

  it('holds a synth note for its length, then fades over the voice’s own release', async () => {
    const engine = await ready();
    const sound = soundById('synth') as { releaseSeconds: number };
    engine.setVoice(soundById('synth'));
    engine.pluck(60, 5.5, 0.5);
    const source = fake.sources.at(-1);
    const gain = source.connect.mock.calls[0][0];
    expect(source.stop).toHaveBeenCalledWith(expect.closeTo(6 + sound.releaseSeconds + 0.01, 6));
    expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0,
      expect.closeTo(6 + sound.releaseSeconds, 6),
    );
  });

  it('holds a recorded organ note for its length, from the organ recordings', async () => {
    const engine = await ready(loadedBank());
    engine.setVoice(soundById('organ'));
    engine.pluck(60, 5.5, 0.5);
    expect(recordingOf(fake.sources[0])).toEqual({ set: 'organ', midi: 60 });
    expect(fake.sources[0].stop).toHaveBeenCalledWith(
      expect.closeTo(6 + organReleaseSeconds + 0.01, 6),
    );
  });

  it('uses the synth while the recordings are not there, and lets the note ring', async () => {
    const engine = await ready();
    engine.setVoice(soundById('grand'));
    engine.pluck(60, 5.5, 0.25);
    expect(fake.buffers).toHaveLength(1);
    expect(fake.sources[0].stop).not.toHaveBeenCalled();
  });

  it('starts loading a sound’s recordings as soon as it is chosen, and only for sampled sounds', async () => {
    const bank = loadedBank();
    const engine = new AudioEngine(bank);
    // The first sound, the clean guitar, loads with the page.
    expect(bank.load).toHaveBeenCalledWith('guitar-clean');
    engine.setVoice(soundById('distortion'));
    expect(bank.load).toHaveBeenLastCalledWith('guitar-distortion');
    engine.setVoice(soundById('organ'));
    expect(bank.load).toHaveBeenLastCalledWith('organ');
    bank.load.mockClear();
    engine.setVoice(soundById('synth'));
    expect(bank.load).not.toHaveBeenCalled();
  });

  it('plays each guitar sound from its own recordings, nearest note sped up or slowed', async () => {
    const engine = await ready(loadedBank());
    for (const [id, set] of [
      ['clean', 'guitar-clean'],
      ['muted', 'guitar-muted'],
      ['overdrive', 'guitar-overdrive'],
      ['distortion', 'guitar-distortion'],
    ] as const) {
      engine.setVoice(soundById(id));
      engine.pluck(40, 6); // open low E, from the D♯2 recording
      const source = fake.sources.at(-1);
      expect(recordingOf(source)).toEqual({ set, midi: 39 });
      expect(source.playbackRate.value).toBeCloseTo(2 ** (1 / 12), 12);
    }
  });

  it('mutes a driven guitar note as it ends, but lets a clean one ring', async () => {
    const engine = await ready(loadedBank());
    for (const id of ['overdrive', 'distortion']) {
      engine.setVoice(soundById(id));
      engine.pluck(52, 6, 0.25);
      const source = fake.sources.at(-1);
      expect(source.stop).toHaveBeenCalledWith(
        expect.closeTo(6 + 0.25 + letRingSeconds + muteSeconds + 0.01, 6),
      );
      engine.pluck(52, 7); // a click: held briefly
      expect(fake.sources.at(-1).stop).toHaveBeenCalledWith(
        expect.closeTo(7 + heldNoteSeconds + letRingSeconds + muteSeconds + 0.01, 6),
      );
    }
    for (const id of ['clean', 'muted']) {
      engine.setVoice(soundById(id));
      engine.pluck(52, 8, 0.25);
      expect(fake.sources.at(-1).stop).not.toHaveBeenCalled();
    }
  });

  it('skips the app’s amp for a recorded guitar, which was recorded through its own', async () => {
    const engine = await ready(loadedBank());
    engine.setVoice(soundById('distortion'));
    engine.pluck(60, 6);
    const context = fake.contexts[fake.contexts.length - 1];
    expect(context.createWaveShaper).toBeUndefined();
    const filter = context.createBiquadFilter.mock.results.at(-1)?.value;
    const level = filter?.connect.mock.calls[0]?.[0];
    const sound = soundById('distortion') as { recordedLevel: number };
    expect(level?.gain.value).toBe(sound.recordedLevel);
  });

  it('waits on Play for the recordings, but not for ever', async () => {
    let finish = () => {};
    const pending: SampleSource = {
      get: () => undefined,
      load: () => new Promise<void>((resolve) => (finish = resolve)),
    };
    const engine = new AudioEngine(pending);
    engine.setVoice(soundById('grand'));
    let done = false;
    void engine.prepare().then(() => (done = true));
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(done).toBe(false);
    finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(done).toBe(true);

    vi.useFakeTimers();
    const stuck: SampleSource = { get: () => undefined, load: () => new Promise<void>(() => {}) };
    const slow = new AudioEngine(stuck);
    slow.setVoice(soundById('grand'));
    let ready = false;
    void slow.prepare().then(() => (ready = true));
    await vi.advanceTimersByTimeAsync(sampleWaitMs - 100);
    expect(ready).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(ready).toBe(true);
    vi.useRealTimers();
  });
});
