// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followPauseMs, useFollowActive, type Span } from '../src/hooks/useFollowActive';
import {
  ArpeggioSequence,
  ArpeggioShape,
  ProgressionPlan,
  arpeggioPatterns,
  renderTab,
  tabCell,
  type FretNote,
  type TimedSequence,
} from '../src/domain';
import { Chord, MusicalKey, Note, Progression } from '../src/theory';

afterEach(cleanup);

describe('tabCell', () => {
  const shape = ArpeggioShape.forChord(new Chord(new Note('C'), 'major', 'I'), 5);

  it('finds each event’s cell in the tab text, with and without bar lines', () => {
    const key = new MusicalKey(0, 'major');
    const plan = ProgressionPlan.build(
      Progression.forKey(key)[0],
      arpeggioPatterns[0],
      'sixteenth',
    );
    const sequences: TimedSequence[] = [
      ArpeggioSequence.build(shape, arpeggioPatterns[0], 'eighth'),
      plan.sequence,
    ];
    for (const sequence of sequences) {
      const lines = sequence.toTab().split('\n');
      sequence.events.forEach((event, index) => {
        const { column, width } = tabCell(index, sequence.barStarts);
        // Lines run from the high string down, so string 0 is the last line.
        const note = event.note as FretNote;
        const line = lines[lines.length - 1 - note.string];
        expect(line.slice(column, column + width)).toBe(String(note.fret).padStart(3, '-'));
      });
    }
  });

  it('counts two characters for each bar line before the event, and none at the very start', () => {
    expect(tabCell(0, new Set([0]))).toEqual({ column: 2, width: 3 });
    expect(tabCell(4, new Set([4, 8]))).toEqual({ column: 2 + 12 + 2, width: 3 });
    expect(tabCell(8, new Set([4, 8]))).toEqual({ column: 2 + 24 + 4, width: 3 });
    expect(renderTab([], undefined, new Set())).toBe('e|-|\nB|-|\nG|-|\nD|-|\nA|-|\nE|-|');
  });
});

describe('useFollowActive', () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    scrollTo = vi.fn();
    Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo;
    vi.useFakeTimers({ now: 1_000_000 });
  });
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(Element.prototype, 'scrollTo');
  });

  /** A card 200px wide holding 1000px, with the items laid out 100px apart. */
  function Card({
    active,
    scrollLeft = 0,
    width = 1000,
  }: {
    active: number | null;
    scrollLeft?: number;
    width?: number;
  }) {
    const ref = useRef<HTMLDivElement>(null);
    const locate = (_: HTMLElement, index: number): Span => ({
      start: index * 100,
      end: index * 100 + 20,
    });
    useFollowActive(ref, active, locate);
    return (
      <div
        data-testid="card"
        ref={(node) => {
          ref.current = node;
          if (!node) return;
          Object.defineProperty(node, 'clientWidth', { value: 200, configurable: true });
          Object.defineProperty(node, 'scrollWidth', { value: width, configurable: true });
          Object.defineProperty(node, 'scrollLeft', {
            value: scrollLeft,
            configurable: true,
            writable: true,
          });
        }}
      />
    );
  }

  it('leaves the card alone while the item is comfortably in view, and while stopped', () => {
    const { rerender } = render(<Card active={null} />);
    rerender(<Card active={1} />); // 100–120 in 0–200, with a margin of 33
    expect(scrollTo).not.toHaveBeenCalled();
    rerender(<Card active={null} />);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('turns the page when the item goes off the right edge, putting it a quarter of the way in', () => {
    const { rerender } = render(<Card active={0} />);
    rerender(<Card active={3} />); // 300–320 is beyond 200
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ left: 300 - 50, behavior: 'smooth' });
  });

  it('also turns the page for an item hard against the edge, not only beyond it', () => {
    const { rerender } = render(<Card active={0} />);
    rerender(<Card active={1.7} />); // 170–190: inside 200 but within the margin
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('scrolls back when the loop starts again', () => {
    const { rerender } = render(<Card active={8} scrollLeft={700} />);
    rerender(<Card active={0} scrollLeft={700} />);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' });
  });

  it('never scrolls past the end of the card', () => {
    const { rerender } = render(<Card active={0} />);
    rerender(<Card active={9.5} />); // 950: a quarter in would be 900, but the card ends at 800
    expect(scrollTo).toHaveBeenCalledWith({ left: 800, behavior: 'smooth' });
  });

  it('does nothing when the content fits', () => {
    const { rerender } = render(<Card active={0} width={200} />);
    rerender(<Card active={3} width={200} />);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('moves instantly for people who ask for less motion', () => {
    const query = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', query);
    const { rerender } = render(<Card active={0} />);
    rerender(<Card active={3} />);
    expect(scrollTo).toHaveBeenCalledWith({ left: 250, behavior: 'auto' });
    vi.unstubAllGlobals();
  });

  it('keeps out of the way for a few seconds after the user scrolls it themselves', () => {
    const { rerender, getByTestId } = render(<Card active={0} />);
    act(() => void getByTestId('card').dispatchEvent(new Event('wheel', { bubbles: true })));
    rerender(<Card active={3} />);
    expect(scrollTo).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + followPauseMs + 10);
    rerender(<Card active={4} />);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});
