// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NotationView } from '../src/components/notation/NotationView';
import {
  ledgerSteps,
  layoutNotation,
  noteheadWidth,
  yOfStep,
} from '../src/components/notation/layout';
import {
  ArpeggioSequence,
  ArpeggioShape,
  arpeggioPatterns,
  keySignature,
  subdivisions,
} from '../src/domain';
import { Chord, MusicalKey, Note } from '../src/theory';

afterEach(cleanup);

const shape = ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 1);
const events = (subdivision: (typeof subdivisions)[number]['value'], beats = 4) =>
  ArpeggioSequence.build(shape, arpeggioPatterns[0], subdivision, beats).events;

describe('ledgerSteps', () => {
  it('draws ledger lines only beyond the staff, out to the note', () => {
    expect(ledgerSteps(0)).toEqual([]);
    expect(ledgerSteps(8)).toEqual([]);
    expect(ledgerSteps(-2)).toEqual([-2]);
    expect(ledgerSteps(-3)).toEqual([-2]);
    expect(ledgerSteps(-7)).toEqual([-2, -4, -6]);
    expect(ledgerSteps(10)).toEqual([10]);
    expect(ledgerSteps(12)).toEqual([10, 12]);
  });
});

describe('layoutNotation', () => {
  const layout = (subdivision: (typeof subdivisions)[number]['value'], fifths = 0, beats = 4) =>
    layoutNotation({ events: events(subdivision, beats), fifths });

  it('places one note per event, left to right, with no overlaps', () => {
    for (const { value } of subdivisions) {
      const placed = layout(value).notes;
      expect(placed.length).toBe(events(value).length);
      for (let i = 1; i < placed.length; i++) {
        expect(placed[i].x - placed[i - 1].x).toBeGreaterThanOrEqual(noteheadWidth);
      }
    }
  });

  it('keeps every note and the staff inside the drawing', () => {
    for (const { value } of subdivisions) {
      const l = layout(value);
      for (const n of l.notes) {
        expect(n.x).toBeGreaterThan(l.staff.x1);
        expect(n.x + noteheadWidth).toBeLessThanOrEqual(l.width);
        const y = n.y + l.offsetY;
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(l.height);
        if (n.stem) {
          expect(Math.min(n.stem.y1, n.stem.y2) + l.offsetY).toBeGreaterThanOrEqual(0);
          expect(Math.max(n.stem.y1, n.stem.y2) + l.offsetY).toBeLessThanOrEqual(l.height);
        }
      }
    }
  });

  it('puts a note at the height of its staff step', () => {
    for (const n of layout('eighth').notes) expect(n.y).toBe(yOfStep(n.step));
  });

  it('hangs stems down from notes above the middle line and up from those below', () => {
    for (const n of layout('quarter').notes) {
      expect(n.stem).toBeDefined();
      expect(n.stem?.direction).toBe(n.step >= 4 ? 'down' : 'up');
    }
  });

  it('gives eighths one beam per pair, sixteenths two, and quarters none', () => {
    expect(layout('quarter').beams).toHaveLength(0);
    const eighths = layout('eighth');
    expect(eighths.beams.every((b) => b.indexes.length === 2)).toBe(true);
    expect(eighths.beams).toHaveLength(4);
    const sixteenths = layout('sixteenth');
    // Four notes a beat, two beams each: eight beams in all.
    expect(sixteenths.beams).toHaveLength(8);
  });

  it('flags a lone note instead of beaming it', () => {
    const lone = layoutNotation({ events: events('eighth').slice(0, 1), fifths: 0 });
    expect(lone.beams).toHaveLength(0);
    expect(lone.notes[0].flags).toBe(1);
  });

  it('marks triplets with a 3', () => {
    expect(layout('triplet').tuplets.length).toBeGreaterThan(0);
    expect(layout('eighth').tuplets).toHaveLength(0);
  });

  it('draws a bar line between bars and closes with a repeat sign', () => {
    const l = layoutNotation({ events: events('eighth', 8), fifths: 0 });
    expect(l.barlines).toHaveLength(1);
    expect(l.end.dotX).toBeLessThan(l.end.thinX);
    expect(l.end.thinX).toBeLessThan(l.end.thickX);
    expect(layout('eighth').barlines).toHaveLength(0);
  });

  it('writes the key signature after the clef, one mark per sharp or flat', () => {
    for (const [fifths, count] of [
      [0, 0],
      [1, 1],
      [2, 2],
      [-1, 1],
      [-4, 4],
    ] as const) {
      const l = layout('eighth', fifths);
      expect(l.signature).toHaveLength(count);
      for (const mark of l.signature) {
        expect(mark.x).toBeGreaterThan(l.clef.x);
        expect(mark.alter).toBe(fifths > 0 ? 1 : -1);
      }
    }
  });

  it('labels the first note of each part', () => {
    const l = layoutNotation({ events: events('eighth'), fifths: 0, labels: ['C'] });
    expect(l.labels.map((x) => x.text)).toEqual(['C']);
    expect(l.labels[0].x).toBeGreaterThanOrEqual(l.notes[0].x - noteheadWidth);
  });

  it('gets wider as there are more beats', () => {
    const one = layoutNotation({ events: events('eighth', 4), fifths: 0 });
    const two = layoutNotation({ events: events('eighth', 8), fifths: 0 });
    expect(two.width).toBeGreaterThan(one.width);
  });
});

describe('NotationView', () => {
  it('describes the notes for screen readers', () => {
    render(
      <NotationView events={events('eighth')} fifths={keySignature(new MusicalKey(0, 'major'))} />,
    );
    const label = screen.getByRole('img').getAttribute('aria-label') ?? '';
    expect(label).toMatch(/notation/i);
    expect(label).toContain('E');
    expect(label).toContain('G');
  });

  it('draws a notehead for every event and marks the active one', () => {
    const { container } = render(<NotationView events={events('eighth')} fifths={0} active={2} />);
    const notes = container.querySelectorAll('g.note');
    expect(notes).toHaveLength(8);
    const active = container.querySelectorAll('g.note.is-active');
    expect(active).toHaveLength(1);
    expect(active[0].getAttribute('data-index')).toBe('2');
  });

  it('shows the chord names above the staff', () => {
    const { container } = render(
      <NotationView events={events('eighth')} fifths={0} labels={['C']} />,
    );
    expect(container.querySelector('.notation-label')?.textContent).toBe('C');
  });
});
