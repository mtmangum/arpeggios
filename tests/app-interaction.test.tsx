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
