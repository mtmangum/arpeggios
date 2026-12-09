/**
 * An echo effect. The time is a note value of the tempo, so the repeats land in the groove (a
 * dotted eighth is the classic arpeggio delay). Plain data and arithmetic, so it is testable
 * without audio.
 */

export interface DelayDivision {
  readonly id: string;
  readonly label: string;
  /** Length of one echo in beats (a quarter note). */
  readonly beats: number;
}

export const delayDivisions: readonly DelayDivision[] = [
  { id: '16th', label: '1/16', beats: 0.25 },
  { id: '8th', label: '1/8', beats: 0.5 },
  { id: 'dotted-8th', label: 'Dotted 1/8', beats: 0.75 },
  { id: 'quarter', label: '1/4', beats: 1 },
];

/** What the engine needs to run the effect. */
export interface DelaySettings {
  /** Seconds between echoes. */
  readonly seconds: number;
  /** How much of each echo is fed back in, from 0 (one echo) to just under 1 (endless). */
  readonly feedback: number;
  /** Level of the echoes against the original notes, 0 to 1. */
  readonly mix: number;
}

/** The longest echo the engine's delay line can hold, in seconds. */
export const maxDelaySeconds = 3;
/** Feedback stays below 1 so the echoes always die away rather than build up. */
export const maxFeedback = 0.85;

/** Dotted eighths are the classic arpeggio echo. */
export const defaultDivision: DelayDivision = delayDivisions[2];

export const divisionById = (id: string): DelayDivision =>
  delayDivisions.find((division) => division.id === id) ?? defaultDivision;

const clamp = (value: number, low: number, high: number) =>
  Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : low;

/** Turns the controls into engine settings; `undefined` when the tempo is unusable. */
export function delaySettings(
  divisionId: string,
  bpm: number,
  feedback: number,
  mix: number,
): DelaySettings | undefined {
  const division = divisionById(divisionId);
  if (!(bpm > 0)) return undefined;
  return {
    seconds: clamp((division.beats * 60) / bpm, 0.01, maxDelaySeconds),
    feedback: clamp(feedback, 0, maxFeedback),
    mix: clamp(mix, 0, 1),
  };
}
