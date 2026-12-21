import { useState } from 'react';
import { Fretboard, keyboardRange, pitchName, type ChordRole, type KeyboardShape } from '../domain';
import type { Chord } from '../theory';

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

/** Sizes in SVG units; the drawing scales to the card's width. */
export const keyGeometry = {
  whiteWidth: 28,
  whiteHeight: 118,
  blackWidth: 17,
  blackHeight: 74,
  top: 4,
  labelHeight: 16,
  dotRadius: 9,
};

const blackPitchClasses = new Set([1, 3, 6, 8, 10]);
export const isBlackKey = (midi: number) => blackPitchClasses.has(midi % 12);

/** Index of the white key at or just below `midi`, counted from the lowest key drawn. */
function whiteIndex(midi: number): number {
  let count = 0;
  for (let key = keyboardRange.low; key < midi; key++) if (!isBlackKey(key)) count++;
  return count;
}

/** Where a key is drawn: its left edge and width, and the centre of the dot on it. */
export function keyBounds(midi: number): { x: number; width: number; dotX: number; dotY: number } {
  const { whiteWidth, blackWidth, whiteHeight, blackHeight, top } = keyGeometry;
  if (isBlackKey(midi)) {
    const x = whiteIndex(midi + 1) * whiteWidth - blackWidth / 2;
    return { x, width: blackWidth, dotX: x + blackWidth / 2, dotY: top + blackHeight - 13 };
  }
  const x = whiteIndex(midi) * whiteWidth;
  return { x, width: whiteWidth, dotX: x + whiteWidth / 2, dotY: top + whiteHeight - 16 };
}

/**
 * The keyboard from C3 to B6 with the chord's tones marked in the same colours as the neck. The
 * two octaves a pattern plays are shaded and the other tones dimmed; the sounding key lights up.
 * A click on a key sounds it.
 */
export function KeyboardView({
  chord,
  shape,
  active,
  onPlayKey,
}: {
  chord: Chord;
  /** The range a pattern plays, shaded, with the chord tones outside it dimmed. */
  shape?: KeyboardShape;
  /** The note sounding now. */
  active?: { midi: number } | null;
  /** Called with a key's pitch the moment it is pressed (mouse down or touch). */
  onPlayKey?: (midi: number) => void;
}) {
  const { whiteWidth, whiteHeight, blackHeight, top, labelHeight, dotRadius } = keyGeometry;
  const keys = Array.from(
    { length: keyboardRange.high - keyboardRange.low + 1 },
    (_, i) => keyboardRange.low + i,
  );
  const whites = keys.filter((midi) => !isBlackKey(midi));
  const blacks = keys.filter(isBlackKey);
  const width = whites.length * whiteWidth;
  const height = top + whiteHeight + labelHeight;
  const tones = Fretboard.tones(chord);
  const toneOf = (midi: number) => tones.find((tone) => tone.note.pitchClass === midi % 12);
  const band = shape && {
    x: keyBounds(shape.window.start).x,
    end: (() => {
      const last = keyBounds(shape.window.end);
      return last.x + last.width;
    })(),
  };

  const [pressed, setPressed] = useState<number | null>(null);
  const release = () => setPressed(null);

  const key = (midi: number, color: 'white' | 'black') => {
    const { x, width: keyWidth } = keyBounds(midi);
    const sounding = active?.midi === midi;
    const down = pressed === midi;
    return (
      <rect
        key={`key${midi}`}
        className={`key ${color}${sounding ? ' is-sounding' : ''}${down ? ' is-pressed' : ''}`}
        data-midi={midi}
        aria-hidden="true"
        x={x}
        y={top}
        width={keyWidth}
        height={color === 'white' ? whiteHeight : blackHeight}
        rx={color === 'white' ? 3 : 2}
        onPointerDown={
          onPlayKey &&
          ((event) => {
            // Only the main button: a right-click or a second finger is not a key press.
            if (event.button !== 0) return;
            setPressed(midi);
            onPlayKey(midi);
          })
        }
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
      />
    );
  };

  const dot = (midi: number) => {
    const tone = toneOf(midi);
    if (!tone) return null;
    const { dotX, dotY } = keyBounds(midi);
    const dim = shape && !shape.window.contains(midi);
    return (
      <g
        key={`dot${midi}`}
        className={active?.midi === midi ? 'is-active' : dim ? 'is-dim' : undefined}
        pointerEvents="none"
      >
        <circle className={roleClass[tone.role]} cx={dotX} cy={dotY} r={dotRadius} />
        <text className="tone" x={dotX} y={dotY} textAnchor="middle" dominantBaseline="central">
          {tone.role}
        </text>
      </g>
    );
  };

  return (
    <div className="fretboard-scroll">
      <svg
        className="fretboard keyboard"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={
          shape
            ? `${chord.name} on the keyboard, ${shape.label}: ${shape.notes.map(pitchName).join(', ')}`
            : `${chord.name} on the keyboard: ${chord.notes.map((n) => n.name).join(', ')}`
        }
      >
        {whites.map((midi) => key(midi, 'white'))}
        {band && (
          <rect
            className="window"
            x={band.x}
            y={top}
            width={band.end - band.x}
            height={whiteHeight}
            rx={3}
            pointerEvents="none"
          />
        )}
        {whites.map(dot)}
        {blacks.map((midi) => key(midi, 'black'))}
        {blacks.map(dot)}
        {whites
          .filter((midi) => midi % 12 === 0)
          .map((midi) => (
            <text
              key={`label${midi}`}
              className="label"
              x={keyBounds(midi).dotX}
              y={height - 3}
              textAnchor="middle"
            >
              C{midi / 12 - 1}
            </text>
          ))}
      </svg>
    </div>
  );
}
