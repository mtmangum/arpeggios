// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { copyMessageMs } from '../src/components/CopyLinkButton';
import { shareUrlDelayMs } from '../src/hooks/useShareUrl';

const audio = vi.hoisted(() => ({
  plucks: [] as { midi: number; time: number }[],
  stops: 0,
  resets: 0,
  delays: [] as ({ seconds: number; feedback: number; mix: number } | undefined)[],
  /** When set, the audio clock stands still at this time, as when the browser freezes audio. */
  frozenAt: undefined as number | undefined,
}));

vi.mock('../src/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services')>();
  class FakeAudio {
    get currentTime() {
      return audio.frozenAt ?? Date.now() / 1000;
    }
    prepare() {
      return Promise.resolve();
    }
    pluck(midi: number, time: number) {
      audio.plucks.push({ midi, time });
    }
    stop() {
      audio.stops++;
    }
    reset() {
      audio.resets++;
    }
    setDelay(delay: { seconds: number; feedback: number; mix: number } | undefined) {
      audio.delays.push(delay);
    }
  }
  return { ...actual, AudioEngine: FakeAudio };
});

beforeEach(() => {
  audio.plucks = [];
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const playButton = () => document.querySelector<HTMLButtonElement>('.play-button')!;
const select = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement;
const tempo = () => screen.getByRole('spinbutton', { name: 'Tempo' }) as HTMLInputElement;
const prompt = () => screen.queryByText(/This link starts playing/);
const open = (search: string) => {
  window.history.replaceState(null, '', `/${search}`);
  render(<App />);
};
const settle = () => wait(shareUrlDelayMs + 10);

describe('opening a shared link', () => {
  it('restores the key, mode, view, progression, pattern, rhythm, tempo, sound and delay', () => {
    open(
      '?key=3&mode=minor&view=progression&progression=2&chords=sevenths&pattern=up-down&rhythm=sixteenth&bpm=132&sound=distortion&delay=yes&delaytime=quarter&repeats=0.6&mix=0.2',
    );
    expect(button('Natural minor').getAttribute('aria-pressed')).toBe('true');
    expect(button('Progression').getAttribute('aria-pressed')).toBe('true');
    expect(button('7ths').getAttribute('aria-pressed')).toBe('true');
    expect(select('Pattern').value).toBe('up-down');
    expect(select('Rhythm').value).toBe('sixteenth');
    expect(tempo().value).toBe('132');
    expect(select('Progression').value).toBe('1');
    fireEvent.click(button(/^Settings/));
    expect(select('Sound').value).toBe('distortion');
    expect(select('Time').value).toBe('quarter');
    expect(button('Delay').getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByLabelText('Repeats') as HTMLInputElement).value).toBe('0.6');
    expect((screen.getByLabelText('Mix') as HTMLInputElement).value).toBe('0.2');
  });

  it('restores the delay settings even when the delay itself is off', () => {
    open('?delaytime=quarter&repeats=0.7&mix=0.9');
    fireEvent.click(button(/^Settings/));
    expect(button('Delay').getAttribute('aria-pressed')).toBe('false');
    expect(select('Time').value).toBe('quarter');
    expect((screen.getByLabelText('Repeats') as HTMLInputElement).value).toBe('0.7');
    expect((screen.getByLabelText('Mix') as HTMLInputElement).value).toBe('0.9');
  });

  it('restores the chord shown in a progression', () => {
    open('?view=progression&step=2');
    expect(document.querySelector('.chord-name')?.textContent).toBe('F');
  });

  it('restores the chord and the box in chord view', () => {
    open('?degree=5&box=7');
    expect(document.querySelector('.chord-name')?.textContent).toBe('G');
    expect(document.querySelector('.shape-summary')?.textContent).toContain('Frets 7–10');
  });

  it('opens on the defaults when the link is empty, garbled, or out of range', () => {
    for (const search of ['', '?', '?key=99&bpm=abc&view=%E0%A4%A&box=-3&sound=']) {
      open(search);
      expect(button('Single chord').getAttribute('aria-pressed')).toBe('true');
      expect(tempo().value).toBe('100');
      expect(select('Pattern').value).toBe('ascending');
      cleanup();
    }
  });
});

describe('the address bar', () => {
  it('follows the page once changes settle, and goes clean again on the defaults', async () => {
    open('');
    fireEvent.change(select('Pattern'), { target: { value: 'up-down' } });
    fireEvent.click(button('G'));
    expect(window.location.search).toBe('');
    await settle();
    expect(window.location.search).toBe('?key=1&pattern=up-down');
    fireEvent.change(select('Pattern'), { target: { value: 'ascending' } });
    fireEvent.click(button('C'));
    await settle();
    expect(window.location.search).toBe('');
  });

  it('writes once for a burst of changes, and keeps the path and hash', async () => {
    window.history.replaceState(null, '', '/app/#notes');
    render(<App />);
    const replace = vi.spyOn(window.history, 'replaceState');
    for (const value of ['1', '12', '120']) fireEvent.change(tempo(), { target: { value } });
    await settle();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      '/app/?bpm=120#notes',
    );
    replace.mockRestore();
  });

  it('does not add history entries', async () => {
    open('');
    const before = window.history.length;
    fireEvent.click(button('G'));
    fireEvent.click(button('D'));
    await settle();
    expect(window.history.length).toBe(before);
  });

  it('describes the box and the view as they change', async () => {
    open('');
    fireEvent.click(document.querySelector('.fretboard .hit[data-fret="5"]')!);
    await settle();
    expect(window.location.search).toContain('box=');
    fireEvent.click(button('Progression'));
    await settle();
    expect(window.location.search).toBe('?view=progression');
  });

  it('reopens as it was left', async () => {
    open('');
    fireEvent.click(button('A'));
    fireEvent.click(button('Natural minor'));
    fireEvent.change(select('Rhythm'), { target: { value: 'triplet' } });
    await settle();
    const link = window.location.search;
    cleanup();
    open(link);
    expect(button('Natural minor').getAttribute('aria-pressed')).toBe('true');
    expect(select('Rhythm').value).toBe('triplet');
    await settle();
    expect(window.location.search).toBe(link);
  });
});

describe('play=yes', () => {
  it('waits for the first tap, since browsers do not allow audio before one', async () => {
    open('?play=yes');
    await wait(500);
    expect(prompt()).not.toBeNull();
    expect(audio.plucks).toHaveLength(0);
    expect(playButton().textContent).toBe('Play');
    expect(window.location.search).toBe('?play=yes');
  });

  it('starts at a tap anywhere, and the same tap still does what it was for', async () => {
    open('?play=yes');
    fireEvent.click(button('G'));
    await wait(100);
    expect(playButton().textContent).toBe('Stop');
    expect(prompt()).toBeNull();
    expect(audio.plucks.length).toBeGreaterThan(0);
    expect(button('G').getAttribute('aria-pressed')).toBe('true');
  });

  it('starts at Enter or Space, but not at other keys', async () => {
    open('?play=yes');
    fireEvent.keyDown(document.body, { key: 'Tab' });
    fireEvent.keyDown(document.body, { key: 'Shift' });
    await wait(100);
    expect(playButton().textContent).toBe('Play');
    expect(prompt()).not.toBeNull();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    await wait(100);
    expect(playButton().textContent).toBe('Stop');
  });

  it('plays once when the tap is on Play itself, rather than starting and stopping', async () => {
    open('?play=yes');
    fireEvent.click(playButton());
    await wait(100);
    expect(playButton().textContent).toBe('Stop');
    expect(prompt()).toBeNull();
  });

  it('starts only once: later taps do not restart or stop it', async () => {
    open('?play=yes');
    fireEvent.click(button('D'));
    await wait(100);
    fireEvent.click(button('A'));
    await wait(100);
    expect(playButton().textContent).toBe('Stop');
  });

  it('puts play=yes in the address while playing, and takes it out when stopped', async () => {
    open('');
    fireEvent.click(playButton());
    await settle();
    expect(window.location.search).toBe('?play=yes');
    fireEvent.click(playButton());
    await settle();
    expect(window.location.search).toBe('');
  });

  it('treats play=no, and anything else, as not asking', async () => {
    for (const value of ['no', '1', 'true', '']) {
      open(`?play=${value}`);
      fireEvent.click(button('G'));
      await wait(100);
      expect(prompt()).toBeNull();
      expect(playButton().textContent).toBe('Play');
      cleanup();
    }
  });

  it('starts nothing when the pattern fits no box, and stops asking', async () => {
    open('?play=yes&pattern=sweep&box=1');
    const empty = playButton().disabled;
    fireEvent.click(button('G'));
    await wait(100);
    expect(prompt()).toBeNull();
    if (empty) expect(playButton().textContent).toBe('Play');
  });
});

describe('theme in a link', () => {
  const theme = () => document.documentElement.dataset.theme;
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('opens in the theme the link asks for, without saving it as the visitor’s own', () => {
    localStorage.setItem('arpeggio-atlas-theme', 'dark');
    open('?theme=light');
    expect(theme()).toBe('light');
    expect(localStorage.getItem('arpeggio-atlas-theme')).toBe('dark');
  });

  it('keeps the visitor’s own theme when the link has none', () => {
    localStorage.setItem('arpeggio-atlas-theme', 'light');
    open('?key=2');
    expect(theme()).toBe('light');
  });

  it('opens in Dark for a visitor who had saved one of the retired dark themes', () => {
    localStorage.setItem('arpeggio-atlas-theme', 'warm-amber');
    open('?key=2');
    expect(theme()).toBe('dark');
  });

  it('uses the default theme for a first visit without one in the link', () => {
    open('');
    expect(theme()).toBe('dark');
    expect(window.location.search).toBe('');
  });

  it('puts the chosen theme in the address, saves it, and takes it out for the default', async () => {
    open('');
    const toggle = button('Dark theme');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle);
    await settle();
    expect(theme()).toBe('light');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(window.location.search).toBe('?theme=light');
    expect(localStorage.getItem('arpeggio-atlas-theme')).toBe('light');
    fireEvent.click(toggle);
    await settle();
    expect(theme()).toBe('dark');
    expect(window.location.search).toBe('');
  });

  it('carries the theme in the copied link', async () => {
    open('?theme=light&key=3');
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    fireEvent.click(button('Copy link'));
    await wait(0);
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}${window.location.pathname}?key=3&theme=light`,
    );
    Reflect.deleteProperty(navigator, 'clipboard');
  });
});

describe('copy link', () => {
  it('sits in the masthead, with the colour theme, not down in the neck card', () => {
    open('');
    const masthead = document.querySelector('.masthead')!;
    expect(masthead.contains(button('Copy link'))).toBe(true);
    expect(document.querySelector('.fretboard-panel')?.contains(button('Copy link'))).toBe(false);
  });

  const writeText = vi.fn<(text: string) => Promise<void>>();
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  beforeEach(() => {
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });
  afterEach(() => {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
    else Reflect.deleteProperty(navigator, 'clipboard');
  });
  const copy = async () => {
    fireEvent.click(button('Copy link'));
    await wait(0);
  };

  it('copies a link to the page as it is, even before the address bar has caught up', async () => {
    open('');
    fireEvent.click(button('G'));
    fireEvent.change(select('Pattern'), { target: { value: 'up-down' } });
    expect(window.location.search).toBe(''); // the address trails the page by a moment
    await copy();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}${window.location.pathname}?key=1&pattern=up-down`,
    );
  });

  it('copies a clean link for a fresh page, and keeps any hash out of it', async () => {
    window.history.replaceState(null, '', '/#notes');
    render(<App />);
    await copy();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/`);
  });

  it('says the link was copied, then goes quiet', async () => {
    open('');
    expect(screen.getByRole('status', { name: '' }).textContent).toBe('');
    await copy();
    expect(screen.getByText('Link copied')).not.toBeNull();
    await wait(copyMessageMs + 50);
    expect(screen.queryByText('Link copied')).toBeNull();
  });

  it('says so when the browser will not let it copy, and points to the address bar', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    open('');
    await copy();
    expect(screen.getByText(/Couldn’t copy/)).not.toBeNull();
    expect(screen.queryByText('Link copied')).toBeNull();
  });

  it('copies a link that opens as the page was, including the delay and sound', async () => {
    open('?key=4&mode=minor&sound=muted&delay=yes&delaytime=16th&bpm=88');
    await copy();
    const link = writeText.mock.calls[0][0];
    cleanup();
    open(new URL(link).search);
    expect(select('Rhythm').value).toBe('eighth');
    expect(tempo().value).toBe('88');
    fireEvent.click(button(/^Settings/));
    expect(select('Sound').value).toBe('muted');
    expect(select('Time').value).toBe('16th');
  });
});
