/**
 * Recorded instrument notes, for sounds a synth cannot fake convincingly (the piano above all).
 * Each set is a few notes a minor third apart; a note in between plays the nearest recording,
 * sped up or slowed down by at most a semitone and a half, which the ear does not notice.
 *
 * The recordings ship in `public/samples` and are fetched and decoded the first time a sound
 * that uses them is chosen, then kept for the life of the page: a decoded `AudioBuffer` can be
 * played in any audio context, so the fresh context built on every Play reuses them.
 */

export type SampleSetId =
  'piano' | 'organ' | 'guitar-clean' | 'guitar-muted' | 'guitar-overdrive' | 'guitar-distortion';

export const sampleSets: readonly SampleSetId[] = [
  'piano',
  'organ',
  'guitar-clean',
  'guitar-muted',
  'guitar-overdrive',
  'guitar-distortion',
];

/** The notes recorded in every set: C, D♯, F♯ and A from C2 to C7, the whole keyboard. */
export const sampledNotes: readonly number[] = Array.from({ length: 21 }, (_, i) => 36 + 3 * i);

/**
 * The notes recorded in each guitar set: D♯2 to D♯6, every minor third, which reaches every note
 * on the neck (open low E, E2, to the 22nd fret of the high E, D6) within a semitone and a half.
 */
export const guitarSampledNotes: readonly number[] = Array.from(
  { length: 17 },
  (_, i) => 39 + 3 * i,
);

/** The notes a set holds. */
export const notesOf = (set: SampleSetId): readonly number[] =>
  set.startsWith('guitar-') ? guitarSampledNotes : sampledNotes;

const fileNames = ['C', 'Ds', 'Fs', 'A'];

/**
 * How far each set's file names sit above the note they sound. The organ recordings (FluidR3's
 * drawbar organ) are named an octave high: the file called C5 has its main pitch at C4 (with
 * the 16-foot an octave under and the 4-foot an octave over), so it is the one played for C4.
 */
const fileOffset: Record<SampleSetId, number> = {
  piano: 0,
  organ: 12,
  'guitar-clean': 0,
  'guitar-muted': 0,
  'guitar-overdrive': 0,
  'guitar-distortion': 0,
};

/** The file a recorded note is stored in, for example `samples/piano/Ds4.mp3`. */
export function sampleUrl(set: SampleSetId, midi: number, base = import.meta.env.BASE_URL): string {
  const label = midi + fileOffset[set];
  const name = fileNames[(label % 12) / 3];
  const octave = Math.floor(label / 12) - 1;
  return `${base}samples/${set}/${name}${octave}.mp3`;
}

/** The recording to play for a note, and how much to speed it up (1 = as recorded). */
export function nearestSample(
  notes: readonly number[],
  midi: number,
): { sample: number; rate: number } {
  let sample = notes[0];
  for (const note of notes) if (Math.abs(note - midi) < Math.abs(sample - midi)) sample = note;
  return { sample, rate: 2 ** ((midi - sample) / 12) };
}

/** Where recordings come from; the engine takes one so tests can hand it ready-made buffers. */
export interface SampleSource {
  /** The decoded notes of a set, by MIDI number, once it has loaded. */
  get(set: SampleSetId): ReadonlyMap<number, AudioBuffer> | undefined;
  /** Starts loading a set (once); resolves when it is ready, rejects if it cannot load. */
  load(set: SampleSetId): Promise<void>;
}

type Decoder = (bytes: ArrayBuffer) => Promise<AudioBuffer>;

/** Decodes with a small offline context, so loading needs no user gesture and no live context. */
function offlineDecoder(): Decoder | undefined {
  const Offline =
    globalThis.OfflineAudioContext ??
    (globalThis as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!Offline) return undefined;
  const context = new Offline(1, 1, 44100);
  // Old Safari only has the callback form of decodeAudioData.
  return (bytes) =>
    new Promise((resolve, reject) => {
      const result = context.decodeAudioData(bytes, resolve, reject) as unknown;
      if (result instanceof Promise) result.then(resolve, reject);
    });
}

export class SampleBank implements SampleSource {
  private sets = new Map<SampleSetId, ReadonlyMap<number, AudioBuffer>>();
  private loading = new Map<SampleSetId, Promise<void>>();

  constructor(
    private readonly fetchBytes: (url: string) => Promise<ArrayBuffer> = async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`could not load ${url} (${response.status})`);
      return response.arrayBuffer();
    },
    private readonly decoder: () => Decoder | undefined = offlineDecoder,
  ) {}

  get(set: SampleSetId): ReadonlyMap<number, AudioBuffer> | undefined {
    return this.sets.get(set);
  }

  load(set: SampleSetId): Promise<void> {
    let pending = this.loading.get(set);
    if (!pending) {
      pending = this.fetchSet(set);
      // A failed load may be retried later, for example once the network is back.
      pending.catch(() => this.loading.delete(set));
      this.loading.set(set, pending);
    }
    return pending;
  }

  private async fetchSet(set: SampleSetId): Promise<void> {
    const decode = this.decoder();
    if (!decode) throw new Error('this browser cannot decode audio');
    const buffers = await Promise.all(
      notesOf(set).map(
        async (midi) => [midi, await decode(await this.fetchBytes(sampleUrl(set, midi)))] as const,
      ),
    );
    this.sets.set(set, new Map(buffers));
  }
}

/** The page's one bank, shared by every engine. */
export const sampleBank = new SampleBank();
