import { describe, expect, it } from 'vitest';
import {
  ArpeggioSequence,
  ArpeggioShape,
  ProgressionPlan,
  areaReach,
  areaStarts,
  arpeggioPatterns,
  subdivisions,
} from '../src/domain';
import { MusicalKey, Progression, type Mode } from '../src/theory';

const modes: Mode[] = ['major', 'minor'];
const extensions = ['triads', 'sevenths'] as const;

function everyProgression(visit: (progression: Progression, label: string) => void) {
  for (const mode of modes)
    for (let index = 0; index < MusicalKey.count; index++)
      for (const extension of extensions)
        for (const progression of Progression.forKey(new MusicalKey(index, mode), extension))
          visit(
            progression,
            `${new MusicalKey(index, mode).name} ${extension} ${progression.label}`,
          );
}

describe('ArpeggioSequence.build with a bar length', () => {
  const chords = new MusicalKey(0, 'major');
  it('fills exactly the beats asked for, whatever the box holds', () => {
    for (const chord of [...chords.chords, ...chords.seventhChords])
      for (const start of [1, 5, 12])
        for (const option of subdivisions) {
          const sequence = ArpeggioSequence.build(
            ArpeggioShape.forChord(chord, start),
            arpeggioPatterns[0],
            option.value,
            4,
          );
          if (sequence.events.length === 0) continue;
          expect(sequence.totalBeats, `${chord.name} ${start} ${option.value}`).toBe(4);
          const last = sequence.events[sequence.events.length - 1];
          expect(last.startBeat + last.durationBeats).toBeLessThanOrEqual(4 + 1e-9);
        }
  });
});

describe('ProgressionPlan', () => {
  it('plans every progression in all 12 keys, both modes, triads and sevenths', () => {
    let count = 0;
    everyProgression((progression, label) => {
      const plan = ProgressionPlan.build(progression);
      count++;
      expect(plan.steps.length, label).toBe(progression.chords.length);
      plan.steps.forEach((step, i) => {
        expect(step.chord.name, label).toBe(progression.chords[i].name);
        // Each box holds the whole chord and the line fills its bar.
        const roles = new Set(step.shape.notes.map((n) => n.tone.role));
        expect(roles.size, label).toBe(step.chord.notes.length);
        expect(step.sequence.totalBeats, label).toBe(4);
      });
      const events = plan.sequence.events;
      expect(plan.sequence.totalBeats, label).toBe(progression.chords.length * 4);
      events.forEach((event, i) => {
        expect(event.index).toBe(i);
        expect(event.startBeat, label).toBeGreaterThanOrEqual(event.part * 4);
        expect(event.startBeat, label).toBeLessThan(event.part * 4 + 4);
        if (i > 0) expect(event.startBeat).toBeGreaterThanOrEqual(events[i - 1].startBeat);
      });
    });
    expect(count).toBe(2 * 12 * 2 * 5);
  });

  it('finds the cheapest loop: no combination of boxes beats it', () => {
    const key = new MusicalKey(0, 'major');
    for (const extension of extensions) {
      const progression = Progression.forKey(key, extension)[0];
      const plan = ProgressionPlan.build(progression);
      const options = progression.chords.map((chord) => {
        const found: ArpeggioSequence[] = [];
        for (let start = 1; start <= 19; start++) {
          const sequence = ArpeggioSequence.build(
            ArpeggioShape.forChord(chord, start),
            arpeggioPatterns[0],
            'eighth',
            4,
          );
          if (sequence.events.length > 0) found.push(sequence);
        }
        return found;
      });
      let best = Infinity;
      const walk = (index: number, picks: ArpeggioSequence[]) => {
        if (index === options.length) {
          const total = picks.reduce(
            (sum, pick, i) =>
              sum + ProgressionPlan.transitionCost(pick, picks[(i + 1) % picks.length]),
            0,
          );
          best = Math.min(best, total);
          return;
        }
        for (const option of options[index]) walk(index + 1, [...picks, option]);
      };
      walk(0, []);
      expect(plan.cost, extension).toBeCloseTo(best, 9);
    }
  });

  it('moves the hand only a few frets per chord', () => {
    everyProgression((progression, label) => {
      const plan = ProgressionPlan.build(progression);
      expect(plan.movement, label).toBeLessThanOrEqual(6 * progression.chords.length);
    });
  });

  it('is the same every time', () => {
    const progression = Progression.forKey(new MusicalKey(7, 'minor'), 'sevenths')[2];
    const first = ProgressionPlan.build(progression);
    const second = ProgressionPlan.build(progression);
    expect(second.steps.map((s) => s.shape.window.start)).toEqual(
      first.steps.map((s) => s.shape.window.start),
    );
  });

  it('works for every pattern and rhythm, or says so when a pattern fits no box', () => {
    const progression = Progression.forKey(new MusicalKey(0, 'major'), 'sevenths')[0];
    for (const pattern of arpeggioPatterns)
      for (const option of subdivisions) {
        const plan = ProgressionPlan.build(progression, pattern, option.value);
        expect(plan.sequence.events.length, `${pattern.id} ${option.value}`).toBeGreaterThan(0);
      }
  });
});

describe('ProgressionPlan with string patterns', () => {
  it('plans every progression with every pattern and rhythm, since each chord has a box that fits', () => {
    for (const mode of modes)
      for (const index of [0, 6, 9])
        for (const extension of extensions)
          for (const progression of Progression.forKey(new MusicalKey(index, mode), extension))
            for (const pattern of arpeggioPatterns) {
              const label = `${progression.label} ${mode} ${index} ${pattern.id}`;
              const plan = ProgressionPlan.build(progression, pattern, 'eighth');
              expect(plan.steps.length, label).toBe(progression.chords.length);
              for (const step of plan.steps)
                expect(step.sequence.events.length, label).toBeGreaterThan(0);
            }
  });
});

describe('guide tones', () => {
  const iiVI = (key: number, mode: Mode) =>
    Progression.forKey(new MusicalKey(key, mode), 'sevenths').find((p) =>
      /^ii.*V.*I/.test(p.label),
    )!;

  it('finds the 7th falling a half step to the 3rd in a ii–V–I', () => {
    const plan = ProgressionPlan.build(iiVI(0, 'major'));
    expect(plan.steps.map((s) => s.chord.name)).toEqual(['Dm7', 'G7', 'Cmaj7']);
    const [first, second, third] = plan.guideTones;
    expect(first).toMatchObject({ from: 0, to: 1, semitones: -1 });
    expect(first?.seventh.tone.note.name).toBe('C');
    expect(first?.third.tone.note.name).toBe('B');
    expect(second).toMatchObject({ from: 1, to: 2, semitones: -1 });
    expect(second?.seventh.tone.note.name).toBe('F');
    expect(second?.third.tone.note.name).toBe('E');
    // Cmaj7 back round to Dm7: its 7th (B) is a tritone from Dm7's 3rd (F), so no resolution.
    expect(third).toBeUndefined();
  });

  it('puts both guide tones inside the boxes, one step apart', () => {
    everyProgression((progression, label) => {
      const plan = ProgressionPlan.build(progression);
      for (const guide of plan.guideTones) {
        if (!guide) continue;
        expect(plan.steps[guide.from].shape.has(guide.seventh), label).toBe(true);
        expect(plan.steps[guide.to].shape.has(guide.third), label).toBe(true);
        expect(Math.abs(guide.semitones), label).toBeLessThanOrEqual(2);
        expect(guide.seventh.tone.role).toBe('7');
        expect(guide.third.tone.role).toBe('3');
      }
    });
  });

  it('has none for triads, which have no 7th', () => {
    const plan = ProgressionPlan.build(Progression.forKey(new MusicalKey(0, 'major'), 'triads')[0]);
    expect(plan.guideTones.every((guide) => guide === undefined)).toBe(true);
  });
});

describe('ProgressionPlan inside an area of the neck', () => {
  it('turns a clicked start into the range of starts within reach, kept on the neck', () => {
    expect(areaReach).toBe(2);
    expect(areaStarts(10)).toEqual({ min: 8, max: 12 });
    expect(areaStarts(1)).toEqual({ min: 1, max: 3 });
    expect(areaStarts(19)).toEqual({ min: 17, max: 19 });
    expect(areaStarts(22)).toEqual({ min: 20, max: 19 }); // past the last box start: nothing fits
  });

  it('always finds a plan inside any area, with every pattern, in all 12 keys, both modes, triads and sevenths', () => {
    // Reaching two frets either side always leaves a box where each pattern fits, so the app
    // never has to refuse a click (its "does not fit within" message is only a safeguard).
    let planned = 0;
    everyProgression((progression, label) => {
      for (const pattern of arpeggioPatterns) {
        for (const click of [1, 10, 19]) {
          const starts = areaStarts(click);
          const plan = ProgressionPlan.build(
            progression,
            pattern,
            'eighth',
            4,
            undefined,
            undefined,
            starts,
          );
          planned++;
          for (const step of plan.steps) {
            const where = `${label} ${pattern.id} @${click}`;
            expect(step.shape.window.start, where).toBeGreaterThanOrEqual(starts.min);
            expect(step.shape.window.start, where).toBeLessThanOrEqual(starts.max);
          }
          // Fewer choices can never be cheaper than the free search.
          expect(plan.cost).toBeGreaterThanOrEqual(
            ProgressionPlan.build(progression, pattern).cost - 1e-9,
          );
        }
      }
    });
    expect(planned).toBe(2 * 12 * 2 * 5 * arpeggioPatterns.length * 3);
  }, 60_000);

  it('plans the same as no area when the area covers every start', () => {
    everyProgression((progression, label) => {
      const free = ProgressionPlan.build(progression);
      const all = ProgressionPlan.build(
        progression,
        arpeggioPatterns[0],
        'eighth',
        4,
        undefined,
        undefined,
        { min: 1, max: 19 },
      );
      expect(
        all.steps.map((s) => s.shape.window.start),
        label,
      ).toEqual(free.steps.map((s) => s.shape.window.start));
    });
  });

  it('refuses an area with no boxes in it, and says so', () => {
    const [progression] = Progression.forKey(new MusicalKey(0, 'major'), 'triads');
    expect(() =>
      ProgressionPlan.build(progression, arpeggioPatterns[0], 'eighth', 4, undefined, undefined, {
        min: 30,
        max: 40,
      }),
    ).toThrow(/in that area/);
  });

  it('moves less, not more, as the area narrows: a one-start area plays one position throughout', () => {
    const [progression] = Progression.forKey(new MusicalKey(0, 'major'), 'triads');
    const plan = ProgressionPlan.build(
      progression,
      arpeggioPatterns[0],
      'eighth',
      4,
      undefined,
      undefined,
      { min: 5, max: 5 },
    );
    expect(plan.steps.every((step) => step.shape.window.start === 5)).toBe(true);
    expect(plan.movement).toBe(0);
  });
});

describe('what the plan says about one chord', () => {
  it('says how far the hand moved to each chord, from the previous one, wrapping at the loop', () => {
    everyProgression((progression, label) => {
      const plan = ProgressionPlan.build(progression);
      const count = plan.steps.length;
      plan.steps.forEach((step, index) => {
        const move = plan.handMove(index);
        expect(move.from, label).toBe((index - 1 + count) % count);
        expect(move.frets, label).toBe(
          step.shape.window.start - plan.steps[move.from].shape.window.start,
        );
      });
      // Going all the way round the loop brings the hand back to where it started.
      const total = plan.steps.reduce((sum, _, index) => sum + plan.handMove(index).frets, 0);
      expect(total, label).toBe(0);
    });
  });

  it('pairs each guide tone with the chord it leaves and the chord it lands on', () => {
    everyProgression((progression, label) => {
      const plan = ProgressionPlan.build(progression);
      const count = plan.steps.length;
      plan.steps.forEach((_, index) => {
        const outgoing = plan.outgoingGuide(index);
        const incoming = plan.incomingGuide(index);
        if (outgoing)
          expect([label, outgoing.from, outgoing.to]).toEqual([label, index, (index + 1) % count]);
        if (incoming) expect([label, incoming.to]).toEqual([label, index]);
        expect(plan.outgoingGuide(index), label).toBe(plan.guideTones[index]);
      });
    });
  });

  it('has no guide tones at all for triads', () => {
    for (const progression of Progression.forKey(new MusicalKey(0, 'major'), 'triads')) {
      const plan = ProgressionPlan.build(progression);
      plan.steps.forEach((_, index) => {
        expect(plan.outgoingGuide(index)).toBeUndefined();
        expect(plan.incomingGuide(index)).toBeUndefined();
      });
    }
  });
});
