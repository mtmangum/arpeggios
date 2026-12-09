import { useCallback, useEffect, useRef, useState } from 'react';
import type { SequenceEvent, TimedSequence } from '../domain';
import {
  AudioEngine,
  AudioStalledError,
  SequencePlayer,
  defaultVoice,
  voiceById,
  type NoteAudio,
} from '../services';

export const audioError =
  'Audio is unavailable. Check that your browser supports Web Audio and allows sound.';
export const audioStalledMessage = 'The browser stopped the audio. Press Play to start it again.';

export interface PatternPlayback {
  playing: boolean;
  /** The note sounding now, for highlighting. */
  active: SequenceEvent | null;
  error: string;
  /** The id of the guitar sound in use (see `guitarVoices`). */
  voiceId: string;
  /** Changes the sound from the next note on, playing or not. */
  setVoice: (id: string) => void;
  play: (sequence: TimedSequence, bpm: number) => void;
  /**
   * Swaps what is playing without stopping: the change takes hold on the next beat and the loop
   * carries on. Does nothing when stopped, or when the sequence and tempo are already playing.
   */
  update: (sequence: TimedSequence, bpm: number) => void;
  stop: () => void;
}

/** Owns the audio engine and player for the page. Call `play` from a click so audio may start. */
export function usePatternPlayback(): PatternPlayback {
  const [audio] = useState<NoteAudio>(() => new AudioEngine());
  const [player] = useState(() => new SequencePlayer(audio));
  const [voiceId, setVoiceId] = useState(defaultVoice.id);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<SequenceEvent | null>(null);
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
        if (error instanceof AudioStalledError) {
          setError(audioStalledMessage);
          return;
        }
        const reason = error instanceof Error && error.message ? ` (${error.message})` : '';
        setError(audioError + reason);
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

  const setVoice = useCallback(
    (id: string) => {
      const voice = voiceById(id);
      audio.setVoice?.(voice);
      setVoiceId(voice.id);
    },
    [audio],
  );

  useEffect(() => () => player.stop(), [player]);
  return { playing, active, error, voiceId, setVoice, play, update, stop };
}
