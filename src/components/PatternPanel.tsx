import type { PatternPlayback } from '../hooks/usePatternPlayback';
import { guitarVoices } from '../services';
import { arpeggioPatterns, subdivisions, type Subdivision, type TimedSequence } from '../domain';

const groups = [
  { label: 'Up the box', patterns: arpeggioPatterns.filter((p) => p.kind === 'ladder') },
  { label: 'By string', patterns: arpeggioPatterns.filter((p) => p.kind === 'strings') },
];

/** Pattern, rhythm, tempo, and Play: the controls for what the neck plays. */
export function PatternControls({
  sequence,
  patternId,
  subdivision,
  tempo,
  onPatternChange,
  onSubdivisionChange,
  onTempoChange,
  playback,
}: {
  /** What Play would play. */
  sequence?: TimedSequence;
  patternId: string;
  subdivision: Subdivision;
  tempo: number;
  onPatternChange: (id: string) => void;
  onSubdivisionChange: (subdivision: Subdivision) => void;
  onTempoChange: (tempo: number) => void;
  playback: PatternPlayback;
}) {
  const playable = !!sequence && sequence.events.length > 0;
  return (
    <>
      <label>
        Pattern
        <select value={patternId} onChange={(event) => onPatternChange(event.target.value)}>
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.patterns.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        Rhythm
        <select
          value={subdivision}
          onChange={(event) => onSubdivisionChange(event.target.value as Subdivision)}
        >
          {subdivisions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Sound
        <select
          value={playback.voiceId}
          onChange={(event) => playback.setVoice(event.target.value)}
        >
          {guitarVoices.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tempo
        <input
          type="number"
          min={40}
          max={220}
          value={tempo}
          onChange={(event) =>
            onTempoChange(Math.min(220, Math.max(40, Number(event.target.value) || 100)))
          }
        />
      </label>
      <button
        type="button"
        className="play-button"
        disabled={!playable && !playback.playing}
        aria-pressed={playback.playing}
        onClick={() =>
          playback.playing || !sequence ? playback.stop() : playback.play(sequence, tempo)
        }
      >
        {playback.playing ? 'Stop' : 'Play'}
      </button>
    </>
  );
}

/** The tab and notes of what is playing, or why nothing can be. */
export function PatternReadout({
  sequence,
  tempo,
  playback,
  emptyMessage,
}: {
  sequence?: TimedSequence;
  tempo: number;
  playback: PatternPlayback;
  emptyMessage: string;
}) {
  return (
    <div className="pattern-readout">
      {playback.error && (
        <p className="error" role="alert">
          {playback.error}
        </p>
      )}
      {!sequence || sequence.events.length === 0 ? (
        <p className="hint">{emptyMessage}</p>
      ) : (
        <>
          <p className="hint">
            {sequence.events.length} notes · {sequence.totalBeats.toFixed(2).replace(/\.?0+$/, '')}{' '}
            beats · {sequence.durationSeconds(tempo).toFixed(1)} s at {tempo} bpm, then it loops
            {playback.playing && ' · change anything and it carries on'}
          </p>
          <pre className="tab" aria-label="Tab">
            {sequence.toTab()}
          </pre>
          <p className="chord-notes">
            {sequence.events.map((e) => e.note.tone.note.name).join(' ')}
          </p>
        </>
      )}
    </div>
  );
}
