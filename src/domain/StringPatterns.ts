import type { PickingPlan, SweepPlan } from './ArpeggioPattern';
import type { ArpeggioShape } from './ArpeggioShape';
import type { FretNote } from './Fretboard';

const lowestPitch = (notes: readonly FretNote[]) =>
  notes.reduce((best, note) => (note.midi < best.midi ? note : best));

/** The box's notes grouped by string, with the strings that have any, lowest first. */
function stringsOf(shape: ArpeggioShape) {
  const byString = new Map<number, FretNote[]>();
  for (const note of shape.notes)
    byString.set(note.string, [...(byString.get(note.string) ?? []), note]);
  return { byString, strings: [...byString.keys()].sort((a, b) => a - b) };
}

/**
 * Thumb and fingers. Finds the lowest bass notes for the plan's roles such that the fingers'
 * strings all lie above the bass strings, then lays the cycle out. If the box cannot give every
 * voice its own string, the pattern does not fit and nothing is returned.
 */
export function pickingRun(shape: ArpeggioShape, plan: PickingPlan): FretNote[] {
  const { byString, strings } = stringsOf(shape);
  const candidates = plan.bass.map((role) => shape.notes.filter((note) => note.tone.role === role));
  if (candidates.some((list) => list.length === 0)) return [];

  // Try the lowest choices first: lowest root, then lowest fifth, and so on up.
  const choose = (index: number, chosen: FretNote[]): FretNote[] | undefined => {
    if (index === candidates.length) {
      const top = Math.max(...chosen.map((note) => note.string));
      const unique = new Set(chosen.map((note) => note.string)).size === chosen.length;
      return unique && strings.filter((string) => string > top).length >= plan.fingers
        ? chosen
        : undefined;
    }
    for (const note of candidates[index]) {
      const found = choose(index + 1, [...chosen, note]);
      if (found) return found;
    }
    return undefined;
  };
  const bass = choose(0, []);
  if (!bass) return [];

  const top = Math.max(...bass.map((note) => note.string));
  const fingerStrings = strings.filter((string) => string > top).slice(-plan.fingers);
  const fingers = fingerStrings.map((string) => lowestPitch(byString.get(string)!));
  return plan.cycle.map((pick) => (pick[0] === 'b' ? bass : fingers)[Number(pick[1])]);
}

/**
 * A sweep: one note on each of several neighbouring strings, every one higher than the last,
 * then back down. Uses the longest such run in the box (the lowest one on a tie).
 */
export function sweepRun(shape: ArpeggioShape, plan: SweepPlan): FretNote[] {
  const { byString, strings } = stringsOf(shape);
  let best: FretNote[] = [];
  for (const first of strings) {
    const up: FretNote[] = [];
    for (let string = first; up.length < plan.maxStrings; string++) {
      const above = (byString.get(string) ?? []).filter(
        (note) => up.length === 0 || note.midi > up[up.length - 1].midi,
      );
      if (above.length === 0) break;
      up.push(lowestPitch(above));
    }
    if (up.length > best.length) best = up;
  }
  if (best.length < plan.minStrings) return [];
  // Down again without repeating the top or the bottom note, so the loop has no stutter.
  return [...best, ...best.slice(1, -1).reverse()];
}
