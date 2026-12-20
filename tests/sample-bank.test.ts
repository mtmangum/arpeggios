import { describe, expect, it, vi } from 'vitest';
import { nearestSample, SampleBank, sampledNotes, sampleUrl } from '../src/services';

describe('sample files', () => {
  it('records C, D♯, F♯ and A from C3 to C7', () => {
    expect(sampledNotes[0]).toBe(36);
    expect(sampledNotes[sampledNotes.length - 1]).toBe(96);
    for (const [i, midi] of sampledNotes.entries())
      if (i > 0) expect(midi - sampledNotes[i - 1]).toBe(3);
  });

  it('names the piano files by the note they sound', () => {
    expect(sampleUrl('piano', 60, './')).toBe('./samples/piano/C4.mp3');
    expect(sampleUrl('piano', 63, './')).toBe('./samples/piano/Ds4.mp3');
    expect(sampleUrl('piano', 66, '/x/')).toBe('/x/samples/piano/Fs4.mp3');
    expect(sampleUrl('piano', 48, './')).toBe('./samples/piano/C3.mp3');
    expect(sampleUrl('piano', 93, './')).toBe('./samples/piano/A6.mp3');
  });

  it('takes the organ from the file named an octave up, where its main pitch is', () => {
    expect(sampleUrl('organ', 60, './')).toBe('./samples/organ/C5.mp3');
    expect(sampleUrl('organ', 48, './')).toBe('./samples/organ/C4.mp3');
    expect(sampleUrl('organ', 36, './')).toBe('./samples/organ/C3.mp3');
    expect(sampleUrl('piano', 36, './')).toBe('./samples/piano/C2.mp3');
    expect(sampleUrl('organ', 96, './')).toBe('./samples/organ/C8.mp3');
  });

  it('plays a note from the nearest recording, shifted by at most a semitone and a half', () => {
    expect(nearestSample(sampledNotes, 60)).toEqual({ sample: 60, rate: 1 });
    const up = nearestSample(sampledNotes, 64);
    expect(up.sample).toBe(63);
    expect(up.rate).toBeCloseTo(2 ** (1 / 12), 12);
    const down = nearestSample(sampledNotes, 62);
    expect(down.sample).toBe(63);
    expect(down.rate).toBeCloseTo(2 ** (-1 / 12), 12);
    for (let midi = 48; midi <= 95; midi++) {
      const { sample } = nearestSample(sampledNotes, midi);
      expect(Math.abs(midi - sample)).toBeLessThanOrEqual(1.5);
    }
  });
});

describe('SampleBank', () => {
  const fakeBuffer = (url: string) => ({ url }) as unknown as AudioBuffer;

  it('fetches and decodes a set once, then hands out its notes by pitch', async () => {
    const fetchBytes = vi.fn(
      async (url: string) => new TextEncoder().encode(url).buffer as ArrayBuffer,
    );
    const decode = vi.fn(async (bytes: ArrayBuffer) => fakeBuffer(new TextDecoder().decode(bytes)));
    const bank = new SampleBank(fetchBytes, () => decode);
    expect(bank.get('piano')).toBeUndefined();
    await Promise.all([bank.load('piano'), bank.load('piano')]);
    await bank.load('piano');
    expect(fetchBytes).toHaveBeenCalledTimes(sampledNotes.length);
    const notes = bank.get('piano')!;
    expect([...notes.keys()]).toEqual(sampledNotes);
    expect((notes.get(63) as unknown as { url: string }).url).toMatch(/piano\/Ds4\.mp3$/);
    expect(bank.get('organ')).toBeUndefined();
  });

  it('can try again after a set failed to load', async () => {
    let fail = true;
    const bank = new SampleBank(
      async () => {
        if (fail) throw new Error('offline');
        return new ArrayBuffer(1);
      },
      () => async () => fakeBuffer('x'),
    );
    await expect(bank.load('organ')).rejects.toThrow('offline');
    expect(bank.get('organ')).toBeUndefined();
    fail = false;
    await bank.load('organ');
    expect(bank.get('organ')?.size).toBe(sampledNotes.length);
  });

  it('says so when the browser cannot decode audio', async () => {
    const bank = new SampleBank(
      async () => new ArrayBuffer(1),
      () => undefined,
    );
    await expect(bank.load('piano')).rejects.toThrow('cannot decode');
  });
});
