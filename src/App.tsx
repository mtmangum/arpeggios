import { useEffect, useMemo, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { ChordPalette, type Extension } from './components/ChordPalette';
import { ArpeggioPositionControl, type PositionChoice } from './components/ArpeggioPositionControl';
import { FretboardLegend, FretboardView } from './components/FretboardView';
import { PatternControls, PatternReadout } from './components/PatternPanel';
import { KeyControls, type View } from './components/KeyControls';
import { ProgressionPanel } from './components/ProgressionPanel';
import { SelectedChord } from './components/SelectedChord';
import { usePatternPlayback } from './hooks/usePatternPlayback';
import {
  ArpeggioSequence,
  ArpeggioShape,
  ProgressionPlan,
  arpeggioPatterns,
  type Subdivision,
  type TimedSequence,
} from './domain';
import { MusicalKey, Progression, type Mode } from './theory';

function describeBox(shape: ArpeggioShape): string {
  const { window } = shape;
  return `Frets ${window.start}–${window.end}${window.includesOpen ? ' plus open strings' : ''}`;
}

export default function App() {
  const [mode, setMode] = useState<Mode>('major');
  const [keyIndex, setKeyIndex] = useState(0);
  const [extension, setExtension] = useState<Extension>('triads');
  const [degree, setDegree] = useState(0);
  const [position, setPosition] = useState<PositionChoice>('all');
  /** The box Play uses while the neck shows every position: the last one chosen. */
  const [lastBox, setLastBox] = useState(1);
  const [view, setView] = useState<View>('chord');
  const [progressionIndex, setProgressionIndex] = useState(0);
  const [focusStep, setFocusStep] = useState(0);
  const [patternId, setPatternId] = useState(arpeggioPatterns[0].id);
  const [subdivision, setSubdivision] = useState<Subdivision>('eighth');
  const [tempo, setTempo] = useState(100);
  const playback = usePatternPlayback();

  const key = useMemo(() => new MusicalKey(keyIndex, mode), [keyIndex, mode]);
  const chords = useMemo(
    () => (extension === 'triads' ? key.chords : key.seventhChords),
    [key, extension],
  );
  const pattern = arpeggioPatterns.find((option) => option.id === patternId) ?? arpeggioPatterns[0];

  // A single chord: the box on the neck, or the last one chosen while every position is shown.
  const singleChord = chords[degree];
  const boxStart = position === 'all' ? lastBox : position;
  const playShape = useMemo(
    () => ArpeggioShape.forChord(singleChord, boxStart),
    [singleChord, boxStart],
  );
  const chordSequence = useMemo(
    () => ArpeggioSequence.build(playShape, pattern, subdivision),
    [playShape, pattern, subdivision],
  );

  // A progression: the cheapest path of boxes through the chords, built only when it is in view.
  const progressions = useMemo(() => Progression.forKey(key, extension), [key, extension]);
  const plan = useMemo(() => {
    if (view !== 'progression') return undefined;
    try {
      return ProgressionPlan.build(progressions[progressionIndex], pattern, subdivision);
    } catch {
      return undefined;
    }
  }, [view, progressions, progressionIndex, pattern, subdivision]);

  const sequence: TimedSequence | undefined = view === 'chord' ? chordSequence : plan?.sequence;
  const { playing, active, update, stop } = playback;

  // Anything that changes what plays is handed to the running loop, which takes it up on the next
  // beat, so there is no need to stop and start again to experiment. With nothing left to play
  // (a pattern that fits no box of a chord in the progression), playback ends.
  useEffect(() => {
    if (!playing) return;
    if (sequence) update(sequence, tempo);
    else stop();
  }, [playing, sequence, tempo, update, stop]);

  // The chord of the progression that is sounding, so the neck follows along.
  const [livePart, setLivePart] = useState<number | null>(null);
  useEffect(() => {
    if (!playing) setLivePart(null);
    else if (active) setLivePart(active.part);
  }, [playing, active]);

  const step = plan && plan.steps[Math.min(livePart ?? focusStep, plan.steps.length - 1)];
  const stepIndex = plan && step ? plan.steps.indexOf(step) : 0;
  const inProgression = view === 'progression' && !!step;
  const chord = inProgression ? step.chord : singleChord;
  const shape = inProgression ? step.shape : position === 'all' ? undefined : playShape;
  const marked = useMemo(() => {
    if (!plan || !inProgression) return [];
    const outgoing = plan.guideTones[stepIndex];
    const incoming = plan.guideTones[(stepIndex - 1 + plan.steps.length) % plan.steps.length];
    return [outgoing?.seventh, incoming?.third].filter((note) => !!note);
  }, [plan, inProgression, stepIndex]);

  const choosePosition = (choice: PositionChoice) => {
    setPosition(choice);
    if (choice !== 'all') setLastBox(choice);
  };

  const summary = inProgression
    ? `${describeBox(step.shape)} · boxes chosen to keep your hand close · rings mark the guide tones`
    : position === 'all'
      ? `Every position shown · Play uses ${describeBox(playShape).toLowerCase()} · click a fret to start a box`
      : `${describeBox(playShape)} · ${playShape.notes.length} notes in this box`;

  const emptyMessage =
    view === 'progression'
      ? 'This pattern doesn’t fit every chord of the progression. Try another pattern.'
      : 'This pattern needs notes this box doesn’t have (a whole chord, or the right strings), so it doesn’t fit here. Try another position or pattern.';

  return (
    <main>
      <AppHeader />
      <KeyControls
        musicalKey={key}
        view={view}
        onViewChange={setView}
        onKeyChange={(index, nextMode) => {
          setKeyIndex(index);
          if (nextMode) setMode(nextMode);
        }}
      />
      <div className="workspace">
        {view === 'progression' ? (
          <ProgressionPanel
            musicalKey={key}
            extension={extension}
            progressions={progressions}
            progressionIndex={progressionIndex}
            plan={plan}
            shown={stepIndex}
            playing={playing}
            onExtensionChange={setExtension}
            onProgressionChange={(index) => {
              setProgressionIndex(index);
              setFocusStep(0);
            }}
            onSelectStep={setFocusStep}
          />
        ) : (
          <ChordPalette
            musicalKey={key}
            extension={extension}
            selected={chord}
            onExtensionChange={setExtension}
            onSelect={setDegree}
          />
        )}
        <SelectedChord chord={chord} />
      </div>
      <section className="panel fretboard-panel" aria-labelledby="fretboard-title">
        <div className="section-heading">
          <h2 id="fretboard-title">{chord.name} across the neck</h2>
        </div>
        <div className="pattern-controls" role="group" aria-label="Box, pattern, and playback">
          {view === 'chord' && (
            <ArpeggioPositionControl value={position} onChange={choosePosition} />
          )}
          <PatternControls
            sequence={sequence}
            patternId={patternId}
            subdivision={subdivision}
            tempo={tempo}
            onPatternChange={setPatternId}
            onSubdivisionChange={setSubdivision}
            onTempoChange={setTempo}
            playback={playback}
          />
        </div>
        <FretboardLegend chord={chord} />
        <p className="hint shape-summary">{summary}</p>
        <FretboardView
          chord={chord}
          shape={shape}
          active={playback.active?.note}
          marked={marked}
          onSelectPosition={view === 'chord' ? choosePosition : undefined}
        />
        <PatternReadout
          sequence={sequence}
          tempo={tempo}
          playback={playback}
          emptyMessage={emptyMessage}
        />
      </section>
      <footer className="site-footer">
        <span>Arpeggio Atlas · Guitar arpeggio reference</span>
        <a href="https://github.com/mtmangum/arpeggios" target="_blank" rel="noreferrer">
          Source on GitHub<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </footer>
    </main>
  );
}
