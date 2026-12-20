import { useCallback, useEffect, useRef, useState } from 'react';
import type { SequenceEvent, SoundingNote, TimedSequence } from '../domain';
import {
  AudioEngine,
  AudioStalledError,
  SequencePlayer,
  defaultVoice,
  defaultDivision,
  delaySettings,
  soundById,
  type NoteAudio,
} from '../services';

/** What to tell the user when the audio would not start or stalled. */
function describeAudioError(error: unknown): string {
  if (error instanceof AudioStalledError) return audioStalledMessage;
  const reason = error instanceof Error && error.message ? ` (${error.message})` : '';
  return audioError + reason;
}

/** Time between the notes of a strummed chord, in seconds. */
export const strumGapSeconds = 0.035;

export const audioError =
  'Audio is unavailable. Check that your browser supports Web Audio and allows sound.';
export const audioStalledMessage = 'The browser stopped the audio. Press Play to start it again.';

/** The echo controls. The time is a note value of the tempo, so it follows tempo changes. */
export interface DelayControls {
  /** Whether the echo is on. The other settings are kept while it is off. */
  enabled: boolean;
  /** A `delayDivisions` id. */
  division: string;
  feedback: number;
  mix: number;
}

export const defaultDelay: DelayControls = {
  enabled: false,
  division: defaultDivision.id,
  feedback: 0.4,
  mix: 0.35,
};

export interface PatternPlayback {
  playing: boolean;
  /** The note sounding now, for highlighting. */
  active: SequenceEvent<SoundingNote> | null;
  error: string;
  /** The id of the sound in use: a guitar or piano voice (see `voicesFor`). */
  voiceId: string;
  /** Changes the sound from the next note on, playing or not. */
  setVoice: (id: string) => void;
  delay: DelayControls;
  /** Changes any of the echo controls, playing or not; it takes hold at once. */
  setDelay: (change: Partial<DelayControls>) => void;
  /**
   * Sounds notes once, outside the loop, in the current guitar sound: one note, or several strummed
   * from the first to the last. Call it from a click. It does nothing while a loop is playing, so
   * the other buttons stay quiet over the music, and it never starts or stops a loop. If the browser
   * will not play audio it sets `error`, as Play does.
   */
  /**
   * Sounds notes now, outside the loop. Quiet while a loop is playing, unless `overLoop` (a key
   * pressed on the keyboard, which is playing along rather than choosing something).
   */
  sound: (midis: readonly number[], options?: { overLoop?: boolean }) => void;
  play: (sequence: TimedSequence, bpm: number) => void;
  /**
   * Swaps what is playing without stopping: the change takes hold on the next beat and the loop
   * carries on. Does nothing when stopped, or when the sequence and tempo are already playing.
   */
  update: (sequence: TimedSequence, bpm: number) => void;
  stop: () => void;
}

/**
 * Owns the audio engine and player for the page. Call `play` from a click so audio may start.
 * `tempo` is the tempo in beats per minute, which sets how long a delay echo lasts.
 */
export function usePatternPlayback(
  tempo: number,
  /** Where the sound and echo start, for a page opened from a shared link. */
  initial: { voiceId?: string; delay?: DelayControls } = {},
): PatternPlayback {
  const [audio] = useState<NoteAudio>(() => {
    const engine = new AudioEngine();
    if (initial.voiceId) engine.setVoice?.(soundById(initial.voiceId));
    return engine;
  });
  const [player] = useState(() => new SequencePlayer(audio));
  const [voiceId, setVoiceId] = useState(() => soundById(initial.voiceId ?? defaultVoice.id).id);
  const [delay, setDelayControls] = useState(initial.delay ?? defaultDelay);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<SequenceEvent<SoundingNote> | null>(null);
  const [error, setError] = useState('');
  /** What the player was last given, so an unchanged render does not restart the loop. */
  const current = useRef<{ sequence: TimedSequence; bpm: number } | null>(null);

  const stop = useCallback(() => {
    // Stopping is like lifting the pick: the note that is sounding rings out.
    player.stop({ ringOut: true });
    current.current = null;
    setPlaying(false);
    setActive(null);
  }, [player]);

  const play = useCallback(
    (sequence: TimedSequence, bpm: number) => {
      const fail = (error: unknown) => {
        player.stop();
        current.current = null;
        setPlaying(false);
        setActive(null);
        setError(describeAudioError(error));
      };
      setError('');
      setPlaying(true);
      current.current = { sequence, bpm };
      player.play(sequence, bpm, { onNote: setActive, onError: fail }).catch(fail);
    },
    [player],
  );

  const update = useCallback(
    (sequence: TimedSequence, bpm: number) => {
      const playingNow = current.current;
      if (!playingNow || (playingNow.sequence === sequence && playingNow.bpm === bpm)) return;
      current.current = { sequence, bpm };
      player.update(sequence, bpm);
    },
    [player],
  );

  const sound = useCallback(
    (midis: readonly number[], { overLoop = false }: { overLoop?: boolean } = {}) => {
      // `current` is set from Play until Stop, so this is the loop's state without waiting for a render.
      if (midis.length === 0 || !audio.ensure || (current.current && !overLoop)) return;
      audio
        .ensure()
        .then(() => {
          const start = audio.currentTime + 0.01;
          midis.forEach((midi, index) => audio.pluck(midi, start + index * strumGapSeconds));
          // Audio that plays means any earlier complaint about it is out of date.
          setError('');
        })
        .catch((problem: unknown) => setError(describeAudioError(problem)));
    },
    [audio],
  );

  const setVoice = useCallback(
    (id: string) => {
      const voice = soundById(id);
      audio.setVoice?.(voice);
      setVoiceId(voice.id);
    },
    [audio],
  );

  const setDelay = useCallback(
    (change: Partial<DelayControls>) => setDelayControls((now) => ({ ...now, ...change })),
    [],
  );
  useEffect(() => {
    audio.setDelay?.(
      delay.enabled ? delaySettings(delay.division, tempo, delay.feedback, delay.mix) : undefined,
    );
  }, [audio, delay, tempo]);

  useEffect(() => () => player.stop(), [player]);
  return { playing, active, error, voiceId, setVoice, delay, setDelay, sound, play, update, stop };
}
