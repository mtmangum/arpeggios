import { useState } from 'react';
import {
  Fretboard,
  defaultSpan,
  windowStartAt,
  type ArpeggioShape,
  type ChordRole,
} from '../domain';
import type { Chord } from '../theory';
import {
  boardHeight,
  doubleInlays,
  fretX,
  geometry,
  noteX,
  singleInlays,
  stringY,
  windowBounds,
} from './fretboardGeometry';

const roleClass: Record<ChordRole, string> = {
  R: 'tone-root',
  // A sus chord's 2nd or 4th stands in the third's place, so it takes the third's colour.
  '2': 'tone-third',
  '3': 'tone-third',
  '4': 'tone-third',
  '5': 'tone-fifth',
  '7': 'tone-seventh',
  '9': 'tone-ninth',
};
const roleName: Record<ChordRole, string> = {
  R: 'root',
  '2': 'second',
  '3': 'third',
  '4': 'fourth',
  '5': 'fifth',
  '7': 'seventh',
  '9': 'ninth',
};
const stringNames = ['E', 'A', 'D', 'G', 'B', 'E'];

export function FretboardLegend({ chord }: { chord: Chord }) {
  return (
    <p className="hint tone-legend">
      {Fretboard.tones(chord).map(({ role, note }) => (
        <span key={role}>
          <i className={`tone-dot ${roleClass[role]}`} aria-hidden="true" />
          {role} {roleName[role]} · {note.name}
        </span>
      ))}
    </p>
  );
}

export function FretboardView({
  chord,
  shape,
  active,
  marked = [],
  onSelectPosition,
  chosenStart,
  previewWindow,
  region,
  fretboard = new Fretboard(),
}: {
  chord: Chord;
  /** When given, its position window is highlighted and notes outside the box are dimmed. */
  shape?: ArpeggioShape;
  /** The note sounding now, drawn lit. */
  active?: { string: number; fret: number } | null;
  /** Notes to ring, such as the 7th and 3rd of a guide-tone resolution. */
  marked?: readonly { string: number; fret: number }[];
  /**
   * When given, the neck itself is clickable: pointing at a fret previews a window starting
   * there, and clicking chooses it. Keyboard users have the position buttons instead.
   */
  onSelectPosition?: (start: number) => void;
  /**
   * The start a click would clear, so pointing at it shows no preview. Defaults to the start of
   * `shape`'s window; pass `null` when nothing is chosen.
   */
  chosenStart?: number | null;
  /** The frets a click at `start` would choose, for the preview. Defaults to one box. */
  previewWindow?: (start: number) => { start: number; end: number };
  /** An area chosen by the user, drawn faintly behind the box. */
  region?: { start: number; end: number };
  fretboard?: Fretboard;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const { fretCount, stringCount } = fretboard;
  const { width, nutX, endX, top } = geometry;
  const height = boardHeight(stringCount);
  const bottom = top + (stringCount - 1) * geometry.stringGap;
  const middle = (top + bottom) / 2;
  const notes = fretboard.chordNotes(chord);
  const frets = Array.from({ length: fretCount + 1 }, (_, fret) => fret);
  const band =
    shape &&
    windowBounds(shape.window.start, shape.window.end, shape.window.includesOpen, fretCount);
  const inlayX = (fret: number) => noteX(fret, fretCount);
  const chosen = chosenStart !== undefined ? chosenStart : shape?.window.start;
  const previewFrets =
    hover !== null
      ? (previewWindow?.(hover) ?? { start: hover, end: hover + defaultSpan - 1 })
      : null;
  const preview =
    onSelectPosition && previewFrets && hover !== chosen
      ? windowBounds(previewFrets.start, previewFrets.end, previewFrets.start === 1, fretCount)
      : undefined;
  const regionBand = region
    ? windowBounds(region.start, region.end, region.start === 1, fretCount)
    : undefined;
  const hitBounds = (fret: number) => {
    const left = fret === 0 ? 0 : fretX(fret - 1, fretCount);
    return { x: left, width: (fret === 0 ? nutX : fretX(fret, fretCount)) - left };
  };

  return (
    <div className="fretboard-scroll">
      <svg
        className="fretboard"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        onMouseLeave={onSelectPosition && (() => setHover(null))}
        aria-label={
          shape
            ? `${chord.name} arpeggio, frets ${shape.window.start} to ${shape.window.end}: ${shape.notes.map((n) => n.tone.note.name).join(', ')}`
            : `${chord.name} on the fretboard: ${chord.notes.map((n) => n.name).join(', ')}, ${notes.length} places across ${fretCount} frets`
        }
      >
        <rect
          className="board"
          x={nutX}
          y={top - 10}
          width={endX - nutX}
          height={bottom - top + 20}
        />
        {regionBand && (
          <rect
            className="window region"
            x={regionBand.x}
            y={top - 14}
            width={regionBand.width}
            height={bottom - top + 28}
            rx="8"
          />
        )}
        {band && (
          <rect
            className="window"
            x={band.x}
            y={top - 14}
            width={band.width}
            height={bottom - top + 28}
            rx="8"
          />
        )}
        {preview && (
          <rect
            className="window preview"
            x={preview.x}
            y={top - 14}
            width={preview.width}
            height={bottom - top + 28}
            rx="8"
          />
        )}
        {singleInlays
          .filter((fret) => fret <= fretCount)
          .map((fret) => (
            <circle key={`i${fret}`} className="inlay" cx={inlayX(fret)} cy={middle} r="5" />
          ))}
        {doubleInlays
          .filter((fret) => fret <= fretCount)
          .flatMap((fret) => [-1, 1].map((side) => ({ fret, side })))
          .map(({ fret, side }) => (
            <circle
              key={`d${fret}${side}`}
              className="inlay"
              cx={inlayX(fret)}
              cy={middle + side * geometry.stringGap}
              r="5"
            />
          ))}
        {frets.map((fret) => (
          <line
            key={`f${fret}`}
            className={fret === 0 ? 'nut' : 'fret'}
            x1={fretX(fret, fretCount)}
            x2={fretX(fret, fretCount)}
            y1={top - 10}
            y2={bottom + 10}
          />
        ))}
        {Array.from({ length: stringCount }, (_, string) => (
          <g key={`s${string}`}>
            <line
              className="string"
              x1={nutX}
              x2={endX}
              y1={stringY(string, stringCount)}
              y2={stringY(string, stringCount)}
              strokeWidth={1 + (stringCount - 1 - string) * 0.25}
            />
            <text
              className="label"
              x={10}
              y={stringY(string, stringCount)}
              dominantBaseline="central"
            >
              {stringNames[string] ?? ''}
            </text>
          </g>
        ))}
        {frets
          .filter((fret) => fret > 0 && (singleInlays.includes(fret) || fret % 12 === 0))
          .map((fret) => (
            <text
              key={`n${fret}`}
              className="label"
              x={inlayX(fret)}
              y={height - 4}
              textAnchor="middle"
            >
              {fret}
            </text>
          ))}
        {onSelectPosition &&
          frets.map((fret) => {
            const start = windowStartAt(fret, fretboard);
            return (
              <rect
                key={`hit${fret}`}
                className="hit"
                data-fret={fret}
                aria-hidden="true"
                {...hitBounds(fret)}
                y={top - 14}
                height={bottom - top + 28}
                onMouseEnter={() => setHover(start)}
                onClick={() => onSelectPosition(start)}
              />
            );
          })}
        {notes.map(({ string, fret, tone }) => (
          <g
            key={`${string}-${fret}`}
            className={
              active && active.string === string && active.fret === fret
                ? 'is-active'
                : shape && !shape.has({ string, fret })
                  ? 'is-dim'
                  : undefined
            }
          >
            {marked.some((mark) => mark.string === string && mark.fret === fret) && (
              <circle
                className="mark"
                cx={noteX(fret, fretCount)}
                cy={stringY(string, stringCount)}
                r={geometry.dotRadius + 4}
              />
            )}
            <circle
              className={roleClass[tone.role]}
              cx={noteX(fret, fretCount)}
              cy={stringY(string, stringCount)}
              r={geometry.dotRadius}
            />
            <text
              className="tone"
              x={noteX(fret, fretCount)}
              y={stringY(string, stringCount)}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {tone.role}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
