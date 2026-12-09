import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArpeggioSequence, ArpeggioShape, arpeggioPatterns } from '../src/domain';
import { SequencePlayer, type NoteAudio } from '../src/services';
import { Chord, Note } from '../src/theory';

const shape = ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 1);
const sequence = ArpeggioSequence.build(shape, arpeggioPatterns[0], 'eighth'); // 8 notes, 4 beats
const bpm = 120; // an eighth note lasts 0.25 s; the loop lasts 2 s
const leadIn = 0.08;

afterEach(() => vi.useRealTimers());

/** A fake audio engine whose clock follows the (fake) system time. */
type Overrides = { prepare?: () => Promise<void>; pluck?: (midi: number, time: number) => void };

function fakeAudio(overrides: Overrides = {}) {
  const pluck = vi.fn<(midi: number, time: number) => void>(overrides.pluck);
  const audio = {
    get currentTime() {
      return Date.now() / 1000;
    },
    prepare: vi.fn<() => Promise<void>>(overrides.prepare ?? (() => Promise.resolve())),
    pluck,
    stop: vi.fn<() => void>(),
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
