// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { strumGapSeconds } from '../src/hooks/usePatternPlayback';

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
const pitchClasses = () => audio.plucks.map((p) => p.midi % 12);

const toneButton = (name: RegExp) =>
  [...document.querySelectorAll<HTMLButtonElement>('.tone-list .tone-button')].find((b) =>
    name.test(b.getAttribute('aria-label') ?? ''),
  )!;

describe('clicking a tone in the Selected chord card', () => {
  it('sounds that one note, in the box the chord is played in', async () => {
    render(<App />);
    fireEvent.click(toneButton(/Play E,/));
    await wait(10);
    expect(audio.plucks).toHaveLength(1);
    expect(audio.plucks[0].midi % 12).toBe(4);
    // The same pitch as that tone in the strum of the chord, so the two agree.
    fireEvent.click(chordButton('C'));
    await wait(10);
    expect(audio.plucks.slice(1).map((p) => p.midi)).toContain(audio.plucks[0].midi);
  });

  it('has a button for each tone of the chord, so a triad has three and a 7th chord four', () => {
    render(<App />);
    expect(document.querySelectorAll('.tone-list .tone-button')).toHaveLength(3);
    fireEvent.click(button('7ths'));
    expect(document.querySelectorAll('.tone-list .tone-button')).toHaveLength(4);
    expect(toneButton(/Play B, the major 7th/)).toBeDefined();
  });

  it('follows the chord that is selected, and the box chosen on the neck', async () => {
    render(<App />);
    fireEvent.click(toneButton(/Play C,/));
    await wait(10);
    const low = audio.plucks[0].midi;
    audio.plucks = [];
    fireEvent.click(document.querySelector('.fretboard .hit[data-fret="12"]')!);
    fireEvent.click(toneButton(/Play C,/));
    await wait(10);
    expect(audio.plucks[0].midi).not.toBe(low);
    expect(audio.plucks[0].midi % 12).toBe(0);
    audio.plucks = [];
    fireEvent.click(chordButton('G'));
    audio.plucks = [];
    fireEvent.click(toneButton(/Play G,/));
    await wait(10);
    expect(audio.plucks[0].midi % 12).toBe(7);
  });

  it('works in the progression view, for the chord that is shown', async () => {
    render(<App />);
    fireEvent.click(button('Progression'));
    await wait(10);
    audio.plucks = [];
    fireEvent.click(toneButton(/the root/));
    await wait(10);
    expect(audio.plucks).toHaveLength(1);
    const name = document.querySelector('.chord-name')!.textContent!;
    expect(name).toBe('C');
    expect(audio.plucks[0].midi % 12).toBe(0);
  });

  it('shows the same message as Play when the browser will not play audio', async () => {
    audio.ensure = () => Promise.reject(new Error('blocked'));
    render(<App />);
    fireEvent.click(toneButton(/Play E,/));
    await wait(10);
    expect(screen.getByRole('alert').textContent).toContain('blocked');
  });
});

describe('clicking a chord button', () => {
  it('sounds the chord as a strum, low to high, a moment apart', async () => {
    render(<App />);
    fireEvent.click(chordButton('F'));
    await wait(10);
    // F major: F, A, C.
    expect([...new Set(pitchClasses())].sort((a, b) => a - b)).toEqual([0, 5, 9]);
    expect(audio.plucks).toHaveLength(3);
    const midis = audio.plucks.map((p) => p.midi);
    expect(midis).toEqual([...midis].sort((a, b) => a - b));
    const times = audio.plucks.map((p) => p.time);
    expect(times[1] - times[0]).toBeCloseTo(strumGapSeconds);
    expect(times[2] - times[1]).toBeCloseTo(strumGapSeconds);
  });

  it('sounds all four notes of a 7th chord', async () => {
    render(<App />);
    fireEvent.click(button('7ths'));
    audio.plucks = [];
    fireEvent.click(chordButton('G7'));
    await wait(10);
    expect(audio.plucks).toHaveLength(4);
    expect([...new Set(pitchClasses())].sort((a, b) => a - b)).toEqual([2, 5, 7, 11]);
  });

  it('sounds the same chord each time it is clicked, selected or not', async () => {
    render(<App />);
    fireEvent.click(chordButton('C'));
    fireEvent.click(chordButton('C'));
    await wait(10);
    expect(audio.plucks).toHaveLength(6);
  });

  it('plays the chord in the box that is chosen on the neck', async () => {
    render(<App />);
    fireEvent.click(chordButton('C'));
    await wait(10);
    const low = audio.plucks.map((p) => p.midi);
    audio.plucks = [];
    fireEvent.click(document.querySelector('.fretboard .hit[data-fret="12"]')!);
    expect(audio.plucks).toHaveLength(0); // the neck itself makes no sound
    fireEvent.click(chordButton('C'));
    await wait(10);
    const high = audio.plucks.map((p) => p.midi);
    expect(Math.min(...high)).toBeGreaterThan(Math.min(...low));
  });

  it('sounds the chords of a progression, in the box chosen for each', async () => {
    render(<App />);
    fireEvent.click(button('Progression'));
    audio.plucks = [];
    const buttons = document.querySelectorAll<HTMLButtonElement>('.progression-chords button');
    fireEvent.click(buttons[1]); // I – IV – V: F
    await wait(10);
    expect([...new Set(pitchClasses())].sort((a, b) => a - b)).toEqual([0, 5, 9]);
    audio.plucks = [];
    fireEvent.click(buttons[2]); // G
    await wait(10);
    expect([...new Set(pitchClasses())].sort((a, b) => a - b)).toEqual([2, 7, 11]);
  });

  it('uses the sound chosen in the settings: a click goes through the same engine', async () => {
    render(<App />);
    fireEvent.click(chordButton('Am'));
    await wait(10);
    expect(audio.ensures).toBe(1);
    expect(audio.resets).toBe(0); // it never restarts the audio a loop might be using
  });
});

describe('clicking a key button', () => {
  it('sounds the key’s tonic, in the octave from C3 to B3', async () => {
    render(<App />);
    for (const [name, pitchClass] of [
      ['G', 7],
      ['D', 2],
      ['F♯', 6],
      ['B♭', 10],
    ] as const) {
      audio.plucks = [];
      fireEvent.click(button(name));
      await wait(10);
      expect(audio.plucks).toHaveLength(1);
      expect(audio.plucks[0].midi).toBe(48 + pitchClass);
    }
  });

  it('sounds the minor key’s tonic when the minor scale is chosen', async () => {
    render(<App />);
    fireEvent.click(button('Natural minor'));
    expect(audio.plucks).toHaveLength(0);
    audio.plucks = [];
    fireEvent.click(button('Am'));
    await wait(10);
    expect(audio.plucks.map((p) => p.midi)).toEqual([48 + 9]);
  });
});

describe('what stays silent', () => {
  it('makes no sound for the switches, the neck, or the controls', async () => {
    render(<App />);
    fireEvent.click(button('Natural minor'));
    fireEvent.click(button('Major'));
    fireEvent.click(button('Progression'));
    fireEvent.click(button('Single chord'));
    fireEvent.click(button('Triads'));
    fireEvent.click(button('7ths'));
    fireEvent.click(document.querySelector('.fretboard .hit[data-fret="5"]')!);
    fireEvent.change(screen.getByRole('combobox', { name: 'Pattern' }), {
      target: { value: 'descending' },
    });
    await wait(50);
    expect(audio.plucks).toHaveLength(0);
    expect(audio.ensures).toBe(0);
  });

  it('says so, as Play does, when the browser will not play audio, and stops saying so once it does', async () => {
    audio.ensure = () => Promise.reject(new Error('blocked'));
    render(<App />);
    fireEvent.click(chordButton('F'));
    await wait(10);
    expect(audio.plucks).toHaveLength(0);
    expect(screen.getByRole('alert').textContent).toContain('Audio is unavailable');
    expect(screen.getByRole('alert').textContent).toContain('blocked');
    // The click still did its other job.
    expect(chordButton('F').getAttribute('aria-pressed')).toBe('true');
    audio.ensure = () => Promise.resolve();
    fireEvent.click(chordButton('G'));
    await wait(10);
    expect(audio.plucks.length).toBeGreaterThan(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('while a loop is playing', () => {
  it('keeps the other buttons quiet, but they still do their job, and the loop carries on', async () => {
    render(<App />);
    fireEvent.click(document.querySelector('.play-button')!);
    await wait(100);
    const resets = audio.resets;
    fireEvent.click(chordButton('G'));
    fireEvent.click(document.querySelector('.tone-list .tone-button')!);
    fireEvent.click(button('G'));
    await wait(100);
    expect(audio.ensures).toBe(0);
    expect(audio.resets).toBe(resets);
    // Choosing a chord or key still works, silently.
    expect(button('G').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.play-button')?.textContent).toBe('Stop');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the progression chords and the key buttons quiet too', async () => {
    render(<App />);
    fireEvent.click(button('Progression'));
    fireEvent.click(document.querySelector('.play-button')!);
    await wait(100);
    const chords = document.querySelectorAll<HTMLButtonElement>('.progression-chords button');
    fireEvent.click(chords[chords.length - 1]);
    fireEvent.click(button('D'));
    await wait(100);
    expect(audio.ensures).toBe(0);
    expect(document.querySelector('.play-button')?.textContent).toBe('Stop');
  });

  it('sounds the buttons again once it is stopped', async () => {
    render(<App />);
    fireEvent.click(document.querySelector('.play-button')!);
    await wait(100);
    fireEvent.click(chordButton('G'));
    expect(audio.ensures).toBe(0);
    fireEvent.click(document.querySelector('.play-button')!);
    await wait(100);
    expect(document.querySelector('.play-button')?.textContent).toBe('Play');
    fireEvent.click(chordButton('F'));
    await wait(10);
    expect(audio.ensures).toBe(1);
  });
});
