/** Layout of the horizontal fretboard drawing, in SVG units. Pure so it can be tested. */
export const geometry = {
  width: 1120,
  nutX: 60,
  endX: 1100,
  top: 24,
  stringGap: 26,
  dotRadius: 10,
  openOffset: 20,
};

/** Fret wire positions follow the 12th-root-of-two scale, so frets narrow toward the body. */
export function fretX(fret: number, fretCount: number): number {
  const { nutX, endX } = geometry;
  const scale = (1 - 2 ** (-fret / 12)) / (1 - 2 ** (-fretCount / 12));
  return nutX + (endX - nutX) * scale;
}

/** Where a note sits: open strings left of the nut, fretted notes between two fret wires. */
export function noteX(fret: number, fretCount: number): number {
  if (fret === 0) return geometry.nutX - geometry.openOffset;
  return (fretX(fret - 1, fretCount) + fretX(fret, fretCount)) / 2;
}

/** String 0 is the lowest-pitched string and is drawn at the bottom, as in tab. */
export function stringY(string: number, stringCount: number): number {
  return geometry.top + (stringCount - 1 - string) * geometry.stringGap;
}

export function boardHeight(stringCount: number): number {
  return geometry.top * 2 + (stringCount - 1) * geometry.stringGap + 20;
}

export const singleInlays = [3, 5, 7, 9, 15, 17, 19, 21];
export const doubleInlays = [12, 24];

/** Horizontal extent of a position window: first-position windows reach back over the open strings. */
export function windowBounds(
  start: number,
  end: number,
  includesOpen: boolean,
  fretCount: number,
): { x: number; width: number } {
  const left = includesOpen
    ? geometry.nutX - geometry.openOffset - geometry.dotRadius - 4
    : fretX(start - 1, fretCount);
  return { x: left, width: fretX(end, fretCount) - left };
}
