// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App';

afterEach(cleanup);

const box = () => screen.getByRole('combobox', { name: 'Box' }) as HTMLSelectElement;
const boxText = () => box().selectedOptions[0].textContent;

describe('App interaction', () => {
  it('offers the guitar sounds, starting on Clean, and lets you change them', () => {
    render(<App />);
    const sound = screen.getByRole('combobox', { name: 'Sound' }) as HTMLSelectElement;
    expect([...sound.options].map((o) => o.textContent)).toEqual([
      'Clean',
      'Muted',
      'Overdrive',
      'Distortion',
    ]);
    expect(sound.selectedOptions[0].textContent).toBe('Clean');
    fireEvent.change(sound, { target: { value: 'distortion' } });
    expect(sound.selectedOptions[0].textContent).toBe('Distortion');
  });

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
    fireEvent.change(box(), { target: { value: '1' } });
    fireEvent.change(box(), { target: { value: '19' } });
    expect(document.querySelector('.fretboard .window')).not.toBeNull();
    fireEvent.change(box(), { target: { value: 'all' } });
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
  const summary = () => document.querySelector('.shape-summary')?.textContent;

  it('starts the box at the fret clicked', () => {
    render(<App />);
    expect(boxText()).toBe('All positions');
    fireEvent.click(hit(10));
    expect(summary()).toMatch(/^Frets 10–13 /);
    expect(boxText()).toBe('Frets 10–13'); // not a preset: it gets an option of its own
    expect(document.querySelector('.fretboard .window:not(.preview)')).not.toBeNull();
    fireEvent.click(hit(7));
    expect(summary()).toMatch(/^Frets 7–10 /);
  });

  it('selects the matching preset when the click lands on a preset start', () => {
    render(<App />);
    fireEvent.click(hit(9));
    expect(boxText()).toBe('Frets 9–12');
    fireEvent.click(hit(0));
    expect(boxText()).toBe('Frets 0–4');
    expect(summary()).toMatch(/^Frets 1–4 plus open strings/);
    fireEvent.click(hit(22));
    expect(boxText()).toBe('Frets 19–22');
    fireEvent.change(box(), { target: { value: 'all' } });
    expect(boxText()).toBe('All positions');
  });

  it('keeps the Box select working alongside, and drops a click-made option once it is left', () => {
    render(<App />);
    fireEvent.click(hit(6));
    expect([...box().options].map((o) => o.text)).toContain('Frets 6–9');
    fireEvent.change(box(), { target: { value: '13' } });
    expect(summary()).toMatch(/^Frets 13–16 /);
    expect([...box().options].map((o) => o.text)).not.toContain('Frets 6–9');
    expect(box().options).toHaveLength(7); // All plus the six presets
  });

  it('covers the whole neck with click areas, open strings to the last fret', () => {
    render(<App />);
    expect(document.querySelectorAll('.fretboard .hit')).toHaveLength(23);
  });

  it('previews the window that would start under the pointer, without choosing it', () => {
    render(<App />);
    fireEvent.mouseEnter(hit(14));
    expect(document.querySelectorAll('.fretboard .window.preview')).toHaveLength(1);
    expect(boxText()).toBe('All positions');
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
