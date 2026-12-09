import { useRef } from 'react';
import { useFollowActive } from '../hooks/useFollowActive';
import type { PatternPlayback } from '../hooks/usePatternPlayback';
import { NotationView } from './notation/NotationView';
import { TempoControl } from './TempoControl';
import {
  arpeggioPatterns,
  subdivisions,
  tabCell,
  type Subdivision,
  type TimedSequence,
} from '../domain';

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
      <TempoControl tempo={tempo} onChange={onTempoChange} />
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
  fifths,
}: {
  sequence?: TimedSequence;
  /** The key signature to notate in: sharps (positive) or flats (negative). */
  fifths: number;
  tempo: number;
  playback: PatternPlayback;
  emptyMessage: string;
}) {
  // While playing, the tab scrolls to keep the sounding note's column in view. The text is
  // monospace, so a column is the same number of pixels wherever it is.
  const tabRef = useRef<HTMLPreElement>(null);
  useFollowActive(tabRef, playback.active?.index, (card, index) => {
    const line = sequence?.toTab().split('\n')[0];
    if (!sequence || !line) return undefined;
    const style = getComputedStyle(card);
    const padding = parseFloat(style.paddingLeft) || 0;
    const text = card.scrollWidth - padding - (parseFloat(style.paddingRight) || 0);
    const character = text / line.length;
    const cell = tabCell(index, sequence.barStarts);
    return {
      start: padding + cell.column * character,
      end: padding + (cell.column + cell.width) * character,
    };
  });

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
          <div className="readout-pair">
            <pre className="tab" aria-label="Tab" ref={tabRef}>
              {sequence.toTab()}
            </pre>
            <NotationView
              events={sequence.events}
              fifths={fifths}
              labels={sequence.partLabels}
              active={playback.active?.index}
            />
          </div>
          <p className="hint notation-note">Written an octave above where the guitar sounds.</p>
          <p className="chord-notes">
            {sequence.events.map((e) => e.note.tone.note.name).join(' ')}
          </p>
        </>
      )}
    </div>
  );
}
