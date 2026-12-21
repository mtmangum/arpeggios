// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { parseShareState, shareQuery } from '../src/config/shareUrl';

afterEach(cleanup);

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const chordButtons = () => [
  ...document.querySelectorAll<HTMLButtonElement>('.chord-panel button.chord'),
];
const chordNames = () => chordButtons().map((b) => b.querySelector('strong')?.textContent);
const pick = (name: string) =>
  fireEvent.click(chordButtons().find((b) => b.querySelector('strong')?.textContent === name)!);
const selectedName = () => document.querySelector('.chord-name')?.textContent;
const toneRows = () =>
  [...document.querySelectorAll('.tone-list .tone-button')].map((r) =>
    r.getAttribute('aria-label'),
  );

describe('the Sus2 and Sus4 options', () => {
  it('lists the five sus2 chords, or the five sus4 chords, that the key has', () => {
    render(<App />);
    fireEvent.click(button('Sus2'));
    expect(button('Sus2').getAttribute('aria-pressed')).toBe('true');
    expect(chordNames()).toEqual(['Csus2', 'Dsus2', 'Fsus2', 'Gsus2', 'Asus2']);
    expect(document.querySelector('.chords.is-sus')).not.toBeNull();
    fireEvent.click(button('Sus4'));
    expect(button('Sus4').getAttribute('aria-pressed')).toBe('true');
    expect(chordNames()).toEqual(['Csus4', 'Dsus4', 'Esus4', 'Gsus4', 'Asus4']);
  });

  it('keeps the chord root when switching chord type', () => {
    render(<App />);
    pick('G');
    fireEvent.click(button('Sus2'));
    expect(selectedName()).toBe('Gsus2');
    fireEvent.click(button('Sus4'));
    expect(selectedName()).toBe('Gsus4');
    fireEvent.click(button('Triads'));
    expect(selectedName()).toBe('G');
    // F has no sus4 in C major, so switching from it starts on the first one.
    pick('F');
    fireEvent.click(button('Sus4'));
    expect(selectedName()).toBe('Csus4');
  });

  it('names the suspended tone and colours it like a third', () => {
    render(<App />);
    fireEvent.click(button('Sus4'));
    pick('Gsus4');
    expect(document.querySelector('.chord-function')?.textContent).toContain('suspended 4th');
    expect(toneRows()).toEqual([
      'Play G, the root',
      'Play C, the perfect 4th',
      'Play D, the perfect 5th',
    ]);
    expect(document.querySelector('.tone-list .tone-third')).not.toBeNull();
    expect(document.querySelector('.fretboard circle.tone-third')).not.toBeNull();
  });

  it('works in the progression view', () => {
    render(<App />);
    fireEvent.click(button('Progression'));
    const progression = () =>
      [...document.querySelectorAll('.progression-chords button strong')].map((n) => n.textContent);
    fireEvent.click(button('Sus2'));
    expect(progression()).toEqual(['Csus2', 'Fsus2', 'Gsus2']);
    fireEvent.click(button('Sus4'));
    // C major has no Fsus4 (it needs B♭), so the IV stays a plain F.
    expect(progression()).toEqual(['Csus4', 'F', 'Gsus4']);
    expect(document.querySelectorAll('.tone-list .tone-button')).toHaveLength(3);
  });

  it('is part of the link, and opens from one', () => {
    const state = parseShareState('?chords=sus4&degree=5');
    expect(state.extension).toBe('sus4');
    expect(shareQuery(state)).toContain('chords=sus4');
    window.history.replaceState(null, '', '/?chords=sus4&degree=5');
    render(<App />);
    expect(button('Sus4').getAttribute('aria-pressed')).toBe('true');
    expect(selectedName()).toBe('Asus4');
  });
});
