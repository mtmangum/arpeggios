import { describe, expect, it } from 'vitest';
import { fretX, geometry, noteX, stringY, windowBounds } from '../src/components/fretboardGeometry';

describe('fretboard geometry', () => {
  it('runs the nut to the last fret wire, with frets narrowing toward the body', () => {
    expect(fretX(0, 22)).toBeCloseTo(geometry.nutX);
    expect(fretX(22, 22)).toBeCloseTo(geometry.endX);
    let previousWidth = Infinity;
    for (let fret = 1; fret <= 22; fret++) {
      const width = fretX(fret, 22) - fretX(fret - 1, 22);
      expect(width).toBeGreaterThan(0);
      expect(width).toBeLessThan(previousWidth);
      previousWidth = width;
    }
  });

  it('puts the 12th fret wire halfway along the scale', () => {
    expect(fretX(12, 24) - geometry.nutX).toBeCloseTo((geometry.endX - geometry.nutX) / 1.5, 0);
  });

  it('places open notes left of the nut and fretted notes between their wires', () => {
    expect(noteX(0, 22)).toBeLessThan(geometry.nutX);
    for (let fret = 1; fret <= 22; fret++) {
      expect(noteX(fret, 22)).toBeGreaterThan(fretX(fret - 1, 22));
      expect(noteX(fret, 22)).toBeLessThan(fretX(fret, 22));
    }
  });

  it('draws the lowest string at the bottom', () => {
    expect(stringY(0, 6)).toBeGreaterThan(stringY(5, 6));
    expect(stringY(5, 6)).toBe(geometry.top);
  });

  it('fits a fretted note inside the narrowest fret', () => {
    const narrowest = fretX(22, 22) - fretX(21, 22);
    expect(narrowest).toBeGreaterThan(geometry.dotRadius * 2);
  });
});

describe('window bounds', () => {
  it('spans from the wire before the first fret to the wire after the last', () => {
    const { x, width } = windowBounds(5, 8, false, 22);
    expect(x).toBeCloseTo(fretX(4, 22));
    expect(x + width).toBeCloseTo(fretX(8, 22));
  });
  it('reaches back over the open strings in first position', () => {
    const { x } = windowBounds(1, 4, true, 22);
    expect(x).toBeLessThan(noteX(0, 22) - geometry.dotRadius);
    expect(x).toBeGreaterThan(0);
  });
});
