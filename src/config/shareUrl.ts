import {
  arpeggioPatterns,
  defaultSpan,
  instruments,
  patternsFor,
  subdivisions,
  type Instrument,
  type Subdivision,
} from '../domain';
import { MusicalKey, type Extension, type Mode } from '../theory';
import { defaultTheme, readTheme, type ThemePreference } from './themes';
import { defaultVoiceFor, delayDivisions, maxFeedback, voicesFor } from '../services';

/**
 * Everything about the page that can be shared as a link. The address bar holds it as a query
 * string, so a link to the app (a static page) opens with the same key, chord, box, pattern,
 * tempo and sound. Values that are the defaults are left out, so a fresh page has a clean URL.
 */
export interface ShareState {
  view: 'chord' | 'progression';
  /** The guitar neck or the piano keyboard, with that instrument's sounds and patterns. */
  instrument: Instrument;
  /** Index into the circle of fifths, 0 (C) to 11 (F). */
  keyIndex: number;
  mode: Mode;
  extension: Extension;
  /** Chord view: the chord, as a 0-based degree. */
  degree: number;
  /** Chord view: the box the neck shows, or every position. */
  position: number | 'all';
  /** Chord view with every position shown: the box Play uses. */
  lastBox: number;
  /** Progression view: which of the key's progressions, 0-based. */
  progressionIndex: number;
  /** Progression view: the start the neck was clicked at, to keep every box near it. */
  area: number | null;
  /** Progression view: the chord the neck shows when nothing is playing, as a 0-based step. */
  focusStep: number;
  patternId: string;
  subdivision: Subdivision;
  tempo: number;
  /** A sound of the instrument (see `voicesFor`). */
  voiceId: string;
  /** The colour theme. */
  theme: ThemePreference;
  /**
   * Whether the link asks for playback (`play=yes`). Browsers only let audio start from a tap or
   * key press, so the page starts playing at the first one rather than on load.
   */
  play: boolean;
  delay: { enabled: boolean; division: string; feedback: number; mix: number };
}

export const tempoRange = { min: 40, max: 220 } as const;
/** The last fret a box can start on, so it still fits on the neck. */
export const lastBoxStart = 22 - defaultSpan + 1;

export const defaultShareState: ShareState = {
  view: 'chord',
  instrument: 'guitar',
  keyIndex: 0,
  mode: 'major',
  extension: 'triads',
  degree: 0,
  position: 'all',
  lastBox: 1,
  progressionIndex: 0,
  area: null,
  focusStep: 0,
  patternId: arpeggioPatterns[0].id,
  subdivision: 'eighth',
  tempo: 100,
  voiceId: defaultVoiceFor('guitar').id,
  theme: defaultTheme,
  play: false,
  delay: { enabled: false, division: 'dotted-8th', feedback: 0.4, mix: 0.35 },
};

const wholeNumber = (text: string | null): number | undefined =>
  text !== null && /^\d{1,4}$/.test(text) ? Number(text) : undefined;

const decimal = (text: string | null): number | undefined =>
  text !== null && /^\d{1,2}(\.\d{1,3})?$/.test(text) ? Number(text) : undefined;

const inRange = (value: number | undefined, low: number, high: number): number | undefined =>
  value !== undefined && value >= low && value <= high ? value : undefined;

const oneOf = <T extends string>(text: string | null, options: readonly T[]): T | undefined =>
  options.find((option) => option === text);

/** Two decimals are plenty for a slider, and keep the URL short. */
const round = (value: number) => String(Math.round(value * 100) / 100);

/**
 * Reads a query string into a full state. Anything missing, misspelled or out of range falls back
 * to its default, so an old or hand-edited link never breaks the page. A link without a theme
 * leaves the visitor's own, which is `fallbackTheme`.
 */
export function parseShareState(
  search: string,
  fallbackTheme: ThemePreference = defaultTheme,
): ShareState {
  const d = defaultShareState;
  const q = new URLSearchParams(search);
  const box = q.get('box');
  const instrument = oneOf(q.get('instrument'), instruments) ?? d.instrument;
  const extension =
    oneOf(q.get('chords'), ['triads', 'sevenths', 'ninths', 'sus2', 'sus4'] as const) ??
    d.extension;
  // The palette holds seven chords, or ten for sus: a degree past the end is the default.
  const chordCount = new MusicalKey(0, 'major').chordsFor(extension).length;
  return {
    view: oneOf(q.get('view'), ['chord', 'progression'] as const) ?? d.view,
    instrument,
    keyIndex: inRange(wholeNumber(q.get('key')), 0, MusicalKey.count - 1) ?? d.keyIndex,
    mode: oneOf(q.get('mode'), ['major', 'minor'] as const) ?? d.mode,
    extension,
    degree: (inRange(wholeNumber(q.get('degree')), 1, chordCount) ?? d.degree + 1) - 1,
    position: box === 'all' ? 'all' : (inRange(wholeNumber(box), 1, lastBoxStart) ?? d.position),
    lastBox: inRange(wholeNumber(q.get('from')), 1, lastBoxStart) ?? d.lastBox,
    progressionIndex:
      (inRange(wholeNumber(q.get('progression')), 1, 5) ?? d.progressionIndex + 1) - 1,
    area: inRange(wholeNumber(q.get('area')), 1, lastBoxStart) ?? d.area,
    focusStep: (inRange(wholeNumber(q.get('step')), 1, 8) ?? d.focusStep + 1) - 1,
    patternId:
      oneOf(
        q.get('pattern'),
        patternsFor(instrument).map((pattern) => pattern.id),
      ) ?? d.patternId,
    subdivision:
      oneOf(
        q.get('rhythm'),
        subdivisions.map((option) => option.value),
      ) ?? d.subdivision,
    tempo: inRange(wholeNumber(q.get('bpm')), tempoRange.min, tempoRange.max) ?? d.tempo,
    voiceId:
      oneOf(
        q.get('sound'),
        voicesFor(instrument).map((voice) => voice.id),
      ) ?? defaultVoiceFor(instrument).id,
    theme: readTheme(q.get('theme')) ?? fallbackTheme,
    play: q.get('play') === 'yes',
    delay: {
      enabled: q.get('delay') === 'yes',
      division:
        oneOf(
          q.get('delaytime'),
          delayDivisions.map((division) => division.id),
        ) ?? d.delay.division,
      feedback: inRange(decimal(q.get('repeats')), 0, maxFeedback) ?? d.delay.feedback,
      mix: inRange(decimal(q.get('mix')), 0, 1) ?? d.delay.mix,
    },
  };
}

/**
 * The query string (without the `?`) for a state. Only what is in use is written: the chord and
 * box in chord view, and the progression, area, and chosen chord in progression view.
 */
export function shareQuery(state: ShareState): string {
  const d = defaultShareState;
  const q = new URLSearchParams();
  const set = (name: string, value: string | number, fallback: string | number) => {
    if (value !== fallback) q.set(name, String(value));
  };
  set('view', state.view, d.view);
  set('instrument', state.instrument, d.instrument);
  set('key', state.keyIndex, d.keyIndex);
  set('mode', state.mode, d.mode);
  set('chords', state.extension, d.extension);
  if (state.view === 'chord') {
    set('degree', state.degree + 1, d.degree + 1);
    // The keyboard plays the neck's box too, so the position is kept for either instrument.
    if (state.position !== 'all') q.set('box', String(state.position));
    else set('from', state.lastBox, d.lastBox);
  } else {
    set('progression', state.progressionIndex + 1, d.progressionIndex + 1);
    if (state.area !== null) q.set('area', String(state.area));
    set('step', state.focusStep + 1, d.focusStep + 1);
  }
  set('pattern', state.patternId, d.patternId);
  set('rhythm', state.subdivision, d.subdivision);
  set('bpm', state.tempo, d.tempo);
  set('sound', state.voiceId, defaultVoiceFor(state.instrument).id);
  set('theme', state.theme, d.theme);
  if (state.play) q.set('play', 'yes');
  // The delay's settings are kept while it is off, so switching it on in the link's page sounds
  // as it did for whoever shared it.
  if (state.delay.enabled) q.set('delay', 'yes');
  set('delaytime', state.delay.division, d.delay.division);
  set('repeats', round(state.delay.feedback), round(d.delay.feedback));
  set('mix', round(state.delay.mix), round(d.delay.mix));
  return q.toString();
}

/**
 * The full link for a state: this page's address with the state as its query. It is built from the
 * state rather than read from the address bar, which trails the page by a moment, and it leaves
 * out any hash.
 */
export function shareLink(
  state: ShareState,
  location: Pick<Location, 'origin' | 'pathname'> = window.location,
): string {
  const query = shareQuery(state);
  return `${location.origin}${location.pathname}${query ? `?${query}` : ''}`;
}
