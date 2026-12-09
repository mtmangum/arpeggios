/** Contract between the sequencer and a sound source, independent of the browser audio engine. */
export interface NoteAudio {
  /** The audio clock, in seconds. `pluck` times are on this clock. */
  readonly currentTime: number;
  /** Creates and resumes the audio context. Browsers require a user gesture before this works. */
  prepare(): Promise<void>;
  /** Starts a plucked note at an audio-clock time (never earlier than `currentTime`). */
  pluck(midi: number, time: number): void;
  /** Silences everything now, including notes scheduled but not yet sounding. */
  stop(): void;
  /**
   * Throws away the audio context, which the browser has stalled or stopped, so that the next
   * `prepare` builds a fresh one. Safari in particular can leave a context permanently stuck.
   */
  reset?(): void;
}
