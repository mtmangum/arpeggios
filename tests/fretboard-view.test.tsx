import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FretboardLegend, FretboardView } from '../src/components/FretboardView';
import { ArpeggioShape, Fretboard } from '../src/domain';
import { Chord, MusicalKey, Note } from '../src/theory';

const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

describe('FretboardView', () => {
  it('draws one dot per chord-tone position, colored by role', () => {
    const chord = new MusicalKey(0, 'major').seventhChords[4]; // G7
    const html = renderToStaticMarkup(<FretboardView chord={chord} />);
    const notes = new Fretboard().chordNotes(chord);
    for (const [role, cls] of [
      ['R', 'tone-root'],
      ['3', 'tone-third'],
      ['5', 'tone-fifth'],
      ['7', 'tone-seventh'],
    ] as const) {
      expect(count(html, new RegExp(`class="${cls}"`, 'g')), role).toBe(
        notes.filter((n) => n.tone.role === role).length,
      );
    }
    expect(html).toContain('G7 on the fretboard: G, B, D, F');
  });

  it('draws a wire for every fret plus the nut, and six strings', () => {
    const chord = new Chord(new Note('C'), 'major', 'I');
    const html = renderToStaticMarkup(<FretboardView chord={chord} />);
    expect(count(html, /class="fret"/g)).toBe(22);
    expect(count(html, /class="nut"/g)).toBe(1);
    expect(count(html, /class="string"/g)).toBe(6);
  });

  it('has no seventh dots for a triad, and the legend lists the tones with spelling', () => {
    const chord = new MusicalKey(7, 'major').chords[0]; // D♭
    expect(renderToStaticMarkup(<FretboardView chord={chord} />)).not.toContain('tone-seventh');
    const legend = renderToStaticMarkup(<FretboardLegend chord={chord} />);
    expect(legend).toContain('R root · D♭');
    expect(legend).toContain('5 fifth · A♭');
    expect(legend).not.toContain('seventh');
  });
});

describe('FretboardView with an arpeggio shape', () => {
  it('highlights the window and dims only the notes outside the box', () => {
    const chord = new Chord(new Note('C'), 'major', 'I');
    const shape = ArpeggioShape.forChord(chord, 1);
    const html = renderToStaticMarkup(<FretboardView chord={chord} shape={shape} />);
    expect(count(html, /class="window"/g)).toBe(1);
    const all = new Fretboard().chordNotes(chord).length;
    expect(count(html, /class="is-dim"/g)).toBe(all - shape.notes.length);
    expect(html).toContain('C arpeggio, frets 1 to 4: E, G, C, E, G, C, E, G');
  });
  it('shows no window or dimming without a shape', () => {
    const html = renderToStaticMarkup(
      <FretboardView chord={new Chord(new Note('C'), 'major', 'I')} />,
    );
    expect(html).not.toContain('class="window"');
    expect(html).not.toContain('is-dim');
  });
});

describe('FretboardView click areas', () => {
  it('has none unless asked, so a plain view is not interactive', () => {
    const chord = new Chord(new Note('C'), 'major', 'I');
    expect(renderToStaticMarkup(<FretboardView chord={chord} />)).not.toContain('class="hit"');
    expect(
      renderToStaticMarkup(<FretboardView chord={chord} onSelectPosition={() => undefined} />),
    ).toContain('class="hit"');
  });
});
