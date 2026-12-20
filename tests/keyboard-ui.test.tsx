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
const keyboardTab = () => button('Keyboard');
const keyRect = (midi: number) =>
  document.querySelector<SVGRectElement>(`.keyboard rect.key[data-midi="${midi}"]`)!;
const soundSelect = () => {
  fireEvent.click(button('Settings'));
  return screen.getByLabelText('Sound') as HTMLSelectElement;
};

describe('the keyboard', () => {
  it('swaps the neck for a keyboard in the card heading, and back', () => {
    render(<App />);
    expect(document.querySelector('.keyboard')).toBeNull();
    expect(button('Guitar').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(keyboardTab());
    expect(keyboardTab().getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('svg.keyboard')).not.toBeNull();
    expect(screen.getByRole('heading', { name: /on the keyboard/ })).toBeTruthy();
    // The readout is a strip of note names instead of tab.
    expect(document.querySelector('.note-strip')?.textContent).toMatch(/C4/);
    fireEvent.click(button('Guitar'));
    expect(document.querySelector('svg.keyboard')).toBeNull();
  });

  it('plays a key when it is clicked', async () => {
    render(<App />);
    fireEvent.click(keyboardTab());
    fireEvent.click(keyRect(64));
    await wait(10);
    expect(audio.plucks.map((p) => p.midi)).toEqual([64]);
  });

  it('offers the keyboard sounds there, and remembers each instrument’s sound', () => {
    render(<App />);
    let select = soundSelect();
    fireEvent.change(select, { target: { value: 'distortion' } });
    fireEvent.click(keyboardTab());
    select = screen.getByLabelText('Sound') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['grand', 'felt', 'organ']);
    expect(select.value).toBe('grand');
    fireEvent.change(select, { target: { value: 'organ' } });
    fireEvent.click(button('Guitar'));
    expect((screen.getByLabelText('Sound') as HTMLSelectElement).value).toBe('distortion');
    fireEvent.click(keyboardTab());
    expect((screen.getByLabelText('Sound') as HTMLSelectElement).value).toBe('organ');
  });

  it('keeps only the patterns a keyboard can play', () => {
    render(<App />);
    fireEvent.click(keyboardTab());
    const patterns = [...(screen.getByLabelText('Pattern') as HTMLSelectElement).options].map(
      (o) => o.textContent,
    );
    expect(patterns.some((p) => /Travis|p-i-m-a|Sweep/i.test(p ?? ''))).toBe(false);
    expect(patterns.length).toBeGreaterThan(3);
  });

  it('writes the instrument into the link and opens on it', async () => {
    render(<App />);
    fireEvent.click(keyboardTab());
    await wait(300);
    expect(window.location.search).toContain('instrument=keyboard');
    cleanup();
    window.history.replaceState(null, '', '/?instrument=keyboard&sound=organ');
    render(<App />);
    expect(keyboardTab().getAttribute('aria-pressed')).toBe('true');
    expect((soundSelect() as HTMLSelectElement).value).toBe('organ');
  });

  it('shows each chord’s range in a progression', () => {
    render(<App />);
    fireEvent.click(button('Progression'));
    fireEvent.click(keyboardTab());
    expect(document.querySelector('.progression-detail')?.textContent).toMatch(/Range/);
    expect(document.querySelector('.progression-detail')?.textContent).toMatch(/C4–G5/);
  });
});
