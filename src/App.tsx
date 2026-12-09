import { useMemo, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { ChordPalette, type Extension } from './components/ChordPalette';
import { ArpeggioPositionControl, type PositionChoice } from './components/ArpeggioPositionControl';
import { FretboardLegend, FretboardView } from './components/FretboardView';
import { PatternPanel } from './components/PatternPanel';
import { KeyControls } from './components/KeyControls';
import { SelectedChord } from './components/SelectedChord';
import { usePatternPlayback } from './hooks/usePatternPlayback';
import { ArpeggioShape } from './domain';
import { MusicalKey, type Mode } from './theory';

export default function App() {
  const [mode, setMode] = useState<Mode>('major');
  const [keyIndex, setKeyIndex] = useState(0);
  const [extension, setExtension] = useState<Extension>('triads');
  const [degree, setDegree] = useState(0);
  const [position, setPosition] = useState<PositionChoice>('all');
  const playback = usePatternPlayback();
  const key = useMemo(() => new MusicalKey(keyIndex, mode), [keyIndex, mode]);
  const chords = useMemo(
    () => (extension === 'triads' ? key.chords : key.seventhChords),
    [key, extension],
  );
  const chord = chords[degree];
  const shape = useMemo(
    () => (position === 'all' ? undefined : ArpeggioShape.forChord(chord, position)),
    [chord, position],
  );

  return (
    <main>
      <AppHeader />
      <KeyControls
        musicalKey={key}
        onKeyChange={(index, nextMode) => {
          setKeyIndex(index);
          if (nextMode) setMode(nextMode);
        }}
      />
      <div className="workspace">
        <ChordPalette
          musicalKey={key}
          extension={extension}
          selected={chord}
          onExtensionChange={setExtension}
          onSelect={setDegree}
        />
        <SelectedChord chord={chord} />
      </div>
      <section className="panel fretboard-panel" aria-labelledby="fretboard-title">
        <div className="section-heading">
          <h2 id="fretboard-title">{chord.name} across the neck</h2>
          <ArpeggioPositionControl value={position} onChange={setPosition} />
        </div>
        <FretboardLegend chord={chord} />
        <p className="hint shape-summary">
          {shape
            ? `Frets ${shape.window.start}–${shape.window.end}${shape.window.includesOpen ? ' plus open strings' : ''} · ${shape.notes.length} notes in this box`
            : 'Every position of this chord. Click a fret to start a box there, or pick a range.'}
        </p>
        <FretboardView
          chord={chord}
          shape={shape}
          active={playback.active?.note}
          onSelectPosition={setPosition}
        />
      </section>
      <PatternPanel shape={shape} playback={playback} />
      <footer className="site-footer">
        <span>Arpeggio Atlas · Guitar arpeggio reference</span>
        <a href="https://github.com/mtmangum/arpeggios" target="_blank" rel="noreferrer">
          Source on GitHub<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </footer>
    </main>
  );
}
