/**
 * The Arpeggio Atlas mark: four notes climbing a chord, one per string, joined by the path
 * the hand takes. The last note is the root an octave up. Draws in the current text color, so
 * themes recolor it; `public/favicon.svg` is the same drawing in fixed colors.
 */
const strings = [10, 17, 24, 31];
const notes: [number, number][] = [
  [9, 31],
  [16, 24],
  [23, 17],
  [30, 10],
];

export function Logo() {
  return (
    <svg className="brand-logo" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round">
        {strings.map((y) => (
          <line key={y} x1="5" x2="35" y1={y} y2={y} />
        ))}
      </g>
      <polyline
        points={notes.map(([x, y]) => `${x},${y}`).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {notes.map(([x, y], index) => (
        <circle key={x} cx={x} cy={y} r={index === notes.length - 1 ? 4 : 3} fill="currentColor" />
      ))}
    </svg>
  );
}
