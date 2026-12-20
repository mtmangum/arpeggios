import { useEffect, useMemo, useRef, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { ChordPalette, type Extension } from './components/ChordPalette';
import { FretboardLegend, FretboardView } from './components/FretboardView';
import { CopyLinkButton } from './components/CopyLinkButton';
import { EffectsMenu } from './components/EffectsMenu';
import { PatternControls, PatternReadout } from './components/PatternPanel';
import { KeyControls, type View } from './components/KeyControls';
import { ProgressionPanel } from './components/ProgressionPanel';
import { SelectedChord } from './components/SelectedChord';
import { parseShareState, type ShareState } from './config/shareUrl';
import { usePatternPlayback } from './hooks/usePatternPlayback';
import { readStoredTheme, useTheme } from './hooks/useTheme';
import { useShareUrl } from './hooks/useShareUrl';
import { usePlayPauseKey } from './hooks/usePlayPauseKey';
import { useStartOnGesture } from './hooks/useStartOnGesture';
import {
  ArpeggioSequence,
  ArpeggioShape,
  ProgressionPlan,
  areaStarts,
  arpeggioPatterns,
  keySignature,
  defaultSpan,
  type Subdivision,
  type TimedSequence,
} from './domain';
import { MusicalKey, Progression, type Mode } from './theory';

function describeBox(shape: ArpeggioShape): string {
  const { window } = shape;
  return `Frets ${window.start}–${window.end}${window.includesOpen ? ' plus open strings' : ''}`;
}

/** The MIDI notes to strum for a chord in its box, low to high. */
const strum = (shape: ArpeggioShape) => shape.voicing.map((note) => note.midi);

/** The key's tonic in the octave from C3 to B3, a comfortable pitch for a single note. */
const tonicMidi = (key: MusicalKey) => 48 + key.root.pitchClass;

/** Which box of the neck to show and play: every position, or the one starting at this fret. */
type PositionChoice = number | 'all';

export default function App() {
  // A link opens the page as it was shared; anything missing or invalid is the default.
  const [initial] = useState(() =>
    parseShareState(typeof window === 'undefined' ? '' : window.location.search, readStoredTheme()),
  );
  const theme = useTheme(initial.theme);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [keyIndex, setKeyIndex] = useState(initial.keyIndex);
  const [extension, setExtension] = useState<Extension>(initial.extension);
  const [degree, setDegree] = useState(initial.degree);
  const [position, setPosition] = useState<PositionChoice>(initial.position);
  /** The box Play uses while the neck shows every position: the last one chosen. */
  const [lastBox, setLastBox] = useState(initial.lastBox);
  const [view, setView] = useState<View>(initial.view);
  const [progressionIndex, setProgressionIndex] = useState(initial.progressionIndex);
  const [focusStep, setFocusStep] = useState(initial.focusStep);
  /** In progression view: the start the neck was clicked at, to keep every box near it. */
  const [area, setArea] = useState<number | null>(initial.area);
  const [patternId, setPatternId] = useState(initial.patternId);
  const [subdivision, setSubdivision] = useState<Subdivision>(initial.subdivision);
  const [tempo, setTempo] = useState(initial.tempo);
  const playback = usePatternPlayback(tempo, {
    voiceId: initial.voiceId,
    delay: initial.delay,
  });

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
  const starts = useMemo(() => (area === null ? undefined : areaStarts(area)), [area]);
  const plan = useMemo(() => {
    if (view !== 'progression') return undefined;
    try {
      return ProgressionPlan.build(
        progressions[progressionIndex],
        pattern,
        subdivision,
        undefined,
        undefined,
        undefined,
        starts,
      );
    } catch {
      return undefined;
    }
  }, [view, progressions, progressionIndex, pattern, subdivision, starts]);
  /** The frets the chosen area covers, for the neck and the messages. */
  const region = starts && { start: starts.min, end: starts.max + defaultSpan - 1 };

  const sequence: TimedSequence | undefined = view === 'chord' ? chordSequence : plan?.sequence;
  const { playing, active, update, stop } = playback;

  // A link with play=yes waits for the first tap or key press (browsers do not allow audio before
  // one) and then starts. Until then the address keeps asking for playback.
  const [armed, setArmed] = useState(initial.play);
  const latest = useRef({ sequence, tempo });
  latest.current = { sequence, tempo };
  useStartOnGesture(
    armed,
    () => {
      const { sequence: now, tempo: bpm } = latest.current;
      if (now && now.events.length > 0) playback.play(now, bpm);
    },
    () => setArmed(false),
  );

  // Space plays and pauses, like the Play button. Not while a link is waiting for its first
  // gesture: that gesture starts playback, and this would stop it again.
  usePlayPauseKey(() => {
    const { sequence: now, tempo: bpm } = latest.current;
    if (playing) stop();
    else if (now && now.events.length > 0) playback.play(now, bpm);
  }, !armed);

  // The address bar follows the page, so its link can be shared as it is.
  const shareState: ShareState = {
    view,
    keyIndex,
    mode,
    extension,
    degree,
    position,
    lastBox,
    progressionIndex,
    area,
    focusStep,
    patternId,
    subdivision,
    tempo,
    voiceId: playback.voiceId,
    theme: theme.preference,
    play: playing || armed,
    delay: playback.delay,
  };
  useShareUrl(shareState);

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

  // Clicking the neck starts a box there; clicking the box that is already chosen goes back to
  // showing every position.
  const choosePosition = (start: number) => {
    if (position === start) {
      setPosition('all');
      return;
    }
    setPosition(start);
    setLastBox(start);
  };

  // In a progression the click chooses an area rather than a box: every chord's box is then
  // picked inside it. Clicking the chosen area again lets the app choose freely.
  const chooseArea = (start: number) => setArea((now) => (now === start ? null : start));

  const summary = inProgression
    ? region
      ? `${describeBox(step.shape)} · every box kept within frets ${region.start}–${region.end} · click the area again to let the app choose · rings mark the guide tones`
      : `${describeBox(step.shape)} · boxes chosen to keep your hand close · rings mark the guide tones · click the neck to keep them in one area`
    : position === 'all'
      ? `Every position shown · Play uses ${describeBox(playShape).toLowerCase()} · click a fret to start a box`
      : `${describeBox(playShape)} · ${playShape.notes.length} notes in this box · click it again to show every position`;

  const emptyMessage =
    view === 'progression'
      ? region
        ? `This pattern doesn’t fit every chord within frets ${region.start}–${region.end}. Click the area again to let the app choose, or try another pattern.`
        : 'This pattern doesn’t fit every chord of the progression. Try another pattern.'
      : 'This pattern needs notes this box doesn’t have (a whole chord, or the right strings), so it doesn’t fit here. Try another position or pattern.';

  return (
    <main>
      <AppHeader theme={theme} actions={<CopyLinkButton state={shareState} />} />
      <KeyControls
        musicalKey={key}
        view={view}
        onViewChange={setView}
        onKeyChange={(index, nextMode) => {
          setKeyIndex(index);
          if (nextMode) setMode(nextMode);
          // A key button sounds the key's tonic; the major/minor switch is silent.
          else playback.sound([tonicMidi(new MusicalKey(index, mode))]);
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
            onSelectStep={(index) => {
              setFocusStep(index);
              if (plan) playback.sound(strum(plan.steps[index].shape));
            }}
          />
        ) : (
          <ChordPalette
            musicalKey={key}
            extension={extension}
            selected={chord}
            onExtensionChange={setExtension}
            onSelect={(index) => {
              setDegree(index);
              playback.sound(strum(ArpeggioShape.forChord(chords[index], boxStart)));
            }}
          />
        )}
        <SelectedChord
          chord={chord}
          shape={inProgression ? step.shape : playShape}
          onSoundTone={(midi) => playback.sound([midi])}
          progression={inProgression && plan ? { plan, index: stepIndex } : undefined}
        />
      </div>
      <section className="panel fretboard-panel" aria-labelledby="fretboard-title">
        <div className="section-heading">
          <h2 id="fretboard-title">{chord.name} across the neck</h2>
          <EffectsMenu playback={playback} />
        </div>
        <div className="pattern-controls" role="group" aria-label="Pattern and playback">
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
        {armed && (
          <p className="hint" role="status">
            This link starts playing: tap or press anywhere to begin.
          </p>
        )}
        <FretboardLegend chord={chord} />
        <p className="hint shape-summary">{summary}</p>
        <FretboardView
          chord={chord}
          shape={shape}
          active={playback.active?.note}
          marked={marked}
          onSelectPosition={view === 'chord' ? choosePosition : chooseArea}
          {...(view === 'progression' && {
            chosenStart: area,
            region,
            previewWindow: (start: number) => {
              const range = areaStarts(start);
              return { start: range.min, end: range.max + defaultSpan - 1 };
            },
          })}
        />
        <PatternReadout
          sequence={sequence}
          tempo={tempo}
          playback={playback}
          emptyMessage={emptyMessage}
          fifths={keySignature(key)}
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
