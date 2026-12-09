// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App';

afterEach(cleanup);

const toggle = (name: 'tab' | 'notation') => screen.getByRole('button', { name: `Expand ${name}` });
const card = (name: 'tab' | 'notation') => document.querySelector(`.readout-card.${name}-card`)!;

describe('expanding the tab or the notation to fill the row', () => {
  it('shows both cards side by side to begin with, each with a toggle', () => {
    render(<App />);
    for (const name of ['tab', 'notation'] as const) {
      expect(toggle(name).getAttribute('aria-pressed')).toBe('false');
      expect(card(name).classList.contains('is-expanded')).toBe(false);
      expect(card(name).classList.contains('is-hidden')).toBe(false);
    }
  });

  it('lets one card fill the row while the other steps aside, and brings it back', () => {
    render(<App />);
    fireEvent.click(toggle('notation'));
    expect(card('notation').classList.contains('is-expanded')).toBe(true);
    expect(card('tab').classList.contains('is-hidden')).toBe(true);
    expect(toggle('notation').getAttribute('aria-pressed')).toBe('true');
    expect(toggle('tab').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle('notation'));
    for (const name of ['tab', 'notation'] as const) {
      expect(card(name).classList.contains('is-expanded')).toBe(false);
      expect(card(name).classList.contains('is-hidden')).toBe(false);
    }
  });

  it('works the same way for the tab', () => {
    render(<App />);
    fireEvent.click(toggle('tab'));
    expect(card('tab').classList.contains('is-expanded')).toBe(true);
    expect(card('notation').classList.contains('is-hidden')).toBe(true);
  });

  it('can swap straight from one card to the other', () => {
    render(<App />);
    fireEvent.click(toggle('tab'));
    fireEvent.click(toggle('notation'));
    expect(card('notation').classList.contains('is-expanded')).toBe(true);
    expect(card('tab').classList.contains('is-hidden')).toBe(true);
    expect(card('tab').classList.contains('is-expanded')).toBe(false);
    expect(toggle('tab').getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps showing what plays: the notes stay in both cards, and follow a change of pattern', () => {
    render(<App />);
    fireEvent.click(toggle('notation'));
    const staff = () => card('notation').querySelector('svg.notation')!.getAttribute('aria-label');
    const before = staff();
    fireEvent.change(screen.getByRole('combobox', { name: 'Pattern' }), {
      target: { value: 'descending' },
    });
    expect(card('notation').classList.contains('is-expanded')).toBe(true);
    expect(staff()).not.toBe(before);
    expect(card('tab').querySelector('pre.tab')).not.toBeNull();
  });

  it('stays expanded when the key or view changes', () => {
    render(<App />);
    fireEvent.click(toggle('tab'));
    fireEvent.click(screen.getByRole('button', { name: 'G' }));
    fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
    expect(card('tab').classList.contains('is-expanded')).toBe(true);
  });
});
