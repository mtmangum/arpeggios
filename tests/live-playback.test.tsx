// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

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
  audio.stops = 0;
  audio.resets = 0;
  audio.delays = [];
  audio.frozenAt = undefined;
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const button = (name: string) => screen.getByRole('button', { name });
const playButton = () => document.querySelector<HTMLButtonElement>('.play-button')!;
const select = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement;
const neck = (fret: number) => document.querySelector(`.fretboard .hit[data-fret="${fret}"]`)!;
const tempo = () => screen.getByRole('spinbutton', { name: 'Tempo' });
const pitchClasses = (since: number) =>
  new Set(audio.plucks.filter((p) => p.time > since).map((p) => p.midi % 12));
const now = () => Date.now() / 1000;

/** Starting a run always clears the audio first, so only stops after this point count. */
let stopsAtStart = 0;
const stopsSinceStart = () => audio.stops - stopsAtStart;

async function start() {
  render(<App />);
  fireEvent.click(playButton());
  await wait(100);
  expect(playButton().textContent).toBe('Stop');
  stopsAtStart = audio.stops;
}

describe('delay while playing', () => {
  it('follows the tempo and the controls without stopping', async () => {
    await start();
    const last = () => audio.delays[audio.delays.length - 1];
    expect(last()).toBeUndefined(); // off to begin with
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(button('Delay'));
    expect(last()?.seconds).toBeCloseTo(0.45); // the dotted eighth it starts on, at 100 bpm
    fireEvent.change(select('Time'), { target: { value: 'quarter' } });
    expect(last()?.seconds).toBeCloseTo(0.6); // a quarter note at 100 bpm
    fireEvent.change(tempo(), { target: { value: '120' } });
    expect(last()?.seconds).toBeCloseTo(0.5);
    fireEvent.change(screen.getByRole('slider', { name: 'Repeats' }), { target: { value: '0.7' } });
    expect(last()?.feedback).toBeCloseTo(0.7);
    fireEvent.change(screen.getByRole('slider', { name: 'Mix' }), { target: { value: '0.9' } });
    expect(last()?.mix).toBeCloseTo(0.9);
    fireEvent.click(button('Delay'));
    expect(last()).toBeUndefined();
    await wait(500);
    expect(playButton().textContent).toBe('Stop');
    expect(stopsSinceStart()).toBe(0);
  });
});

describe('playing through changes', () => {
  it('plays straight away with every position shown, using the first box', async () => {
    await start();
    await wait(3000);
    expect(audio.plucks.length).toBeGreaterThan(8);
    // C major in the box at the nut: only C, E and G.
    expect(pitchClasses(0)).toEqual(new Set([0, 4, 7]));
  });

  it('keeps playing when the chord changes, finishing the pattern before it does', async () => {
    await start();
    await wait(1000);
    fireEvent.click(screen.getAllByRole('button', { name: /^ii/ })[0]);
    const changed = now();
    await wait(4000);
    expect(playButton().textContent).toBe('Stop');
    expect(stopsSinceStart()).toBe(0);
    // The C major pattern (8 eighth notes at 100 bpm: 2.4 s, begun about 1 s before the click)
    // plays to its end; from then on it is all D minor: D, F and A.
    const between = (from: number, to: number) =>
      new Set(audio.plucks.filter((p) => p.time > from && p.time < to).map((p) => p.midi % 12));
    expect(between(changed, changed + 1.3)).toEqual(new Set([0, 4, 7]));
    expect(pitchClasses(changed + 1.6)).toEqual(new Set([2, 5, 9]));
  });

  it('keeps playing when the pattern, rhythm, tempo, position, key, mode, and extension change', async () => {
    await start();
    const changes: (() => void)[] = [
      () => fireEvent.change(select('Pattern'), { target: { value: 'descending' } }),
      () => fireEvent.change(select('Rhythm'), { target: { value: 'triplet' } }),
      () => fireEvent.change(tempo(), { target: { value: '140' } }),
      () => fireEvent.click(neck(5)),
      () => fireEvent.click(button('7ths')),
      () => fireEvent.click(button('G')),
      () => fireEvent.click(button('Natural minor')),
      () => fireEvent.click(neck(5)), // the chosen box again: every position
    ];
    for (const change of changes) {
      change();
      await wait(1500);
      expect(playButton().textContent).toBe('Stop');
      expect(stopsSinceStart()).toBe(0);
    }
    const before = audio.plucks.length;
    await wait(2000);
    expect(audio.plucks.length).toBeGreaterThan(before);
    // The G key in natural minor is its relative minor, E minor; its i7 is Em7: E, G, B, D.
    expect(pitchClasses(now() - 1.5)).toEqual(new Set([4, 7, 11, 2]));
  });

  it('switches between up-the-box and by-string patterns without stopping', async () => {
    await start();
    const heard = (since: number) => audio.plucks.filter((p) => p.time > since).length;
    for (const id of ['travis', 'p-i-m-a', 'sweep', 'ascending']) {
      fireEvent.change(select('Pattern'), { target: { value: id } });
      const changed = now();
      await wait(2500);
      expect(playButton().textContent, id).toBe('Stop');
      expect(stopsSinceStart(), id).toBe(0);
      expect(heard(changed + 1), id).toBeGreaterThan(3);
    }
  });

  it('does not restart the loop when nothing has changed', async () => {
    await start();
    await wait(3000);
    const times = audio.plucks.map((p) => p.time);
    const gaps = times.slice(1).map((time, i) => +(time - times[i]).toFixed(3));
    // Eighth notes at 100 bpm: every gap is the same 0.3 s, with no hiccup.
    expect(new Set(gaps)).toEqual(new Set([0.3]));
  });

  it('says so when the browser stops the audio, and Play brings it back', async () => {
    await start();
    await wait(1000);
    audio.frozenAt = now();
    await wait(1500);
    expect(playButton().textContent).toBe('Play');
    expect(screen.getByRole('alert').textContent).toContain('The browser stopped the audio');
    expect(audio.resets).toBe(1);
    audio.frozenAt = undefined;
    const before = audio.plucks.length;
    fireEvent.click(playButton());
    await wait(1500);
    expect(playButton().textContent).toBe('Stop');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(audio.plucks.length).toBeGreaterThan(before);
  });

  it('stops only when Stop is pressed', async () => {
    await start();
    fireEvent.click(playButton());
    expect(playButton().textContent).toBe('Play');
    expect(stopsSinceStart()).toBeGreaterThan(0);
    const count = audio.plucks.length;
    await wait(2000);
    expect(audio.plucks.length).toBe(count);
  });
});

describe('progression mode', () => {
  const progressionTab = () => button('Progression');

  it('plays the whole progression and follows the sounding chord on the neck', async () => {
    render(<App />);
    fireEvent.click(progressionTab());
    fireEvent.click(button('7ths'));
    fireEvent.change(select('Progression'), { target: { value: '1' } });
    const chords = [...document.querySelectorAll('.progression-chords .chord strong')].map(
      (el) => el.textContent,
    );
    expect(chords.length).toBeGreaterThanOrEqual(3);
    fireEvent.click(playButton());
    await wait(100);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      await wait(250);
      seen.add(document.querySelector('.progression-chords .is-sounding strong')!.textContent!);
      // The neck shows the chord that is sounding.
      expect(document.querySelector('#fretboard-title')!.textContent).toContain(
        document.querySelector('.progression-chords .is-sounding strong')!.textContent!,
      );
    }
    expect([...seen].sort()).toEqual([...new Set(chords)].sort());
  });

  it('keeps playing across switching progression, view, and key', async () => {
    render(<App />);
    fireEvent.click(playButton());
    await wait(100);
    stopsAtStart = audio.stops;
    for (const change of [
      () => fireEvent.click(progressionTab()),
      () => fireEvent.change(select('Progression'), { target: { value: '2' } }),
      () => fireEvent.click(button('A')),
      () => fireEvent.click(button('Single chord')),
    ]) {
      change();
      await wait(1500);
      expect(playButton().textContent).toBe('Stop');
      expect(stopsSinceStart()).toBe(0);
    }
  });

  it('shows the 7th-to-3rd resolution of a ii–V–I and rings those notes', () => {
    render(<App />);
    fireEvent.click(progressionTab());
    fireEvent.click(button('7ths'));
    const options = [...select('Progression').options];
    const index = options.findIndex((option) => /^ii7 – V7 – Imaj7/.test(option.text));
    expect(index).toBeGreaterThanOrEqual(0);
    fireEvent.change(select('Progression'), { target: { value: String(index) } });
    const text = document.querySelector('.guide-list')!.textContent!;
    expect(text).toContain('Dm7 → G7');
    expect(text).toContain('the 7th (C) falls a half step to the 3rd (B)');
    expect(text).toContain('G7 → Cmaj7');
    expect(document.querySelectorAll('.fretboard .mark').length).toBeGreaterThan(0);
  });
});

describe('the tab and the notation follow the playing note', () => {
  const scrolled: { card: Element; left: number }[] = [];
  const widths = { scrollWidth: 4000, clientWidth: 300 };
  const originals = new Map<string, PropertyDescriptor | undefined>();

  beforeEach(() => {
    scrolled.length = 0;
    // jsdom has no layout: say the cards hold far more than they show, and record the scrolls.
    for (const name of ['scrollWidth', 'clientWidth'] as const) {
      originals.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
      Object.defineProperty(HTMLElement.prototype, name, {
        configurable: true,
        get: () => widths[name],
      });
    }
    Element.prototype.scrollTo = function (this: Element, options?: ScrollToOptions | number) {
      scrolled.push({ card: this, left: typeof options === 'object' ? (options.left ?? 0) : 0 });
    } as typeof Element.prototype.scrollTo;
  });
  afterEach(() => {
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
      else Reflect.deleteProperty(HTMLElement.prototype, name);
    }
    Reflect.deleteProperty(Element.prototype, 'scrollTo');
  });

  const tab = () => document.querySelector('.readout-pair .tab')!;
  const staff = () => document.querySelector('.notation-scroll')!;

  it('scrolls both cards ahead as the notes go by, and stops when playback does', async () => {
    window.history.replaceState(null, '', '/?rhythm=sixteenth&view=progression');
    render(<App />);
    fireEvent.click(playButton());
    await wait(4000);
    const forTab = scrolled.filter((s) => s.card === tab());
    const forStaff = scrolled.filter((s) => s.card === staff());
    expect(forTab.length).toBeGreaterThan(0);
    expect(forStaff.length).toBeGreaterThan(0);
    // Always forward while the notes advance (nothing here is the loop starting again).
    expect(forTab.map((s) => s.left)).toEqual([...forTab.map((s) => s.left)].sort((a, b) => a - b));
    for (const s of scrolled) expect(s.left).toBeGreaterThanOrEqual(0);

    fireEvent.click(playButton());
    await wait(100);
    const after = scrolled.length;
    await wait(3000);
    expect(scrolled.length).toBe(after);
  });

  it('does not scroll anything before Play', async () => {
    render(<App />);
    await wait(2000);
    expect(scrolled).toHaveLength(0);
  });
});
