import type { SequenceEvent, SoundingNote, TimedSequence } from '../domain';
import type { NoteAudio } from './NoteAudio';

/** The browser paused, lost, or silenced the audio while playing. */
export class AudioStalledError extends Error {
  constructor() {
    super('the browser stopped the audio');
    this.name = 'AudioStalledError';
  }
}

/** How often, in milliseconds, the player checks that the audio clock is still running. */
const stallCheckMs = 1000;
/**
 * Each note is listened for once, this long after it starts, to hear that it came out of the
 * speakers (seconds from its start, no earlier and no later).
 */
const listenFrom = 0.15;
const listenUntil = 0.5;
/** Below this the output counts as silent. A sounding note is thousands of times louder. */
const silentLevel = 1e-5;
/** This many notes in a row that never came out means the audio has gone silent. */
const silentNotesLimit = 4;

export interface PlaybackHandlers {
  /** Called as each note sounds. `null` means playback ended without a note to show. */
  onNote: (event: SequenceEvent<SoundingNote> | null) => void;
  onError: (error: unknown) => void;
}

export interface PlayerTiming {
  /** How far ahead of the audio clock notes are handed to the audio engine, in seconds. */
  lookahead?: number;
  /** How often the scheduler wakes, in milliseconds. */
  interval?: number;
  /** Pause before the first note so it is never late, in seconds. */
  leadIn?: number;
}

/**
 * Loops an arpeggio sequence until stopped. Notes are scheduled slightly ahead on the audio
 * clock, so their timing does not depend on how promptly the page's timers fire. Those timers
 * only drive the on-screen highlight. A generation counter stops stale async steps and timers
 * from a cancelled or replaced run, as in Chord Atlas's `ProgressionPlayer`.
 *
 * While it plays, `update` swaps in a different sequence or tempo without stopping: notes
 * already scheduled keep sounding, the old sequence plays its pattern to the end (in a
 * progression, to the end of the chord sounding), and the new one starts exactly where it ends,
 * so a pattern is never cut off and the rhythm never breaks. A tempo change alone takes hold on
 * the next beat.
 */
interface Run {
  generation: number;
  sequence: TimedSequence;
  bpm: number;
  /** Audio-clock time the current sequence began; the beat grid counts from here. */
  segmentStart: number;
  loop: number;
  /** Index of the next note of the current sequence still to be scheduled. */
  index: number;
  pending?: { sequence: TimedSequence; bpm: number; boundary: number };
  handlers: PlaybackHandlers;
  /** Wall-clock and audio-clock readings at the last stall check. */
  watch: { wall: number; audio: number };
  /** Audio-clock start times of notes not yet listened for. */
  heard: number[];
  /** Notes in a row that were silent when listened for. */
  silentNotes: number;
}

export class SequencePlayer {
  private generation = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private highlights = new Set<ReturnType<typeof setTimeout>>();
  private run?: Run;
  private readonly lookahead: number;
  private readonly interval: number;
  private readonly leadIn: number;

  constructor(
    private readonly audio: NoteAudio,
    { lookahead = 0.15, interval = 25, leadIn = 0.08 }: PlayerTiming = {},
  ) {
    this.lookahead = lookahead;
    this.interval = interval;
    this.leadIn = leadIn;
  }

  get playing(): boolean {
    return this.run !== undefined;
  }

  /**
   * Stops playing. With `ringOut`, notes already sounding are left to die away naturally
   * instead of being cut off (when the audio engine can do that); notes still waiting are
   * dropped either way.
   */
  stop({ ringOut = false }: { ringOut?: boolean } = {}): void {
    this.generation++;
    this.run = undefined;
    clearTimeout(this.timer);
    for (const timer of this.highlights) clearTimeout(timer);
    this.highlights.clear();
    if (ringOut && this.audio.release) this.audio.release();
    else this.audio.stop();
  }

  async play(sequence: TimedSequence, bpm: number, handlers: PlaybackHandlers): Promise<void> {
    this.stop();
    SequencePlayer.checkTempo(bpm);
    if (sequence.events.length === 0) {
      handlers.onNote(null);
      return;
    }
    const generation = this.generation;
    const fail = (error: unknown) => {
      if (generation !== this.generation) return;
      this.stop();
      handlers.onNote(null);
      handlers.onError(error);
    };
    try {
      await this.audio.prepare();
    } catch (error) {
      fail(error);
      return;
    }
    if (generation !== this.generation) return;
    this.run = {
      generation,
      sequence,
      bpm,
      segmentStart: this.audio.currentTime + this.leadIn,
      loop: 0,
      index: 0,
      handlers,
      watch: { wall: Date.now(), audio: this.audio.currentTime },
      heard: [],
      silentNotes: 0,
    };
    this.schedule(fail);
  }

  /**
   * Changes what is playing without stopping. A new sequence (another chord, box or pattern)
   * waits for the running pattern to finish: the end of its pass, or in a progression the end of
   * the chord sounding. The same sequence at a new tempo takes over on the next beat. A sequence
   * with no notes plays as rests, and playing resumes on the next update. Does nothing if nothing
   * is playing.
   */
  update(sequence: TimedSequence, bpm: number): void {
    const run = this.run;
    if (!run) return;
    SequencePlayer.checkTempo(bpm);
    const pending = run.pending;
    const waiting = pending && pending.sequence !== run.sequence ? pending : undefined;
    if (sequence === (pending?.sequence ?? run.sequence)) {
      // Only the tempo changed: keep a change already waiting for its boundary, else the next beat.
      run.pending = { sequence, bpm, boundary: pending?.boundary ?? this.nextBeat(run) };
      return;
    }
    // A later change replaces one still waiting, at the boundary that one was waiting for.
    run.pending = { sequence, bpm, boundary: waiting?.boundary ?? this.patternEnd(run) };
  }

  /**
   * Where the running pattern ends: the end of the pass under way, or, if its notes belong to
   * parts (the chords of a progression), the end of the part under way. Rests end on the next beat.
   */
  private patternEnd(run: Run): number {
    const { events } = run.sequence;
    if (events.length === 0) return this.nextBeat(run);
    const passStart = run.segmentStart + run.loop * run.sequence.durationSeconds(run.bpm);
    // A pass whose last note has been scheduled is complete: the next pass has not begun.
    if (run.index === 0) return passStart;
    const part = events[run.index - 1].part;
    const next = events.findIndex((event, i) => i >= run.index && event.part !== part);
    return next === -1
      ? passStart + run.sequence.durationSeconds(run.bpm)
      : passStart + events[next].startSeconds(run.bpm);
  }

  private static checkTempo(bpm: number): void {
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('Tempo must be positive');
  }

  /** The first beat of the running grid at or after the next note still to be scheduled. */
  private nextBeat(run: Run): number {
    const now = this.audio.currentTime;
    const { events } = run.sequence;
    const nextNote = events.length
      ? run.segmentStart +
        run.loop * run.sequence.durationSeconds(run.bpm) +
        events[run.index].startSeconds(run.bpm)
      : now;
    const beat = 60 / run.bpm;
    const beats = Math.max(
      0,
      Math.ceil((Math.max(nextNote, now) - run.segmentStart - 1e-6) / beat),
    );
    return run.segmentStart + beats * beat;
  }

  /**
   * The audio clock can keep running while the browser's output has gone silent (Safari does
   * this after a while), which looks like playing. Listen to a note a moment after it starts;
   * if several in a row never come out, throw the audio away and say so.
   */
  private listen(run: Run, now: number): void {
    const level = this.audio.outputLevel;
    if (!level) return;
    while (run.heard.length > 0 && now > run.heard[0] + listenUntil) run.heard.shift();
    if (run.heard.length === 0 || now < run.heard[0] + listenFrom) return;
    run.heard.shift();
    if (level.call(this.audio) > silentLevel) {
      run.silentNotes = 0;
      return;
    }
    if (++run.silentNotes >= silentNotesLimit) {
      this.audio.reset?.();
      throw new AudioStalledError();
    }
  }

  private schedule(fail: (error: unknown) => void): void {
    const run = this.run;
    if (!run || run.generation !== this.generation) return;
    try {
      const now = this.audio.currentTime;
      // The page's timers keep firing even if the browser has frozen the audio, which would look
      // like playing while silent. Notice it, throw the stuck context away, and say so.
      const wall = Date.now();
      const elapsed = (wall - run.watch.wall) / 1000;
      if (elapsed >= stallCheckMs / 1000) {
        if (now - run.watch.audio < elapsed * 0.25) {
          this.audio.reset?.();
          throw new AudioStalledError();
        }
        run.watch = { wall, audio: now };
      }
      this.listen(run, now);
      for (;;) {
        const { events } = run.sequence;
        const time = events.length
          ? run.segmentStart +
            run.loop * run.sequence.durationSeconds(run.bpm) +
            events[run.index].startSeconds(run.bpm)
          : (run.pending?.boundary ?? Infinity);
        // Once the old sequence has nothing left before the boundary, the new one takes over.
        if (run.pending && time >= run.pending.boundary) {
          const { sequence, bpm, boundary } = run.pending;
          run.sequence = sequence;
          run.bpm = bpm;
          run.segmentStart = boundary;
          run.loop = 0;
          run.index = 0;
          run.pending = undefined;
          if (sequence.events.length === 0) {
            // Clear the lit note when the rests begin, not before the last real note has lit.
            const { generation, handlers } = run;
            const timer = setTimeout(
              () => {
                this.highlights.delete(timer);
                if (generation === this.generation) handlers.onNote(null);
              },
              Math.max(0, (boundary - now) * 1000),
            );
            this.highlights.add(timer);
          }
          continue;
        }
        if (time > now + this.lookahead) break;
        const event = events[run.index];
        run.index++;
        if (run.index === events.length) {
          run.index = 0;
          run.loop++;
        }
        // A note more than a moment late (a throttled background tab) is dropped, not bunched up.
        if (time < now - 0.1) continue;
        this.audio.pluck(event.note.midi, Math.max(time, now), event.durationSeconds(run.bpm));
        run.heard.push(Math.max(time, now));
        const { generation, handlers } = run;
        const timer = setTimeout(
          () => {
            this.highlights.delete(timer);
            if (generation === this.generation) handlers.onNote(event);
          },
          Math.max(0, (time - now) * 1000),
        );
        this.highlights.add(timer);
      }
    } catch (error) {
      fail(error);
      return;
    }
    this.timer = setTimeout(() => this.schedule(fail), this.interval);
  }
}
