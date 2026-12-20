// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

const audio = vi.hoisted(() => ({
  plucks: [] as { midi: number; time: number }[],
  ensures: 0,
  resets: 0,
  /** What ensure() does, so a test can make the browser refuse audio. */
  ensure: (): Promise<void> => Promise.resolve(),
}));

vi.mock('../src/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services')>();
  class FakeAudio {
    get currentTime() {
      return Date.now() / 1000;
    }
    prepare() {
      audio.resets++;
      return Promise.resolve();
    }
    ensure() {
      audio.ensures++;
      return audio.ensure();
    }
    pluck(midi: number, time: number) {
      audio.plucks.push({ midi, time });
    }
    stop() {}
    reset() {}
  }
  return { ...actual, AudioEngine: FakeAudio };
});

beforeEach(() => {
  audio.plucks = [];
  audio.ensures = 0;
  audio.resets = 0;
  audio.ensure = () => Promise.resolve();
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const chordButton = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('.chord-panel button.chord')].find(
    (b) => b.querySelector('strong')?.textContent === name,
  )!;
const playButton = () => document.querySelector<HTMLButtonElement>('.play-button')!;
const label = () => playButton().textContent;
/** Presses and releases Space on `target`; returns whether the page's default was left alone. */
const space = (target: Element = document.body, init: KeyboardEventInit = {}) => {
  const allowed = fireEvent.keyDown(target, { key: ' ', code: 'Space', ...init });
  fireEvent.keyUp(target, { key: ' ', code: 'Space' });
  return allowed;
};

describe('the space bar', () => {
  it('starts playback, then stops it', async () => {
    render(<App />);
    expect(label()).toBe('Play');
    space();
    await wait(100);
    expect(label()).toBe('Stop');
    expect(audio.resets).toBe(1);
    expect(audio.plucks.length).toBeGreaterThan(0);
    space();
    await wait(100);
    expect(label()).toBe('Play');
    space();
    await wait(100);
    expect(label()).toBe('Stop');
  });

  it('does not scroll the page', () => {
    render(<App />);
    expect(space()).toBe(false);
  });

  it('plays what the Play button would, at the tempo on the page', async () => {
    render(<App />);
    fireEvent.click(button('Progression'));
    space();
    await wait(100);
    expect(label()).toBe('Stop');
    expect(document.querySelector('.play-button')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('is announced on the Play button', () => {
    render(<App />);
    expect(playButton().getAttribute('aria-keyshortcuts')).toBe('Space');
  });

  it('is left to a field being typed in, a select, or a modifier combination', async () => {
    render(<App />);
    const tempo = document.querySelector<HTMLInputElement>('.tempo-field input')!;
    tempo.focus();
    expect(space(tempo)).toBe(true);
    const select = document.querySelector('select')!;
    expect(space(select)).toBe(true);
    space(document.body, { ctrlKey: true });
    space(document.body, { metaKey: true });
    space(document.body, { altKey: true });
    space(document.body, { shiftKey: true });
    await wait(100);
    expect(label()).toBe('Play');
  });

  it('does not repeat while the key is held', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: ' ' });
    fireEvent.keyDown(document.body, { key: ' ', repeat: true });
    fireEvent.keyDown(document.body, { key: ' ', repeat: true });
    fireEvent.keyUp(document.body, { key: ' ' });
    await wait(100);
    expect(label()).toBe('Stop');
  });

  it('presses a button that was reached with the keyboard, as usual, and does not play', async () => {
    render(<App />);
    const chord = chordButton('F');
    chord.focus();
    const matches = Element.prototype.matches;
    const spy = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ':focus-visible' ? true : matches.call(this, selector);
    });
    expect(space(chord)).toBe(true);
    await wait(100);
    expect(label()).toBe('Play');
    spy.mockRestore();
  });

  it('plays and pauses when a button only still has the focus from a click', async () => {
    render(<App />);
    const chord = chordButton('F');
    fireEvent.click(chord);
    chord.focus();
    const matches = Element.prototype.matches;
    const spy = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ':focus-visible' ? false : matches.call(this, selector);
    });
    // Played, and the button is not pressed as well: both the press and the release are taken.
    expect(fireEvent.keyDown(chord, { key: ' ' })).toBe(false);
    expect(fireEvent.keyUp(chord, { key: ' ' })).toBe(false);
    await wait(100);
    expect(label()).toBe('Stop');
    spy.mockRestore();
  });

  it('does nothing extra when it pauses with the Play button focused', async () => {
    render(<App />);
    fireEvent.click(playButton());
    await wait(100);
    expect(label()).toBe('Stop');
    playButton().focus();
    const matches = Element.prototype.matches;
    const spy = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ':focus-visible' ? false : matches.call(this, selector);
    });
    space(playButton());
    await wait(100);
    expect(label()).toBe('Play');
    spy.mockRestore();
  });

  it('leaves a link that asks for playback to its first gesture, which starts it once', async () => {
    window.history.replaceState(null, '', '/?play=yes');
    render(<App />);
    expect(label()).toBe('Play');
    space();
    await wait(100);
    expect(label()).toBe('Stop');
    expect(audio.resets).toBe(1);
    // Now that it has started, the next press pauses.
    space();
    await wait(100);
    expect(label()).toBe('Play');
  });
});
