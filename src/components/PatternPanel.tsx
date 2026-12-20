import { useRef, useState, type ReactNode } from 'react';
import { useFollowActive } from '../hooks/useFollowActive';
import type { PatternPlayback } from '../hooks/usePatternPlayback';
import { NotationView } from './notation/NotationView';
import { TempoControl } from './TempoControl';
import {
  arpeggioPatterns,
  noteStripCell,
  subdivisions,
  tabCell,
  writtenOctaveShift,
  type ArpeggioPattern,
  type Instrument,
  type Subdivision,
  type TimedSequence,
} from '../domain';

/** The patterns in their groups; a group with none of `patterns` is left out. */
const groupsOf = (patterns: readonly ArpeggioPattern[]) =>
  [
    { label: 'Up the box', patterns: patterns.filter((p) => p.kind === 'ladder') },
    { label: 'By string', patterns: patterns.filter((p) => p.kind === 'strings') },
  ].filter((group) => group.patterns.length > 0);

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
  patterns = arpeggioPatterns,
}: {
  /** What Play would play. */
  sequence?: TimedSequence;
  /** The patterns the instrument can play. */
  patterns?: readonly ArpeggioPattern[];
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
          {groupsOf(patterns).map((group) => (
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
        aria-keyshortcuts="Space"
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

type CardName = 'tab' | 'notation';
/** The first card is tab for guitar and note names for piano. */
const cardTitles = (instrument: Instrument): Record<CardName, string> => ({
  tab: instrument === 'keyboard' ? 'Notes' : 'Tab',
  notation: 'Notation',
});

/**
 * A card of the readout with a caption and a button that toggles it to fill the whole row: the
 * other card steps aside, so a long pattern needs less scrolling. On narrow screens the cards
 * already stack at full width, so there is nothing to toggle and both always show.
 */
function ReadoutCard({
  name,
  title,
  expanded,
  hidden,
  onToggle,
  children,
}: {
  name: CardName;
  title: string;
  /** This card is filling the row. */
  expanded: boolean;
  /** The other card is filling the row. */
  hidden: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section
      className={`readout-card ${name}-card${expanded ? ' is-expanded' : ''}${hidden ? ' is-hidden' : ''}`}
    >
      <div className="readout-card-head">
        <span className="readout-card-title">{title}</span>
        <button
          type="button"
          className="expand-button"
          aria-label={`Expand ${title.toLowerCase()}`}
          aria-pressed={expanded}
          onClick={onToggle}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {expanded ? (
              <path d="M3 12h6M6 9l3 3-3 3M21 12h-6M18 9l-3 3 3 3" />
            ) : (
              <path d="M9 12H3M6 9l-3 3 3 3M15 12h6M18 9l3 3-3 3" />
            )}
          </svg>
        </button>
      </div>
      {children}
    </section>
  );
}

/** The tab and notes of what is playing, or why nothing can be. */
export function PatternReadout({
  sequence,
  tempo,
  playback,
  emptyMessage,
  fifths,
  instrument = 'guitar',
}: {
  sequence?: TimedSequence;
  /** Guitar shows tab, the keyboard note names; both write the staff an octave above the sound. */
  instrument?: Instrument;
  /** The key signature to notate in: sharps (positive) or flats (negative). */
  fifths: number;
  tempo: number;
  playback: PatternPlayback;
  emptyMessage: string;
}) {
  const [expanded, setExpanded] = useState<CardName | null>(null);
  const titles = cardTitles(instrument);
  const piano = instrument === 'keyboard';
  const toggle = (name: CardName) => () => setExpanded((now) => (now === name ? null : name));

  // While playing, the tab scrolls to keep the sounding note's column in view. The text is
  // monospace, so a column is the same number of pixels wherever it is.
  const tabRef = useRef<HTMLPreElement>(null);
  useFollowActive(tabRef, playback.active?.index, (card, index) => {
    const line = sequence?.toTab().split('\n')[0];
    if (!sequence || !line) return undefined;
    const style = getComputedStyle(card);
    const padding = parseFloat(style.paddingLeft) || 0;
    const text = card.scrollWidth - padding - (parseFloat(style.paddingRight) || 0);
    // Counted by character, as drawn: a double sharp is one character but two UTF-16 units.
    const character = text / [...line].length;
    const cell = (piano ? noteStripCell : tabCell)(index, sequence.barStarts);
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
            <ReadoutCard
              name="tab"
              title={titles.tab}
              expanded={expanded === 'tab'}
              hidden={expanded === 'notation'}
              onToggle={toggle('tab')}
            >
              <pre
                className={piano ? 'tab note-strip' : 'tab'}
                aria-label={titles.tab}
                ref={tabRef}
              >
                {sequence.toTab()}
              </pre>
            </ReadoutCard>
            <ReadoutCard
              name="notation"
              title={titles.notation}
              expanded={expanded === 'notation'}
              hidden={expanded === 'tab'}
              onToggle={toggle('notation')}
            >
              <NotationView
                events={sequence.events}
                fifths={fifths}
                labels={sequence.partLabels}
                active={playback.active?.index}
                shift={writtenOctaveShift}
              />
            </ReadoutCard>
          </div>
          <p className="hint notation-note">
            {piano
              ? 'Written an octave above where it sounds, as for guitar, so the low notes stay near the staff.'
              : 'Written an octave above where the guitar sounds.'}
          </p>
          <p className="chord-notes">
            {sequence.events.map((e) => e.note.tone.note.name).join(' ')}
          </p>
        </>
      )}
    </div>
  );
}
