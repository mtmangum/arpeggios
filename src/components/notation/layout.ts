import {
  accidentalsToShow,
  barOf,
  beamCount,
  beamGroups,
  isTriplet,
  signatureMarks,
  staffPitch,
  writtenOctaveShift,
  type SequenceEvent,
  type SoundingNote,
} from '../../domain';
import { glyphs } from './glyphs';

/**
 * Engraving geometry for a sequence on a treble staff. Pure arithmetic (no DOM), so it is easy
 * to test. Sizes follow Bravura's SMuFL conventions: everything is a multiple of the staff
 * space, the gap between two staff lines. The layout's y axis points down, with the bottom
 * staff line at 0 before the final shift.
 */

/** The staff space in pixels. */
export const space = 8;
const half = space / 2;

export const noteheadWidth = 1.18 * space;
export const stemThickness = 0.12 * space;
/** Thickness of staff lines and bar lines. */
export const staffLineThickness = 0.13 * space;
export const barlineThickness = 0.16 * space;
export const thickBarlineThickness = 0.5 * space;
const stemLength = 3.5 * space;
const minStemLength = 3 * space;
const beamThickness = 0.5 * space;
const beamStep = 0.75 * space; // from one beam to the next
const maxBeamRise = 1 * space;
/** How far a ledger line reaches past the notehead on each side. */
export const ledgerExtension = 0.4 * space;
/** The middle staff line, in steps above the bottom line. */
const middleStep = 4;
const topStep = 8;
/** Room between notes: the least gap, and the pixels a beat takes when there is room. */
const minAdvance = 1.8 * space;
const beatWidth = 7.5 * space;
const barGap = 1.4 * space;
const accidentalGap = 0.3 * space;

type Direction = 'up' | 'down';
type Point = readonly [number, number];

export interface PlacedNote {
  /** Index of the event this note is. */
  readonly index: number;
  readonly x: number;
  readonly y: number;
  /** Steps above the bottom line, for tests and ledger lines. */
  readonly step: number;
  /** Steps of the ledger lines this note needs. */
  readonly ledgers: readonly number[];
  /** −2 to 2 for a double flat to a double sharp, 0 for a natural; absent for none. */
  readonly accidental?: { readonly alter: number; readonly x: number };
  readonly stem?: {
    readonly x: number;
    readonly y1: number;
    readonly y2: number;
    readonly direction: Direction;
  };
  /** A flag on a note that is not beamed: 1 for an eighth, 2 for a sixteenth. */
  readonly flags: 0 | 1 | 2;
}

export interface Beam {
  readonly points: readonly Point[];
  readonly indexes: readonly number[];
}

export interface NotationLayout {
  readonly width: number;
  readonly height: number;
  /** Add to every y to bring the content inside 0..height. */
  readonly offsetY: number;
  readonly staff: {
    readonly y1: number;
    readonly y2: number;
    readonly x1: number;
    readonly x2: number;
  };
  readonly clef: { readonly x: number; readonly y: number };
  readonly signature: readonly { readonly x: number; readonly y: number; readonly alter: 1 | -1 }[];
  readonly timeSignature: { readonly x: number; readonly yTop: number; readonly yBottom: number };
  readonly notes: readonly PlacedNote[];
  readonly beams: readonly Beam[];
  readonly tuplets: readonly { readonly x: number; readonly y: number }[];
  /** Bar line positions, between bars. */
  readonly barlines: readonly number[];
  /** The closing repeat sign: where its dots, thin line, and thick line go. */
  readonly end: { readonly dotX: number; readonly thinX: number; readonly thickX: number };
  readonly labels: readonly { readonly x: number; readonly y: number; readonly text: string }[];
}

export const yOfStep = (step: number): number => -step * half;

/** The ledger-line steps a note at `step` needs: even steps beyond the staff, out to the note. */
export function ledgerSteps(step: number): number[] {
  const steps: number[] = [];
  for (let s = -2; s >= step; s -= 2) steps.push(s);
  for (let s = topStep + 2; s <= step; s += 2) steps.push(s);
  return steps;
}

function accidentalGlyph(alter: number) {
  switch (alter) {
    case 2:
      return glyphs.accidentalDoubleSharp;
    case 1:
      return glyphs.accidentalSharp;
    case -1:
      return glyphs.accidentalFlat;
    case -2:
      return glyphs.accidentalDoubleFlat;
    default:
      return glyphs.accidentalNatural;
  }
}

export function layoutNotation({
  events,
  fifths,
  labels = [],
  shift = writtenOctaveShift,
}: {
  events: readonly SequenceEvent<SoundingNote>[];
  fifths: number;
  /** Semitones the music is written above where it sounds: 12 for guitar, 0 for piano. */
  shift?: number;
  /** Text above the first note of each part of the sequence (the chords of a progression). */
  labels?: readonly string[];
}): NotationLayout {
  const pitches = events.map((event) =>
    staffPitch(event.note.tone.note.name, event.note.midi, shift),
  );
  const bars = events.map((event) => barOf(event.startBeat));
  const accidentals = accidentalsToShow(pitches, bars, fifths);

  // Left to right: clef, key signature, time signature, then the notes.
  let x = 0.6 * space;
  const clef = { x, y: yOfStep(2) };
  x += glyphs.gClef.width * space + 0.4 * space;
  const marks = signatureMarks(fifths);
  const signature = marks.map((mark, i) => {
    const glyph = accidentalGlyph(mark.alter);
    const at = x + i * (glyph.width + 0.1) * space;
    return { x: at, y: yOfStep(mark.step), alter: mark.alter };
  });
  if (marks.length > 0)
    x += marks.length * (accidentalGlyph(marks[0].alter).width + 0.1) * space + 0.8 * space;
  const timeSignature = { x, yTop: yOfStep(6), yBottom: yOfStep(2) };
  x += glyphs.timeSig4.width * space + 0.8 * space;
  const staffStart = 0;

  // Note positions: room for the beat, but never less than the notes need.
  const accidentalWidth = (i: number) =>
    accidentals[i] === undefined
      ? 0
      : accidentalGlyph(accidentals[i]!).width * space + accidentalGap;
  const noteX: number[] = [];
  const barlines: number[] = [];
  events.forEach((_, i) => {
    if (i === 0) {
      noteX.push(x + 0.8 * space + accidentalWidth(0));
      return;
    }
    const newBar = bars[i] !== bars[i - 1];
    const gap = Math.max(
      events[i - 1].durationBeats * beatWidth,
      minAdvance + accidentalWidth(i) + (newBar ? barGap : 0),
    );
    noteX.push(noteX[i - 1] + gap);
    if (newBar) barlines.push((noteX[i - 1] + noteheadWidth + noteX[i] - accidentalWidth(i)) / 2);
  });
  const lastRight = (noteX[noteX.length - 1] ?? x) + noteheadWidth;
  const end = {
    dotX: lastRight + 1.1 * space,
    thinX: lastRight + 2 * space,
    thickX: lastRight + 2.55 * space,
  };
  const width = end.thickX + 0.25 * space + 0.8 * space;

  // Stems, beams, flags.
  const stems = new Map<number, { x: number; y1: number; y2: number; direction: Direction }>();
  const beams: Beam[] = [];
  const tuplets: { x: number; y: number }[] = [];
  const noteY = pitches.map((pitch) => yOfStep(pitch.step));

  for (const group of beamGroups(events)) {
    const members = Array.from({ length: group.last - group.first + 1 }, (_, k) => group.first + k);
    const mean = members.reduce((sum, i) => sum + pitches[i].step, 0) / members.length;
    const direction: Direction = mean > middleStep ? 'down' : 'up';
    const sign = direction === 'up' ? -1 : 1; // which way a stem runs on screen
    const stemX = (i: number) =>
      direction === 'up'
        ? noteX[i] + noteheadWidth - stemThickness / 2
        : noteX[i] + stemThickness / 2;
    const stemStart = (i: number) => noteY[i] + (direction === 'up' ? -0.168 : 0.168) * space;

    // A straight beam through the far ends of the first and last stems, with a gentle slope.
    const first = members[0];
    const last = members[members.length - 1];
    const tipFirst = noteY[first] + sign * stemLength;
    const tipLast = noteY[last] + sign * stemLength;
    const run = stemX(last) - stemX(first);
    const rise = Math.max(-maxBeamRise, Math.min(maxBeamRise, tipLast - tipFirst));
    const slope = run === 0 ? 0 : rise / run;
    let base = tipFirst;
    const beamAt = (at: number) => base + slope * (at - stemX(first));
    // Keep every stem long enough, and reaching the middle line of the staff.
    for (const i of members) {
      const limit = noteY[i] + sign * minStemLength;
      const past = sign * (beamAt(stemX(i)) - limit);
      if (past < 0) base += sign * -past;
    }
    for (const i of members) {
      const reach = yOfStep(middleStep);
      const past = sign * (beamAt(stemX(i)) - reach);
      if (past < 0) base += sign * -past;
    }
    for (const i of members)
      stems.set(i, { x: stemX(i), y1: stemStart(i), y2: beamAt(stemX(i)), direction });

    const x1 = stemX(first) - stemThickness / 2;
    const x2 = stemX(last) + stemThickness / 2;
    const levels = beamCount(events[first].durationBeats);
    for (let level = 0; level < levels; level++) {
      // Beams sit on the note side of the stem ends: below the tips for up stems.
      const shift = -sign * level * beamStep;
      const outer = (at: number) => beamAt(at) + shift;
      const inner = (at: number) => outer(at) - sign * beamThickness;
      beams.push({
        points: [
          [x1, outer(x1)],
          [x2, outer(x2)],
          [x2, inner(x2)],
          [x1, inner(x1)],
        ],
        indexes: members,
      });
    }
    if (members.length === 3 && isTriplet(events[first].durationBeats)) {
      const middle = (stemX(first) + stemX(last)) / 2;
      // The 3 sits beyond the beam, away from the notes; its origin is the bottom of the digit.
      const edge = beamAt(middle) + sign * (levels - 1) * -beamStep;
      tuplets.push({
        x: middle - (glyphs.tuplet3.width * space) / 2,
        y: direction === 'up' ? edge - 0.7 * space : edge + 2.3 * space,
      });
    }
  }

  const notes: PlacedNote[] = events.map((event, i) => {
    const pitch = pitches[i];
    const y = noteY[i];
    let stem = stems.get(i);
    let flags: 0 | 1 | 2 = 0;
    if (!stem && event.durationBeats < 2 + 1e-6) {
      // A note on its own: stem toward the middle of the staff, with a flag if it is short.
      const direction: Direction = pitch.step >= middleStep ? 'down' : 'up';
      const sign = direction === 'up' ? -1 : 1;
      // The tip is a stem's length from the note, but reaches at least the middle line.
      const reachMiddle = yOfStep(middleStep);
      const tip =
        direction === 'up'
          ? Math.min(y + sign * stemLength, reachMiddle)
          : Math.max(y + sign * stemLength, reachMiddle);
      const at =
        direction === 'up'
          ? noteX[i] + noteheadWidth - stemThickness / 2
          : noteX[i] + stemThickness / 2;
      stem = { x: at, y1: y + sign * 0.168 * space, y2: tip, direction };
      flags = beamCount(event.durationBeats);
    }
    const accidental =
      accidentals[i] === undefined
        ? undefined
        : { alter: accidentals[i]!, x: noteX[i] - accidentalWidth(i) + accidentalGap / 2 };
    return {
      index: i,
      x: noteX[i],
      y,
      step: pitch.step,
      ledgers: ledgerSteps(pitch.step),
      accidental,
      stem,
      flags,
    };
  });

  // Chord labels over the first note of each part.
  const labelAt = new Map<number, number>();
  events.forEach((event, i) => {
    if (labels[event.part] !== undefined && !labelAt.has(event.part)) labelAt.set(event.part, i);
  });

  // Everything drawn, to size the picture. Labels go above all of it.
  let minY = yOfStep(topStep);
  let maxY = 0;
  const reach = (y: number) => {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  reach(clef.y - 4.392 * space);
  reach(clef.y + 2.632 * space);
  for (const note of notes) {
    reach(note.y - 0.5 * space);
    reach(note.y + 0.5 * space);
    for (const step of note.ledgers) reach(yOfStep(step));
    if (note.stem) {
      reach(note.stem.y1);
      reach(note.stem.y2);
    }
    if (note.accidental) {
      reach(note.y - 1.8 * space);
      reach(note.y + 1.5 * space);
    }
  }
  for (const beam of beams) for (const [, y] of beam.points) reach(y);
  for (const tuplet of tuplets) {
    reach(tuplet.y - 1.6 * space);
    reach(tuplet.y + 0.1 * space);
  }
  const labelHeight = 1.7 * space;
  const hasLabels = labelAt.size > 0;
  const labelBaseline = minY - 0.5 * space;
  const top = hasLabels ? labelBaseline - labelHeight : minY;
  const margin = 0.8 * space;
  const placedLabels = [...labelAt.entries()].map(([part, index]) => ({
    x: noteX[index] - accidentalWidth(index),
    y: labelBaseline,
    text: labels[part],
  }));

  return {
    width,
    height: maxY - top + 2 * margin,
    offsetY: margin - top,
    staff: { y1: yOfStep(topStep), y2: 0, x1: staffStart, x2: end.thickX + 0.25 * space },
    clef,
    signature,
    timeSignature,
    notes,
    beams,
    tuplets,
    barlines,
    end,
    labels: placedLabels,
  };
}
