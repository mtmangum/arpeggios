import type { ArpeggioSequence, SequenceEvent } from '../domain';
import type { NoteAudio } from './NoteAudio';

export interface PlaybackHandlers {
  /** Called as each note sounds. `null` means playback ended without a note to show. */
  onNote: (event: SequenceEvent | null) => void;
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
 */
export class SequencePlayer {
  private generation = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private highlights = new Set<ReturnType<typeof setTimeout>>();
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

  stop(): void {
    this.generation++;
    clearTimeout(this.timer);
    for (const timer of this.highlights) clearTimeout(timer);
    this.highlights.clear();
    this.audio.stop();
  }

  async play(sequence: ArpeggioSequence, bpm: number, handlers: PlaybackHandlers): Promise<void> {
    this.stop();
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('Tempo must be positive');
    const { events } = sequence;
    if (events.length === 0) {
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

    const origin = this.audio.currentTime + this.leadIn;
    const loopSeconds = sequence.durationSeconds(bpm);
    let loop = 0;
    let index = 0;
    const schedule = () => {
      if (generation !== this.generation) return;
      try {
        const now = this.audio.currentTime;
        for (;;) {
          const event = events[index];
          const time = origin + loop * loopSeconds + event.startSeconds(bpm);
          if (time > now + this.lookahead) break;
          index++;
          if (index === events.length) {
            index = 0;
            loop++;
          }
          // A note more than a moment late (a throttled background tab) is dropped, not bunched up.
          if (time < now - 0.1) continue;
          this.audio.pluck(event.note.midi, Math.max(time, now));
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
      this.timer = setTimeout(schedule, this.interval);
    };
    schedule();
  }
}
