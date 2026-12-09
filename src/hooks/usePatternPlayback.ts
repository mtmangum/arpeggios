import { useCallback, useEffect, useState } from 'react';
import type { ArpeggioSequence, SequenceEvent } from '../domain';
import { AudioEngine, SequencePlayer } from '../services';

export const audioError =
  'Audio is unavailable. Check that your browser supports Web Audio and allows sound.';

export interface PatternPlayback {
  playing: boolean;
  /** The note sounding now, for highlighting. */
  active: SequenceEvent | null;
  error: string;
  play: (sequence: ArpeggioSequence, bpm: number) => void;
  stop: () => void;
}

/** Owns the audio engine and player for the page. Call `play` from a click so audio may start. */
export function usePatternPlayback(): PatternPlayback {
  const [player] = useState(() => new SequencePlayer(new AudioEngine()));
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<SequenceEvent | null>(null);
  const [error, setError] = useState('');

  const stop = useCallback(() => {
    player.stop();
    setPlaying(false);
    setActive(null);
  }, [player]);

  const play = useCallback(
    (sequence: ArpeggioSequence, bpm: number) => {
      const fail = (error: unknown) => {
        player.stop();
        setPlaying(false);
        setActive(null);
        const reason = error instanceof Error && error.message ? ` (${error.message})` : '';
        setError(audioError + reason);
      };
      setError('');
      setPlaying(true);
      player.play(sequence, bpm, { onNote: setActive, onError: fail }).catch(fail);
    },
    [player],
  );

  useEffect(() => () => player.stop(), [player]);
  return { playing, active, error, play, stop };
}
