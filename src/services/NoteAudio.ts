import type { DelaySettings } from './delay';
import type { Voice } from './voices';

/** Contract between the sequencer and a sound source, independent of the browser audio engine. */
export interface NoteAudio {
  /** The audio clock, in seconds. `pluck` times are on this clock. */
  readonly currentTime: number;
  /** Creates and resumes the audio context. Browsers require a user gesture before this works. */
  prepare(): Promise<void>;
  /**
   * Makes sure there is a running audio context for a sound played outside the sequencer, such as
   * a click on a chord button, without restarting one that is already running (a loop may be
   * using it). Like `prepare`, it must be called straight from a click or key press. Optional.
   */
  ensure?(): Promise<void>;
  /**
   * Starts a note at an audio-clock time (never earlier than `currentTime`). `duration`, in
   * seconds, is how long the note is held: a sustained sound such as the organ stops then, while
   * a plucked or struck one rings on by itself.
   */
  pluck(midi: number, time: number, duration?: number): void;
  /** Changes the sound of notes plucked from now on; notes already sounding are left alone. */
  setVoice?(voice: Voice): void;
  /**
   * The loudest sample of what is being sent to the speakers right now, 0 for silence. Lets the
   * player notice output that has gone silent while the clock still runs, which Safari can do.
   * Optional; without it the check is skipped.
   */
  outputLevel?(): number;
  /**
   * Sets the echo effect, or turns it off with `undefined`. Takes hold at once, including while
   * playing. Echoes already in the delay line carry on when it is turned off. Optional.
   */
  setDelay?(delay: DelaySettings | undefined): void;
  /**
   * Cancels notes that have not started sounding yet but lets the ones already sounding ring out
   * to their natural end, as when a player stops picking. Optional; without it, `stop` is used.
   */
  release?(): void;
  /** Silences everything now, including notes scheduled but not yet sounding. */
  stop(): void;
  /**
   * Throws away the audio context, which the browser has stalled or stopped, so that the next
   * `prepare` builds a fresh one. Safari in particular can leave a context permanently stuck.
   */
  reset?(): void;
}
