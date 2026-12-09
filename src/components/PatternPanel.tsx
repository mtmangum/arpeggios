import { useEffect, useMemo, useState } from 'react';
import type { PatternPlayback } from '../hooks/usePatternPlayback';
import {
  ArpeggioSequence,
  arpeggioPatterns,
  subdivisions,
  type ArpeggioShape,
  type Subdivision,
} from '../domain';

export function PatternPanel({
  shape,
  playback,
}: {
  shape?: ArpeggioShape;
  playback: PatternPlayback;
}) {
  const [patternId, setPatternId] = useState(arpeggioPatterns[0].id);
  const [subdivision, setSubdivision] = useState<Subdivision>('eighth');
  const [tempo, setTempo] = useState(100);
  const pattern = arpeggioPatterns.find((option) => option.id === patternId) ?? arpeggioPatterns[0];
  const sequence = useMemo(
    () => (shape ? ArpeggioSequence.build(shape, pattern, subdivision) : undefined),
    [shape, pattern, subdivision],
  );

  // Changing the chord, box, pattern, rhythm, or tempo ends playback rather than altering it midway.
  const { stop } = playback;
  useEffect(() => stop, [sequence, tempo, stop]);
  const playable = !!sequence && sequence.events.length > 0;

  return (
    <section className="panel pattern-panel" aria-labelledby="pattern-title">
      <div className="section-heading">
        <h2 id="pattern-title">Pattern</h2>
        <div className="pattern-controls">
          <label>
            Pattern
            <select value={patternId} onChange={(event) => setPatternId(event.target.value)}>
              {arpeggioPatterns.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Rhythm
            <select
              value={subdivision}
              onChange={(event) => setSubdivision(event.target.value as Subdivision)}
            >
              {subdivisions.map((option) => (
                <option key={option.value} value={option.value}>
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
                setTempo(Math.min(220, Math.max(40, Number(event.target.value) || 100)))
              }
            />
          </label>
          <button
            type="button"
            className="play-button"
            disabled={!playable}
            aria-pressed={playback.playing}
            onClick={() =>
              playback.playing || !sequence ? playback.stop() : playback.play(sequence, tempo)
            }
          >
            {playback.playing ? 'Stop' : 'Play'}
          </button>
        </div>
      </div>
      {playback.error && (
        <p className="error" role="alert">
          {playback.error}
        </p>
      )}
      {!sequence ? (
        <p className="hint">Choose a fret range above to see a pattern in that position.</p>
      ) : sequence.events.length === 0 ? (
        <p className="hint">
          This pattern needs a whole chord in the box and doesn’t fit this position. Try another
          position or pattern.
        </p>
      ) : (
        <>
          <p className="hint">
            {sequence.events.length} notes · {sequence.totalBeats.toFixed(2).replace(/\.?0+$/, '')}{' '}
            beats · {sequence.durationSeconds(tempo).toFixed(1)} s at {tempo} bpm, then it loops
          </p>
          <pre className="tab" aria-label="Tab">
            {sequence.toTab()}
          </pre>
          <p className="chord-notes">
            {sequence.events.map((e) => e.note.tone.note.name).join(' ')}
          </p>
        </>
      )}
    </section>
  );
}
