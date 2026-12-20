// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { parseShareState, shareQuery } from '../src/config/shareUrl';

afterEach(cleanup);

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const chordNames = () =>
  [...document.querySelectorAll('.chord-panel button.chord strong')].map((n) => n.textContent);

describe('the 9ths option', () => {
  it('lists the diatonic ninth chords, set smaller when the name is long', () => {
    render(<App />);
    fireEvent.click(button('9ths'));
    expect(button('9ths').getAttribute('aria-pressed')).toBe('true');
    expect(chordNames()).toEqual(['Cmaj9', 'Dm9', 'Em7♭9', 'Fmaj9', 'G9', 'Am9', 'Bm7♭5♭9']);
    const sizes = [...document.querySelectorAll('.chord-panel button.chord')].map((b) =>
      b.classList.contains('longer') ? 'longer' : b.classList.contains('long') ? 'long' : '',
    );
    expect(sizes).toEqual(['', '', '', '', '', '', 'longer']);
  });

  it('shows five tones for the selected ninth chord, with the ninth named and coloured', () => {
    render(<App />);
    fireEvent.click(button('9ths'));
    expect(document.querySelector('.chord-name')?.textContent).toBe('Cmaj9');
    expect(document.querySelector('.chord-function')?.textContent).toContain('major 9th');
    const rows = [...document.querySelectorAll('.tone-list .tone-button')].map((row) =>
      row.getAttribute('aria-label'),
    );
    expect(rows).toEqual([
      'Play C, the root',
      'Play E, the major 3rd',
      'Play G, the perfect 5th',
      'Play B, the major 7th',
      'Play D, the major 9th',
    ]);
    expect(document.querySelector('.tone-list .tone-ninth')).not.toBeNull();
    expect(document.querySelector('.tone-legend')?.textContent).toContain('9 ninth · D');
    expect(document.querySelector('.fretboard circle.tone-ninth')).not.toBeNull();
  });

  it('names the ♭9 chords honestly', () => {
    render(<App />);
    fireEvent.click(button('9ths'));
    fireEvent.click(
      [...document.querySelectorAll<HTMLButtonElement>('.chord-panel button.chord')].find(
        (b) => b.querySelector('strong')?.textContent === 'Em7♭9',
      )!,
    );
    expect(document.querySelector('.chord-function')?.textContent).toContain('minor 7th ♭9');
    expect(
      [...document.querySelectorAll('.tone-list .tone-button')].map((r) =>
        r.getAttribute('aria-label'),
      ),
    ).toContain('Play F, the minor 9th');
  });

  it('works in the progression view, planning each ninth chord into a box', () => {
    render(<App />);
    fireEvent.click(button('Progression'));
    fireEvent.click(button('9ths'));
    // The first progression, I – IV – V, as ninth chords.
    expect(
      [...document.querySelectorAll('.progression-chords button strong')].map((n) => n.textContent),
    ).toEqual(['Cmaj9', 'Fmaj9', 'G9']);
    expect(document.querySelector('.step-strip')).not.toBeNull();
    expect(document.querySelector('.progression-select option')?.textContent).toContain('9');
    expect(document.querySelectorAll('.tone-list .tone-button')).toHaveLength(5);
  });

  it('is part of the link, and opens from one', () => {
    const state = parseShareState('?chords=ninths&key=3&mode=minor');
    expect(state.extension).toBe('ninths');
    expect(shareQuery(state)).toContain('chords=ninths');
    window.history.replaceState(null, '', '/?chords=ninths');
    render(<App />);
    expect(button('9ths').getAttribute('aria-pressed')).toBe('true');
    expect(chordNames()[0]).toBe('Cmaj9');
  });
});
