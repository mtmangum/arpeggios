// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App';

afterEach(cleanup);

describe('App interaction', () => {
  it('selects any chord, in triads and in sevenths, without crashing', () => {
    render(<App />);
    for (const extension of ['Triads', '7ths']) {
      fireEvent.click(screen.getByRole('button', { name: extension }));
      for (const chord of document.querySelectorAll<HTMLButtonElement>('.chords .chord')) {
        fireEvent.click(chord);
        expect(chord.getAttribute('aria-pressed')).toBe('true');
        expect(document.querySelector('.detail h2')?.textContent).toBe(
          chord.querySelector('strong')?.textContent,
        );
      }
    }
  });

  it('switches key, mode, and position without crashing', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '7ths' }));
    fireEvent.click(screen.getByRole('button', { name: 'Natural minor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Frets 0–4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Frets 19–22' }));
    expect(document.querySelector('.fretboard .window')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(document.querySelector('.fretboard .window')).toBeNull();
  });
});

describe('layout stability', () => {
  it('lists the same number of tone rows for a triad and a seventh chord', () => {
    render(<App />);
    const rows = () => document.querySelectorAll('.tone-list li').length;
    const visible = () => document.querySelectorAll('.tone-list li:not(.placeholder)').length;
    expect(rows()).toBe(4);
    expect(visible()).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: '7ths' }));
    expect(rows()).toBe(4);
    expect(visible()).toBe(4);
  });
});

describe('clicking the neck', () => {
  const hit = (fret: number) => document.querySelector(`.fretboard .hit[data-fret="${fret}"]`)!;
  const pressed = () =>
    [...document.querySelectorAll('.fretboard-panel .mode-switch button')]
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
      .map((b) => b.textContent);
  const summary = () => document.querySelector('.shape-summary')?.textContent;

  it('starts the box at the fret clicked', () => {
    render(<App />);
    expect(pressed()).toEqual(['All']);
    fireEvent.click(hit(10));
    expect(summary()).toMatch(/^Frets 10–13 /);
    expect(pressed()).toEqual([]); // not one of the preset ranges
    expect(document.querySelector('.fretboard .window:not(.preview)')).not.toBeNull();
    fireEvent.click(hit(7));
    expect(summary()).toMatch(/^Frets 7–10 /);
  });

  it('lights the matching button when the click lands on a preset start', () => {
    render(<App />);
    fireEvent.click(hit(9));
    expect(pressed()).toEqual(['9–12']);
    fireEvent.click(hit(0));
    expect(pressed()).toEqual(['0–4']);
    expect(summary()).toMatch(/^Frets 1–4 plus open strings/);
    fireEvent.click(hit(22));
    expect(pressed()).toEqual(['19–22']);
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(pressed()).toEqual(['All']);
  });

  it('keeps the preset buttons working alongside', () => {
    render(<App />);
    fireEvent.click(hit(6));
    fireEvent.click(screen.getByRole('button', { name: 'Frets 13–16' }));
    expect(summary()).toMatch(/^Frets 13–16 /);
  });

  it('covers the whole neck with click areas, open strings to the last fret', () => {
    render(<App />);
    expect(document.querySelectorAll('.fretboard .hit')).toHaveLength(23);
  });

  it('previews the window that would start under the pointer, without choosing it', () => {
    render(<App />);
    fireEvent.mouseEnter(hit(14));
    expect(document.querySelectorAll('.fretboard .window.preview')).toHaveLength(1);
    expect(pressed()).toEqual(['All']);
    fireEvent.mouseLeave(document.querySelector('.fretboard')!);
    expect(document.querySelectorAll('.fretboard .window.preview')).toHaveLength(0);
  });

  it('does not preview the box that is already chosen', () => {
    render(<App />);
    fireEvent.click(hit(6));
    fireEvent.mouseEnter(hit(6));
    expect(document.querySelectorAll('.fretboard .window.preview')).toHaveLength(0);
    fireEvent.mouseEnter(hit(7));
    expect(document.querySelectorAll('.fretboard .window.preview')).toHaveLength(1);
  });
});
