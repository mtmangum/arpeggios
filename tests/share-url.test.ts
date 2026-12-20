import { describe, expect, it } from 'vitest';
import {
  defaultShareState,
  lastBoxStart,
  parseShareState,
  shareLink,
  shareQuery,
  tempoRange,
  type ShareState,
} from '../src/config/shareUrl';
import { arpeggioPatterns, subdivisions } from '../src/domain';
import { delayDivisions, guitarVoices } from '../src/services';
import { MusicalKey } from '../src/theory';
import { defaultTheme, themeOptions } from '../src/config/themes';

const roundTrip = (state: ShareState) => parseShareState(shareQuery(state));

describe('share URL', () => {
  it('leaves the address clean for a fresh page, and a fresh page for a clean address', () => {
    expect(shareQuery(defaultShareState)).toBe('');
    expect(parseShareState('')).toEqual(defaultShareState);
    expect(parseShareState('?')).toEqual(defaultShareState);
  });

  it('keeps the neck’s position in a keyboard link, since the keyboard plays the same box', () => {
    const box = roundTrip({ ...defaultShareState, instrument: 'keyboard', position: 9 });
    expect(box.instrument).toBe('keyboard');
    expect(box.position).toBe(9);
    const from = roundTrip({ ...defaultShareState, instrument: 'keyboard', lastBox: 13 });
    expect(from.lastBox).toBe(13);
    const area = roundTrip({
      ...defaultShareState,
      instrument: 'keyboard',
      view: 'progression',
      area: 5,
    });
    expect(area.area).toBe(5);
  });

  it('writes only what differs from the defaults, with readable names', () => {
    const state: ShareState = {
      ...defaultShareState,
      keyIndex: 3,
      mode: 'minor',
      degree: 4,
      position: 7,
      tempo: 120,
      patternId: 'up-down',
    };
    expect(shareQuery(state)).toBe('key=3&mode=minor&degree=5&box=7&pattern=up-down&bpm=120');
  });

  it('round-trips every key, mode, chord, box and view', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (let keyIndex = 0; keyIndex < MusicalKey.count; keyIndex++) {
        for (const extension of ['triads', 'sevenths', 'ninths'] as const) {
          for (let degree = 0; degree < 7; degree++) {
            for (const position of ['all', 1, 10, lastBoxStart] as const) {
              const state: ShareState = {
                ...defaultShareState,
                mode,
                keyIndex,
                extension,
                degree,
                position,
                lastBox: position === 'all' ? 12 : 1,
              };
              expect(roundTrip(state)).toEqual(state);
            }
          }
        }
      }
    }
    for (let progressionIndex = 0; progressionIndex < 5; progressionIndex++) {
      for (const area of [null, 1, 11, lastBoxStart]) {
        const state: ShareState = {
          ...defaultShareState,
          view: 'progression',
          progressionIndex,
          area,
        };
        expect(roundTrip(state)).toEqual(state);
      }
    }
  });

  it('round-trips every pattern, rhythm, tempo and sound', () => {
    for (const pattern of arpeggioPatterns) {
      for (const subdivision of subdivisions) {
        for (const voice of guitarVoices) {
          for (const tempo of [tempoRange.min, 97, tempoRange.max]) {
            const state: ShareState = {
              ...defaultShareState,
              patternId: pattern.id,
              subdivision: subdivision.value,
              voiceId: voice.id,
              tempo,
            };
            expect(roundTrip(state)).toEqual(state);
          }
        }
      }
    }
  });

  it('shares every delay setting, on or off, writing only what differs', () => {
    const delay = defaultShareState.delay;
    expect(shareQuery(defaultShareState)).toBe('');
    expect(shareQuery({ ...defaultShareState, delay: { ...delay, enabled: true } })).toBe(
      'delay=yes',
    );
    // Settings are kept while the delay is off.
    expect(
      shareQuery({ ...defaultShareState, delay: { ...delay, mix: 0.9, division: 'quarter' } }),
    ).toBe('delaytime=quarter&mix=0.9');
    for (const enabled of [true, false]) {
      for (const division of delayDivisions) {
        for (const [feedback, mix] of [
          [0, 0],
          [0.4, 0.35],
          [0.85, 1],
          [0.55, 0.15],
        ]) {
          const state: ShareState = {
            ...defaultShareState,
            delay: { enabled, division: division.id, feedback, mix },
          };
          expect(roundTrip(state)).toEqual(state);
        }
      }
    }
  });

  it('shares the colour theme when it is not the default, and round-trips every theme', () => {
    expect(defaultShareState.theme).toBe(defaultTheme);
    expect(shareQuery({ ...defaultShareState, theme: 'light' })).toBe('theme=light');
    for (const option of themeOptions) {
      const state: ShareState = { ...defaultShareState, theme: option.value };
      expect(roundTrip(state)).toEqual(state);
    }
  });

  it('leaves the visitor’s own theme when a link has none, or a theme that does not exist', () => {
    expect(parseShareState('', 'dark').theme).toBe('dark');
    expect(parseShareState('?bpm=90', 'light').theme).toBe('light');
    expect(parseShareState('?theme=neon', 'light').theme).toBe('light');
    expect(parseShareState('?theme=dark', 'light').theme).toBe('dark');
  });

  it('opens a link to a retired theme (all of them dark) in Dark', () => {
    expect(themeOptions.map((option) => option.value)).toEqual(['light', 'dark']);
    for (const old of ['slate-blue', 'warm-amber', 'soft-violet', 'graphite'])
      expect(parseShareState(`?theme=${old}`, 'light').theme).toBe('dark');
  });

  it('asks for playback with play=yes, and treats play=no as the default', () => {
    expect(shareQuery({ ...defaultShareState, play: true })).toBe('play=yes');
    expect(parseShareState('?play=yes').play).toBe(true);
    expect(parseShareState('?play=no').play).toBe(false);
    expect(parseShareState('?play=1').play).toBe(false);
    expect(parseShareState('?play=YES').play).toBe(false);
    expect(shareQuery({ ...defaultShareState, play: false })).toBe('');
  });

  it('keeps the chord and box to chord view, and the progression and area to progression view', () => {
    const chordOnly = {
      ...defaultShareState,
      degree: 2,
      position: 5,
      progressionIndex: 3,
      area: 9,
    };
    expect(shareQuery(chordOnly)).toBe('degree=3&box=5');
    expect(shareQuery({ ...chordOnly, view: 'progression' })).toBe(
      'view=progression&progression=4&area=9',
    );
  });

  it('remembers the box Play uses while every position is shown', () => {
    expect(shareQuery({ ...defaultShareState, lastBox: 8 })).toBe('from=8');
    expect(parseShareState('?from=8').lastBox).toBe(8);
  });

  it('falls back to the default for anything missing, misspelled, or out of range', () => {
    const bad = [
      'view=sideways',
      'key=12',
      'key=-1',
      'key=abc',
      'key=1.5',
      'mode=dorian',
      'chords=elevenths',
      'degree=0',
      'degree=8',
      'box=0',
      'box=20',
      'box=none',
      'from=99',
      'progression=6',
      'area=0',
      'pattern=nope',
      'rhythm=nope',
      'bpm=39',
      'bpm=221',
      'bpm=fast',
      'sound=nope',
      'repeats=2',
      'mix=-1',
      'delaytime=nope',
      'delay=maybe',
      'theme=neon',
      'step=0',
      'step=9',
    ];
    for (const param of bad) expect(parseShareState(`?${param}`), param).toEqual(defaultShareState);
  });

  it('keeps the valid parts of a link that is partly wrong, and ignores unknown parameters', () => {
    const parsed = parseShareState('?key=2&mode=dorian&bpm=500&utm_source=chat&key=5&%E0%A4%A=1');
    expect(parsed.keyIndex).toBe(2);
    expect(parsed.mode).toBe('major');
    expect(parsed.tempo).toBe(100);
  });

  it('accepts the limits of every range', () => {
    expect(parseShareState(`?bpm=${tempoRange.min}`).tempo).toBe(tempoRange.min);
    expect(parseShareState(`?bpm=${tempoRange.max}`).tempo).toBe(tempoRange.max);
    expect(parseShareState(`?box=${lastBoxStart}`).position).toBe(lastBoxStart);
    expect(parseShareState('?box=all').position).toBe('all');
    expect(parseShareState('?delay=yes&delaytime=quarter&repeats=0.85&mix=1').delay).toEqual({
      enabled: true,
      division: 'quarter',
      feedback: 0.85,
      mix: 1,
    });
  });
});

describe('shareLink', () => {
  const page = { origin: 'https://example.com', pathname: '/arpeggios/' };

  it('is the page address with the state as its query, and no query for the defaults', () => {
    expect(shareLink(defaultShareState, page)).toBe('https://example.com/arpeggios/');
    expect(shareLink({ ...defaultShareState, keyIndex: 1, tempo: 90 }, page)).toBe(
      'https://example.com/arpeggios/?key=1&bpm=90',
    );
  });

  it('opens as the state it was made from', () => {
    const state: ShareState = {
      ...defaultShareState,
      view: 'progression',
      keyIndex: 6,
      mode: 'minor',
      patternId: 'travis',
      delay: { enabled: true, division: '8th', feedback: 0.5, mix: 0.2 },
    };
    const query = new URL(shareLink(state, page)).search;
    expect(parseShareState(query)).toEqual(state);
  });
});
