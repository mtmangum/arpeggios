import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArpeggioSequence, ArpeggioShape, ProgressionPlan, arpeggioPatterns } from '../src/domain';
import { AudioStalledError, SequencePlayer, type NoteAudio } from '../src/services';
import { Chord, MusicalKey, Note, Progression } from '../src/theory';

const shape = ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 1);
const sequence = ArpeggioSequence.build(shape, arpeggioPatterns[0], 'eighth'); // 8 notes, 4 beats
const bpm = 120; // an eighth note lasts 0.25 s; the loop lasts 2 s
const leadIn = 0.08;

afterEach(() => vi.useRealTimers());

/** A fake audio engine whose clock follows the (fake) system time. */
type Pluck = (midi: number, time: number, duration?: number) => void;
type Overrides = { prepare?: () => Promise<void>; pluck?: Pluck };

function fakeAudio(overrides: Overrides = {}) {
  const pluck = vi.fn<Pluck>(overrides.pluck);
  const audio = {
    get currentTime() {
      return Date.now() / 1000;
    },
    prepare: vi.fn<() => Promise<void>>(overrides.prepare ?? (() => Promise.resolve())),
    pluck,
    stop: vi.fn<() => void>(),
    release: vi.fn<() => void>(),
  };
  return audio satisfies NoteAudio;
}

const handlers = () => ({ onNote: vi.fn(), onError: vi.fn() });

describe('SequencePlayer', () => {
  it('schedules each note on the audio clock at its beat, and loops', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    await player.play(sequence, bpm, handlers());
    await vi.advanceTimersByTimeAsync(4100);
    const origin = 1000 + leadIn;
    const times = audio.pluck.mock.calls.map(([, time]) => time as number);
    const midis = audio.pluck.mock.calls.map(([midi]) => midi as number);
    expect(times.length).toBeGreaterThanOrEqual(16);
    times.slice(0, 16).forEach((time, i) => expect(time).toBeCloseTo(origin + i * 0.25, 3));
    // The second loop repeats the first, note for note.
    expect(midis.slice(8, 16)).toEqual(midis.slice(0, 8));
    expect(midis.slice(0, 8)).toEqual(sequence.events.map((e) => e.note.midi));
    player.stop();
  });

  it('gives each note its length, so a held sound knows when to stop', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    await player.play(sequence, bpm, handlers());
    await vi.advanceTimersByTimeAsync(1000);
    const lengths = audio.pluck.mock.calls.map(([, , duration]) => duration);
    expect(lengths.length).toBeGreaterThan(0);
    for (const [i, length] of lengths.entries())
      expect(length).toBeCloseTo(sequence.events[i].durationSeconds(bpm), 9);
    player.stop();
  });

  it('hands notes over only a little ahead of time, never all at once', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio, { lookahead: 0.15 });
    await player.play(sequence, bpm, handlers());
    expect(audio.pluck.mock.calls.length).toBeLessThanOrEqual(2);
    await vi.advanceTimersByTimeAsync(1000);
    for (const [, time] of audio.pluck.mock.calls) expect(time as number).toBeGreaterThan(1000);
    player.stop();
  });

  it('lights each note as it sounds', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(80); // lead-in
    await vi.advanceTimersByTimeAsync(1);
    expect(h.onNote).toHaveBeenLastCalledWith(sequence.events[0]);
    await vi.advanceTimersByTimeAsync(500);
    expect(h.onNote).toHaveBeenLastCalledWith(sequence.events[2]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(h.onNote).toHaveBeenLastCalledWith(sequence.events[2]); // 2.581 s: loop two, note 2
    player.stop();
  });

  it('lets sounding notes ring out when stopped with ringOut, but still cancels the rest', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(600);
    audio.stop.mockClear();
    player.stop({ ringOut: true });
    expect(audio.release).toHaveBeenCalledTimes(1);
    expect(audio.stop).not.toHaveBeenCalled();
    expect(player.playing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    const plucked = audio.pluck.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10000);
    expect(audio.pluck).toHaveBeenCalledTimes(plucked);
  });

  it('cuts off hard on a plain stop, and when the audio cannot release', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    await player.play(sequence, bpm, handlers());
    audio.stop.mockClear(); // play() itself clears anything left over first
    player.stop();
    expect(audio.stop).toHaveBeenCalledTimes(1);
    expect(audio.release).not.toHaveBeenCalled();

    const basic = fakeAudio();
    (basic as { release?: () => void }).release = undefined;
    const other = new SequencePlayer(basic);
    await other.play(sequence, bpm, handlers());
    basic.stop.mockClear();
    other.stop({ ringOut: true });
    expect(basic.stop).toHaveBeenCalledTimes(1);
  });

  it('cancels everything when stopped', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(600);
    player.stop();
    const plucked = audio.pluck.mock.calls.length;
    const lit = h.onNote.mock.calls.length;
    expect(audio.stop).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10000);
    expect(audio.pluck).toHaveBeenCalledTimes(plucked);
    expect(h.onNote).toHaveBeenCalledTimes(lit);
  });

  it('replaces a run without overlapping timers', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    await player.play(sequence, bpm, handlers());
    await player.play(sequence, bpm, handlers());
    await vi.advanceTimersByTimeAsync(2000);
    // One run at 4 notes a second: about 8 notes in 2 s, not 16.
    expect(audio.pluck.mock.calls.length).toBeLessThanOrEqual(10);
    player.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not schedule after a pending audio start is cancelled', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    let resume!: () => void;
    const audio = fakeAudio({
      prepare: () => new Promise<void>((resolve) => (resume = resolve)),
    });
    const player = new SequencePlayer(audio);
    const run = player.play(sequence, bpm, handlers());
    player.stop();
    resume();
    await run;
    await vi.advanceTimersByTimeAsync(5000);
    expect(audio.pluck).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports a failed audio start and plays nothing', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const failure = new Error('no audio');
    const audio = fakeAudio({ prepare: () => Promise.reject(failure) });
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    expect(h.onError).toHaveBeenCalledWith(failure);
    expect(h.onNote).toHaveBeenLastCalledWith(null);
    expect(audio.pluck).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports a note that fails to sound and stops', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const failure = new Error('boom');
    const audio = fakeAudio({
      pluck: () => {
        throw failure;
      },
    });
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(500);
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(h.onError).toHaveBeenCalledWith(failure);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('drops notes that are far too late instead of bunching them up', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    await player.play(sequence, bpm, handlers());
    // A throttled tab: the page's timers do not run for 3 s while the audio clock moves on.
    const frozen = audio.currentTime;
    Object.defineProperty(audio, 'currentTime', { get: () => frozen + 3 });
    await vi.advanceTimersByTimeAsync(30);
    for (const [, time] of audio.pluck.mock.calls)
      expect(time as number).toBeGreaterThanOrEqual(frozen);
    const late = audio.pluck.mock.calls.filter(([, time]) => (time as number) < frozen + 2.9);
    expect(late.length).toBeLessThanOrEqual(2);
    player.stop();
  });

  it('rejects a non-positive tempo and handles an empty sequence', async () => {
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    await expect(player.play(sequence, 0, handlers())).rejects.toThrow('Tempo must be positive');
    await expect(player.play(sequence, NaN, handlers())).rejects.toThrow('Tempo');
    const empty = ArpeggioSequence.build(
      ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 13),
      arpeggioPatterns.find((p) => p.id === 'broken-1-5-3-5'),
    );
    const h = handlers();
    await player.play(empty, bpm, h);
    expect(h.onNote).toHaveBeenCalledWith(null);
    expect(audio.prepare).not.toHaveBeenCalled();
  });
});

describe('SequencePlayer.update: changing what plays without stopping', () => {
  const other = ArpeggioSequence.build(
    ArpeggioShape.forChord(new Chord(new Note('D'), 'minor', 'ii'), 5),
    arpeggioPatterns[0],
    'eighth',
  );
  const start = 1000; // seconds on the fake audio clock
  const origin = start + leadIn;

  async function playing(overrides: Overrides = {}) {
    vi.useFakeTimers({ now: start * 1000 });
    const audio = fakeAudio(overrides);
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(600); // notes at origin, +0.25, +0.5 are out; the next is +0.75
    return { audio, player, h };
  }
  const plucks = (audio: ReturnType<typeof fakeAudio>) =>
    audio.pluck.mock.calls.map(([midi, time]) => ({ midi, time }));

  it('finishes the pattern first: the new line starts exactly where the old one ends', async () => {
    const { audio, player } = await playing();
    const before = audio.pluck.mock.calls.length;
    player.update(other, bpm);
    await vi.advanceTimersByTimeAsync(3000);
    const after = plucks(audio).slice(before);
    // The old pattern plays out its pass (8 notes, 2 s), then the new one begins on its end.
    const old = after.filter((note) => note.time < origin + 2.0 - 1e-6);
    old.forEach((note) => {
      const i = Math.round((note.time - origin) / 0.25);
      expect(note.midi).toBe(sequence.events[i].note.midi);
    });
    expect(old.at(-1)?.time).toBeCloseTo(origin + 1.75, 3);
    const fresh = after.filter((note) => note.time >= origin + 2.0 - 1e-6);
    fresh.slice(0, 4).forEach((note, i) => {
      expect(note.midi).toBe(other.events[i].note.midi);
      expect(note.time).toBeCloseTo(origin + 2.0 + i * 0.25, 3);
    });
    player.stop();
  });

  it('in a progression, finishes the chord sounding rather than the whole progression', async () => {
    vi.useFakeTimers({ now: start * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    const key = new MusicalKey(0, 'major');
    const progression = Progression.forKey(key, 'triads')[0];
    const plan = ProgressionPlan.build(progression, arpeggioPatterns[0], 'eighth');
    await player.play(plan.sequence, bpm, handlers());
    await vi.advanceTimersByTimeAsync(600);
    const before = audio.pluck.mock.calls.length;
    player.update(other, bpm);
    await vi.advanceTimersByTimeAsync(4000);
    const after = plucks(audio).slice(before);
    const firstChordEnd = plan.steps[0].sequence.totalBeats * 0.5;
    const fresh = after.filter((note) => note.time >= origin + firstChordEnd - 1e-6);
    expect(fresh[0].midi).toBe(other.events[0].note.midi);
    expect(fresh[0].time).toBeCloseTo(origin + firstChordEnd, 3);
    expect(firstChordEnd).toBeLessThan(plan.sequence.durationSeconds(bpm));
    player.stop();
  });

  it('never stops or silences the audio to make a change', async () => {
    const { audio, player } = await playing();
    audio.stop.mockClear();
    player.update(other, bpm);
    await vi.advanceTimersByTimeAsync(3000);
    expect(audio.stop).not.toHaveBeenCalled();
    expect(player.playing).toBe(true);
    player.stop();
  });

  it('changes tempo on the beat, keeping the notes steady either side', async () => {
    const { audio, player } = await playing();
    const before = audio.pluck.mock.calls.length;
    player.update(sequence, 60); // twice as slow: 8th notes are half a second apart
    await vi.advanceTimersByTimeAsync(2500);
    const after = plucks(audio).slice(before);
    const boundary = origin + 1.0;
    expect(after[0].time).toBeCloseTo(origin + 0.75, 3);
    const fromBoundary = after.filter((note) => note.time >= boundary - 1e-6);
    expect(fromBoundary[0].time).toBeCloseTo(boundary, 3);
    fromBoundary
      .slice(0, 4)
      .forEach((note, i) => expect(note.time).toBeCloseTo(boundary + i * 0.5, 3));
    player.stop();
  });

  it('uses the latest change if several arrive before the pattern ends', async () => {
    const { audio, player } = await playing();
    const before = audio.pluck.mock.calls.length;
    player.update(other, bpm);
    player.update(sequence, bpm);
    await vi.advanceTimersByTimeAsync(3000);
    const midis = plucks(audio)
      .slice(before)
      .map((note) => note.midi);
    expect(midis).not.toContain(other.events[0].note.midi);
    player.stop();
  });

  it('lights the new notes as they sound', async () => {
    const { player, h } = await playing();
    player.update(other, bpm);
    await vi.advanceTimersByTimeAsync(2500); // past the end of the old pattern
    const lit = h.onNote.mock.calls.map(([event]) => event).filter(Boolean);
    expect(lit.some((event) => other.events.includes(event))).toBe(true);
    player.stop();
  });

  it('plays rests for a sequence with no notes, then picks up again on the beat', async () => {
    const { audio, player, h } = await playing();
    const empty = ArpeggioSequence.build(
      ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 13),
      arpeggioPatterns.find((p) => p.id === 'broken-1-5-3-5'),
    );
    expect(empty.events).toHaveLength(0);
    player.update(empty, bpm);
    await vi.advanceTimersByTimeAsync(3000);
    const during = audio.pluck.mock.calls.length;
    // The pattern finishes its pass (to origin + 2.0); then the rests begin.
    expect(plucks(audio).every((note) => note.time < origin + 2.0 - 1e-6)).toBe(true);
    expect(h.onNote).toHaveBeenLastCalledWith(null);
    expect(player.playing).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(audio.pluck.mock.calls.length).toBe(during); // still silent

    const now = audio.currentTime;
    player.update(other, bpm);
    await vi.advanceTimersByTimeAsync(1500);
    const resumed = plucks(audio).slice(during);
    expect(resumed[0].midi).toBe(other.events[0].note.midi);
    expect(resumed[0].time).toBeGreaterThanOrEqual(now);
    // Back on the grid of beats counted from where the rests began.
    expect(((resumed[0].time - (origin + 2.0)) / 0.5) % 1).toBeCloseTo(0, 3);
    player.stop();
  });

  it('ignores updates when nothing is playing, and after stopping', async () => {
    vi.useFakeTimers({ now: start * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    player.update(other, bpm);
    expect(player.playing).toBe(false);
    await player.play(sequence, bpm, handlers());
    player.stop();
    player.update(other, bpm);
    await vi.advanceTimersByTimeAsync(3000);
    expect(audio.pluck).not.toHaveBeenCalledWith(other.events[0].note.midi, expect.anything());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a non-positive tempo in an update, leaving playback running', async () => {
    const { player } = await playing();
    expect(() => player.update(other, 0)).toThrow('Tempo must be positive');
    expect(player.playing).toBe(true);
    player.stop();
  });

  it('leaves nothing running after stop, even with a change waiting', async () => {
    const { audio, player } = await playing();
    player.update(other, bpm);
    player.stop();
    const count = audio.pluck.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(audio.pluck.mock.calls.length).toBe(count);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('SequencePlayer when the browser stops the audio', () => {
  /** An audio engine whose clock the test drives by hand. */
  function manualAudio(withReset = true) {
    const audio = {
      time: 5,
      get currentTime() {
        return this.time;
      },
      prepare: vi.fn<() => Promise<void>>(() => Promise.resolve()),
      pluck: vi.fn(),
      stop: vi.fn(),
      reset: vi.fn(),
    };
    if (!withReset) delete (audio as { reset?: unknown }).reset;
    return audio;
  }

  it('notices a frozen audio clock, resets the audio, and reports it instead of looking like playing', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = manualAudio();
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    expect(player.playing).toBe(true);
    await vi.advanceTimersByTimeAsync(1300);
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(h.onError.mock.calls[0][0]).toBeInstanceOf(AudioStalledError);
    expect(audio.reset).toHaveBeenCalledTimes(1);
    expect(player.playing).toBe(false);
    expect(h.onNote).toHaveBeenLastCalledWith(null);
    // Nothing keeps running afterwards.
    const plucked = audio.pluck.mock.calls.length;
    await vi.advanceTimersByTimeAsync(3000);
    expect(audio.pluck.mock.calls.length).toBe(plucked);
    expect(h.onError).toHaveBeenCalledTimes(1);
  });

  it('catches a clock that runs for a while and then freezes', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = manualAudio();
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    for (let i = 0; i < 40; i++) {
      audio.time += 0.1; // a healthy 1x clock
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(h.onError).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1500); // now the clock stops
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(h.onError.mock.calls[0][0]).toBeInstanceOf(AudioStalledError);
  });

  it('leaves a healthy clock alone, however long it plays', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = fakeAudio();
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(h.onError).not.toHaveBeenCalled();
    expect(player.playing).toBe(true);
    player.stop();
  });

  it('still reports a stall when the audio engine has no reset', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const player = new SequencePlayer(manualAudio(false));
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(1300);
    expect(h.onError).toHaveBeenCalledTimes(1);
  });
});

describe('SequencePlayer when the output goes silent but the clock keeps running', () => {
  /** A healthy clock (it follows the fake system time) with a level the test controls. */
  function listeningAudio(level: () => number) {
    const audio = fakeAudio();
    return Object.assign(audio, { outputLevel: vi.fn(level), reset: vi.fn() });
  }

  it('stops, resets the audio, and says so, after several silent notes in a row', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = listeningAudio(() => 0);
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(3000);
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(h.onError.mock.calls[0][0]).toBeInstanceOf(AudioStalledError);
    expect(audio.reset).toHaveBeenCalledTimes(1);
    expect(player.playing).toBe(false);
    expect(h.onNote).toHaveBeenLastCalledWith(null);
    const plucked = audio.pluck.mock.calls.length;
    expect(plucked).toBeGreaterThanOrEqual(4);
    await vi.advanceTimersByTimeAsync(3000);
    expect(audio.pluck.mock.calls.length).toBe(plucked);
  });

  it('treats a level of NaN or nearly nothing as silence', async () => {
    for (const level of [Number.NaN, 1e-9]) {
      vi.useFakeTimers({ now: 1000 * 1000 });
      const player = new SequencePlayer(listeningAudio(() => level));
      const h = handlers();
      await player.play(sequence, bpm, h);
      await vi.advanceTimersByTimeAsync(3000);
      expect(h.onError).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    }
  });

  it('leaves audible playing alone, however long it plays', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const audio = listeningAudio(() => 0.2);
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(h.onError).not.toHaveBeenCalled();
    expect(player.playing).toBe(true);
    expect(audio.outputLevel).toHaveBeenCalled();
    player.stop();
  });

  it('ignores a few silent notes: only a run of them counts', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    let heard = 0;
    // Silent for three notes, then audible, over and over.
    const audio = listeningAudio(() => (++heard % 4 === 0 ? 0.2 : 0));
    const player = new SequencePlayer(audio);
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(h.onError).not.toHaveBeenCalled();
    expect(player.playing).toBe(true);
    player.stop();
  });

  it('does not listen when the audio cannot report its level', async () => {
    vi.useFakeTimers({ now: 1000 * 1000 });
    const player = new SequencePlayer(fakeAudio());
    const h = handlers();
    await player.play(sequence, bpm, h);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(h.onError).not.toHaveBeenCalled();
    player.stop();
  });
});
