// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/App';

afterEach(cleanup);

const hit = (fret: number) => document.querySelector(`.fretboard .hit[data-fret="${fret}"]`)!;
const summary = () => document.querySelector('.shape-summary')?.textContent;

describe('App interaction', () => {
  it('offers the guitar sounds in the settings popover, starting on Clean, and lets you change them', () => {
    render(<App />);
    const sound = screen.getByRole('combobox', { name: 'Sound' }) as HTMLSelectElement;
    expect(screen.getByRole('group', { name: 'Sound and delay settings' }).contains(sound)).toBe(
      true,
    );
    expect(document.querySelector('.pattern-controls')?.contains(sound)).toBe(false);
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
        expect(document.querySelector('.detail .chord-name')?.textContent).toBe(
          chord.querySelector('strong')?.textContent,
        );
      }
    }
  });

  it('switches key, mode, and position without crashing', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '7ths' }));
    fireEvent.click(screen.getByRole('button', { name: 'Natural minor' }));
    fireEvent.click(hit(1));
    fireEvent.click(hit(19));
    expect(document.querySelector('.fretboard .window')).not.toBeNull();
    fireEvent.click(hit(19));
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
  it('starts the box at the fret clicked', () => {
    render(<App />);
    expect(summary()).toMatch(/^Every position shown/);
    fireEvent.click(hit(10));
    expect(summary()).toMatch(/^Frets 10–13 /);
    expect(document.querySelector('.fretboard .window:not(.preview)')).not.toBeNull();
    fireEvent.click(hit(7));
    expect(summary()).toMatch(/^Frets 7–10 /);
  });

  it('starts boxes on the preset starts and at both ends of the neck', () => {
    render(<App />);
    fireEvent.click(hit(9));
    expect(summary()).toMatch(/^Frets 9–12 /);
    fireEvent.click(hit(0));
    expect(summary()).toMatch(/^Frets 1–4 plus open strings/);
    fireEvent.click(hit(22));
    expect(summary()).toMatch(/^Frets 19–22 /);
  });

  it('goes back to every position when the chosen box is clicked again', () => {
    render(<App />);
    fireEvent.click(hit(6));
    expect(summary()).toMatch(/^Frets 6–9 .*click it again to show every position/);
    fireEvent.click(hit(6));
    expect(summary()).toMatch(/^Every position shown/);
    expect(document.querySelector('.fretboard .window:not(.preview)')).toBeNull();
    // Play uses the box that was last chosen while every position is shown.
    expect(summary()).toMatch(/Play uses frets 6–9/);
    fireEvent.click(hit(6));
    expect(summary()).toMatch(/^Frets 6–9 /);
  });

  it('has no Box select: the neck is how a box is chosen', () => {
    render(<App />);
    expect(screen.queryByRole('combobox', { name: 'Box' })).toBeNull();
  });

  it('covers the whole neck with click areas, open strings to the last fret', () => {
    render(<App />);
    expect(document.querySelectorAll('.fretboard .hit')).toHaveLength(23);
  });

  it('previews the window that would start under the pointer, without choosing it', () => {
    render(<App />);
    fireEvent.mouseEnter(hit(14));
    expect(document.querySelectorAll('.fretboard .window.preview')).toHaveLength(1);
    expect(summary()).toMatch(/^Every position shown/);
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

describe('Delay: switch and settings behind the gear', () => {
  const gear = () => screen.getByRole('button', { name: /^Settings/ });
  const popover = () => screen.getByRole('group', { name: 'Sound and delay settings' });
  const toggle = () => screen.getByRole('button', { name: 'Delay' });

  it('has its on/off switch in the popover, not with the playback controls, starting off', () => {
    render(<App />);
    expect(document.querySelector('.pattern-controls')?.textContent).not.toMatch(/Delay/);
    expect(popover().contains(toggle())).toBe(true);
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(gear().getAttribute('aria-label')).toBe('Settings');
    fireEvent.click(gear());
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(gear().getAttribute('aria-label')).toBe('Settings (delay on)');
    expect(gear().classList.contains('is-active')).toBe(true);
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(gear().classList.contains('is-active')).toBe(false);
  });

  it('keeps it all hidden until the gear is opened', () => {
    render(<App />);
    expect(gear().getAttribute('aria-expanded')).toBe('false');
    expect(popover().classList.contains('is-open')).toBe(false);
    fireEvent.click(gear());
    expect(gear().getAttribute('aria-expanded')).toBe('true');
    expect(popover().classList.contains('is-open')).toBe(true);
  });

  it('offers the note values, which can be set while the delay is off or on', () => {
    render(<App />);
    fireEvent.click(gear());
    const time = screen.getByRole('combobox', { name: 'Time' }) as HTMLSelectElement;
    expect([...time.options].map((o) => o.textContent)).toEqual([
      '1/16',
      '1/8',
      'Dotted 1/8',
      '1/4',
    ]);
    expect(time.selectedOptions[0].textContent).toBe('Dotted 1/8');
    const repeats = screen.getByRole('slider', { name: 'Repeats' }) as HTMLInputElement;
    const mix = screen.getByRole('slider', { name: 'Mix' }) as HTMLInputElement;
    fireEvent.change(time, { target: { value: '8th' } });
    fireEvent.change(repeats, { target: { value: '0.6' } });
    fireEvent.change(mix, { target: { value: '0.8' } });
    fireEvent.click(toggle()); // switching on keeps what was set
    expect(time.value).toBe('8th');
    expect(repeats.value).toBe('0.6');
    expect(mix.value).toBe('0.8');
  });

  it('keeps its settings when the popover is closed, by the gear, Escape, or an outside tap', () => {
    render(<App />);
    fireEvent.click(gear());
    fireEvent.change(screen.getByRole('combobox', { name: 'Time' }), { target: { value: '8th' } });
    fireEvent.click(gear());
    expect(popover().classList.contains('is-open')).toBe(false);
    fireEvent.click(gear());
    expect(popover().classList.contains('is-open')).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(popover().classList.contains('is-open')).toBe(false);
    expect(document.activeElement).toBe(gear());
    fireEvent.click(gear());
    fireEvent.pointerDown(document.body);
    expect(popover().classList.contains('is-open')).toBe(false);
    fireEvent.click(gear());
    expect((screen.getByRole('combobox', { name: 'Time' }) as HTMLSelectElement).value).toBe('8th');
  });
});

describe('choosing an area in the progression view', () => {
  const toProgression = () => fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
  const region = () => document.querySelector('.fretboard .window.region');
  const preview = () => document.querySelector('.fretboard .window.preview');
  const widthOf = (el: Element | null) => Number(el?.getAttribute('width'));

  it('starts with the app choosing freely, and says the neck can be clicked', () => {
    render(<App />);
    toProgression();
    expect(region()).toBeNull();
    expect(summary()).toMatch(/boxes chosen to keep your hand close.*click the neck/);
  });

  it('keeps every chord near the fret clicked, and shows the area', () => {
    render(<App />);
    toProgression();
    fireEvent.click(hit(10));
    expect(region()).not.toBeNull();
    expect(summary()).toMatch(/every box kept within frets 8–15/);
    // Whichever chord is shown, its box lies inside the area: it is in the first progression,
    // so step through the chords.
    for (const chordButton of document.querySelectorAll<HTMLButtonElement>(
      '.progression-chords .chord',
    )) {
      fireEvent.click(chordButton);
      const [from, to] = summary()!
        .match(/^Frets (\d+)–(\d+)/)!
        .slice(1)
        .map(Number);
      expect(from).toBeGreaterThanOrEqual(8);
      expect(to).toBeLessThanOrEqual(15);
    }
  });

  it('goes back to automatic when the chosen area is clicked again', () => {
    render(<App />);
    toProgression();
    fireEvent.click(hit(10));
    fireEvent.click(hit(10));
    expect(region()).toBeNull();
    expect(summary()).toMatch(/boxes chosen to keep your hand close/);
  });

  it('previews the whole area under the pointer, wider than one box, but not the chosen one', () => {
    render(<App />);
    toProgression();
    fireEvent.mouseEnter(hit(10));
    const area = widthOf(preview());
    fireEvent.mouseLeave(document.querySelector('.fretboard')!);
    fireEvent.click(hit(10));
    fireEvent.mouseEnter(hit(10));
    expect(preview()).toBeNull();
    fireEvent.mouseEnter(hit(14));
    expect(preview()).not.toBeNull();
    fireEvent.click(hit(10)); // back to free
    fireEvent.click(screen.getByRole('button', { name: 'Single chord' }));
    fireEvent.mouseEnter(hit(14));
    expect(area).toBeGreaterThan(widthOf(preview()));
  });

  it('keeps the area when the progression view is left and returned to, apart from a chord pick', () => {
    render(<App />);
    toProgression();
    fireEvent.click(hit(5));
    fireEvent.click(screen.getByRole('button', { name: 'Single chord' }));
    expect(region()).toBeNull(); // a single chord shows its own box, not the area
    toProgression();
    expect(region()).not.toBeNull();
  });

  it('plans every chord whichever area is clicked, from the open strings to the top of the neck', () => {
    render(<App />);
    toProgression();
    for (const fret of [0, 1, 5, 10, 15, 19, 22]) {
      fireEvent.click(hit(fret));
      expect(summary(), `fret ${fret}`).toMatch(/every box kept within frets/);
      expect(region(), `fret ${fret}`).not.toBeNull();
      fireEvent.click(hit(fret)); // the same area again clears it
      expect(region()).toBeNull();
    }
  });
});

describe('scale switch on narrow screens', () => {
  it('keeps the full name "Natural minor" for assistive tech while showing the short "Minor" label on phones', () => {
    render(<App />);
    const minor = screen.getByRole('button', { name: 'Natural minor' });
    expect(minor.getAttribute('aria-label')).toBe('Natural minor');
    expect(minor.querySelector('.label-long')?.textContent).toBe('Natural minor');
    const short = minor.querySelector('.label-short');
    expect(short?.textContent).toBe('Minor');
    expect(short?.getAttribute('aria-hidden')).toBe('true');
    // Major has no short form, so it is a plain label.
    const major = screen.getByRole('button', { name: 'Major' });
    expect(major.querySelector('.label-short')).toBeNull();
    fireEvent.click(minor);
    expect(minor.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('notation under the tab', () => {
  const staff = () => screen.getByRole('img', { name: /standard notation/i });

  it('shows the tab and the staff side by side, with the chord named above the staff', () => {
    render(<App />);
    const pair = document.querySelector('.readout-pair')!;
    expect(pair.contains(screen.getByLabelText('Tab'))).toBe(true);
    expect(pair.contains(staff())).toBe(true);
    expect(pair.querySelector('.notation-label')?.textContent).toBe('C');
  });

  it('writes the key signature for the chosen key and follows a pattern change', () => {
    render(<App />);
    const before = staff().getAttribute('aria-label');
    fireEvent.click(screen.getByRole('button', { name: 'G' }));
    expect(staff().getAttribute('aria-label')).not.toBe(before);
    const rhythm = screen.getByRole('combobox', { name: 'Rhythm' });
    fireEvent.change(rhythm, { target: { value: 'quarter' } });
    const count = Number(
      document.querySelector('.pattern-readout .hint')?.textContent?.match(/^(\d+) notes/)?.[1],
    );
    expect(count).toBeGreaterThan(0);
    expect(document.querySelectorAll('.notation g.note')).toHaveLength(count);
  });

  it('labels each chord of a progression above the staff', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
    const labels = [...document.querySelectorAll('.notation-label')].map((l) => l.textContent);
    expect(labels).toEqual(['C', 'F', 'G']);
  });
});

describe('the selected chord card in progression view', () => {
  const card = () => document.querySelector('.detail')!;
  const detail = () => card().querySelector('.progression-detail');
  const chordButton = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('.chord-panel button.chord')].find((b) =>
      b.textContent?.includes(name),
    )!;

  it('adds nothing in chord view, and the chord’s place in the loop in progression view', () => {
    render(<App />);
    expect(detail()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
    const strip = card().querySelector('.step-strip')!;
    expect(strip.getAttribute('aria-label')).toBe('Chord 1 of 3');
    expect([...strip.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'IC',
      'IVF',
      'VG',
    ]);
    expect(strip.querySelector('[aria-current="step"]')?.textContent).toBe('IC');
  });

  it('follows the chord chosen, and says which box it is in and how the hand moved', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
    fireEvent.click(chordButton('F'));
    expect(card().querySelector('.step-strip')?.getAttribute('aria-label')).toBe('Chord 2 of 3');
    expect(card().querySelector('[aria-current="step"]')?.textContent).toBe('IVF');
    const box = card().querySelector('.detail-box')!.textContent!;
    expect(box).toMatch(/^Frets \d+–\d+/);
    expect(box).toMatch(/(same box as C|(up|down) \d+ frets? from C)$/);
  });

  it('names the guide tones that lead into and out of a 7th chord', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
    fireEvent.click(screen.getByRole('button', { name: '7ths' }));
    const select = screen.getByRole('combobox', { name: 'Progression' }) as HTMLSelectElement;
    const index = [...select.options].findIndex((o) => /^ii7 – V7 – Imaj7/.test(o.text));
    fireEvent.change(select, { target: { value: String(index) } });
    fireEvent.click(chordButton('G7'));
    const lines = [...card().querySelectorAll('.detail-guides li')].map((li) => li.textContent);
    expect(lines).toEqual([
      'The 7th (C) of Dm7 falls a half step to this 3rd (B)',
      'This 7th (F) falls a half step to the 3rd (E) of Cmaj7',
    ]);
    fireEvent.click(chordButton('Dm7'));
    expect([...card().querySelectorAll('.detail-guides li')].map((li) => li.textContent)).toEqual([
      'This 7th (C) falls a half step to the 3rd (B) of G7',
    ]);
  });

  it('suggests 7ths for triads, where there are no guide tones', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
    expect(card().querySelector('.detail-guides')?.textContent).toBe(
      'Switch to 7ths to see guide tones',
    );
  });

  it('keeps the room for two guide tones with 7th chords, so the card does not change height', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Progression' }));
    expect(card().querySelector('.detail-guides.reserve-room')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '7ths' }));
    expect(card().querySelector('.detail-guides.reserve-room')).not.toBeNull();
  });
});
