import { useMemo, useRef } from 'react';
import { useFollowActive } from '../../hooks/useFollowActive';
import { writtenOctaveShift, type SequenceEvent, type SoundingNote } from '../../domain';
import { glyphs, type Glyph } from './glyphs';
import {
  barlineThickness,
  layoutNotation,
  ledgerExtension,
  noteheadWidth,
  space,
  staffLineThickness,
  stemThickness,
  thickBarlineThickness,
  yOfStep,
} from './layout';

/** A music symbol at a position, scaled from staff spaces to pixels. */
function Symbol({ glyph, x, y }: { glyph: Glyph; x: number; y: number }) {
  return <path d={glyph.d} transform={`translate(${x} ${y}) scale(${space})`} />;
}

const accidentalGlyphs = {
  '-2': glyphs.accidentalDoubleFlat,
  '-1': glyphs.accidentalFlat,
  '0': glyphs.accidentalNatural,
  '1': glyphs.accidentalSharp,
  '2': glyphs.accidentalDoubleSharp,
} as const;

/** Where a flag glyph's origin sits against the tip of its stem (Bravura's stem anchors). */
const flagGlyphs = {
  up: [
    { glyph: glyphs.flag8thUp, dy: -0.04 * space },
    { glyph: glyphs.flag16thUp, dy: -0.088 * space },
  ],
  down: [
    { glyph: glyphs.flag8thDown, dy: 0.132 * space },
    { glyph: glyphs.flag16thDown, dy: 0.128 * space },
  ],
} as const;

/**
 * The sequence in standard notation on a treble staff, written an octave above where a guitar
 * sounds. Drawn with Bravura music glyphs (SIL Open Font License) as SVG paths, so it looks the
 * same on every device with no font to load.
 */
export function NotationView({
  events,
  fifths,
  labels,
  active,
  shift = writtenOctaveShift,
}: {
  events: readonly SequenceEvent<SoundingNote>[];
  /** Key signature: sharps (positive) or flats (negative). */
  fifths: number;
  /** Text over the first note of each part, such as the chords of a progression. */
  labels?: readonly string[];
  /** Index of the note sounding now. */
  active?: number | null;
  /** Semitones it is written above where it sounds: an octave for guitar, none for piano. */
  shift?: number;
}) {
  const layout = useMemo(
    () => layoutNotation({ events, fifths, labels, shift }),
    [events, fifths, labels, shift],
  );
  const staffSteps = [0, 2, 4, 6, 8];

  // While playing, the card scrolls to keep the sounding note in view.
  const cardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useFollowActive(cardRef, active, (card, index) => {
    const note = layout.notes.find((candidate) => candidate.index === index);
    const svg = svgRef.current;
    if (!note || !svg) return undefined;
    const origin =
      svg.getBoundingClientRect().left - card.getBoundingClientRect().left + card.scrollLeft;
    return { start: origin + note.x, end: origin + note.x + noteheadWidth };
  });

  return (
    <div className="notation-scroll" ref={cardRef}>
      <svg
        ref={svgRef}
        className="notation"
        width={layout.width}
        height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="img"
        aria-label={`Standard notation: ${events.map((e) => e.note.tone.note.name).join(' ')}, written an octave above where the guitar sounds`}
      >
        <g transform={`translate(0 ${layout.offsetY})`}>
          <g className="staff" stroke="currentColor" strokeWidth={staffLineThickness}>
            {staffSteps.map((step) => (
              <line
                key={step}
                x1={layout.staff.x1}
                x2={layout.staff.x2}
                y1={yOfStep(step)}
                y2={yOfStep(step)}
              />
            ))}
          </g>

          <g fill="currentColor">
            <Symbol glyph={glyphs.gClef} x={layout.clef.x} y={layout.clef.y} />
            {layout.signature.map((mark, i) => (
              <Symbol
                key={i}
                glyph={mark.alter === 1 ? glyphs.accidentalSharp : glyphs.accidentalFlat}
                x={mark.x}
                y={mark.y}
              />
            ))}
            <Symbol
              glyph={glyphs.timeSig4}
              x={layout.timeSignature.x}
              y={layout.timeSignature.yTop}
            />
            <Symbol
              glyph={glyphs.timeSig4}
              x={layout.timeSignature.x}
              y={layout.timeSignature.yBottom}
            />
          </g>

          <g stroke="currentColor" strokeWidth={barlineThickness}>
            {layout.barlines.map((x) => (
              <line key={x} x1={x} x2={x} y1={yOfStep(8)} y2={yOfStep(0)} />
            ))}
            <line x1={layout.end.thinX} x2={layout.end.thinX} y1={yOfStep(8)} y2={yOfStep(0)} />
            <line
              x1={layout.end.thickX}
              x2={layout.end.thickX}
              y1={yOfStep(8)}
              y2={yOfStep(0)}
              strokeWidth={thickBarlineThickness}
            />
          </g>
          <g fill="currentColor">
            <Symbol glyph={glyphs.repeatDot} x={layout.end.dotX - 0.2 * space} y={yOfStep(3)} />
            <Symbol glyph={glyphs.repeatDot} x={layout.end.dotX - 0.2 * space} y={yOfStep(5)} />
          </g>

          <g stroke="currentColor" strokeWidth={staffLineThickness * 1.2}>
            {layout.notes.flatMap((note) =>
              note.ledgers.map((step) => (
                <line
                  key={`${note.index}:${step}`}
                  x1={note.x - ledgerExtension}
                  x2={note.x + noteheadWidth + ledgerExtension}
                  y1={yOfStep(step)}
                  y2={yOfStep(step)}
                />
              )),
            )}
          </g>

          <g fill="currentColor">
            {layout.beams.map((beam, i) => (
              <polygon key={i} points={beam.points.map((p) => p.join(',')).join(' ')} />
            ))}
            {layout.tuplets.map((tuplet) => (
              <Symbol key={tuplet.x} glyph={glyphs.tuplet3} x={tuplet.x} y={tuplet.y} />
            ))}
          </g>

          {layout.notes.map((note) => {
            const flag =
              note.stem && note.flags > 0
                ? flagGlyphs[note.stem.direction][note.flags - 1]
                : undefined;
            return (
              <g
                key={note.index}
                fill="currentColor"
                className={`note${active === note.index ? ' is-active' : ''}`}
                data-index={note.index}
              >
                <Symbol glyph={glyphs.noteheadBlack} x={note.x} y={note.y} />
                {note.accidental && (
                  <Symbol
                    glyph={
                      accidentalGlyphs[
                        String(note.accidental.alter) as keyof typeof accidentalGlyphs
                      ]
                    }
                    x={note.accidental.x}
                    y={note.y}
                  />
                )}
                {note.stem && (
                  <line
                    x1={note.stem.x}
                    x2={note.stem.x}
                    y1={note.stem.y1}
                    y2={note.stem.y2}
                    stroke="currentColor"
                    strokeWidth={stemThickness}
                  />
                )}
                {flag && note.stem && (
                  <Symbol
                    glyph={flag.glyph}
                    x={note.stem.x - stemThickness / 2}
                    y={note.stem.y2 + flag.dy}
                  />
                )}
              </g>
            );
          })}

          {layout.labels.map((label) => (
            <text key={label.x} className="notation-label" x={label.x} y={label.y}>
              {label.text}
            </text>
          ))}
        </g>
      </svg>
    </div>
  );
}
