import type { NoteAudio } from './NoteAudio';
import { renderPluck } from './pluckSynth';

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Each note is loud; the compressor on the output keeps overlapping notes from clipping. */
const voiceGain = 0.8;
const fadeOutSeconds = 0.03;

/** Owns browser audio resources; created lazily after a user gesture. */
export class AudioEngine implements NoteAudio {
  private context?: AudioContext;
  private output?: AudioNode;
  private voices = new Set<Voice>();
  private buffers = new Map<number, AudioBuffer>();

  get currentTime(): number {
    return this.context?.currentTime ?? 0;
  }

  /**
   * Must be called straight from a click or key press. Safari only lets audio start if the
   * context is created, unlocked, and resumed inside that gesture, so nothing here may wait
   * before the first three steps. Throws if the browser still blocks audio afterwards.
   *
   * Every call builds a fresh context and drops the previous one. Safari can leave a long-lived
   * context stuck, interrupted, or silent while its clock still runs, and only restarting the
   * browser used to clear it; starting clean on each Play means Stop and Play is enough.
   */
  async prepare(): Promise<void> {
    this.reset();
    const context = this.create();
    await context.resume();
    // Safari can settle a moment after resume() resolves; give it a short grace period.
    for (let waited = 0; context.state !== 'running' && waited < 300; waited += 50)
      await new Promise((resolve) => setTimeout(resolve, 50));
    if (context.state !== 'running')
      throw new Error(`the browser is blocking audio (${context.state})`);
  }

  /** Forgets the context and everything built on it; the next `prepare` makes a new one. */
  reset(): void {
    const context = this.context;
    this.voices.clear();
    this.buffers.clear();
    this.context = undefined;
    this.output = undefined;
    // Older Safari returns nothing from close(), so do not assume a promise.
    if (context && context.state !== 'closed')
      void Promise.resolve(context.close?.()).catch(() => undefined);
  }

  private create(): AudioContext {
    const Context =
      globalThis.AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) throw new Error('this browser has no Web Audio');
    const context = new Context();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;
    compressor.connect(context.destination);
    this.output = compressor;
    this.context = context;
    // Playing one silent sample inside the gesture is what unlocks Safari (and older iOS).
    const silent = context.createBufferSource();
    silent.buffer = context.createBuffer(1, 1, context.sampleRate);
    silent.connect(context.destination);
    silent.start(0);
    return context;
  }

  pluck(midi: number, time: number): void {
    const context = this.context;
    if (!context) throw new Error('Audio is not ready');
    const source = context.createBufferSource();
    source.buffer = this.buffer(context, midi);
    const gain = context.createGain();
    gain.gain.value = voiceGain;
    source.connect(gain).connect(this.output ?? context.destination);
    const voice = { source, gain };
    this.voices.add(voice);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    source.start(time);
  }

  stop(): void {
    const context = this.context;
    if (!context) return;
    const now = context.currentTime;
    for (const { source, gain } of this.voices) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + fadeOutSeconds);
      source.stop(now + fadeOutSeconds + 0.01);
    }
    this.voices.clear();
  }

  /** Each pitch is rendered once per context, then reused. */
  private buffer(context: AudioContext, midi: number): AudioBuffer {
    let buffer = this.buffers.get(midi);
    if (!buffer) {
      const samples = renderPluck(midi, context.sampleRate);
      buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      this.buffers.set(midi, buffer);
    }
    return buffer;
  }
}
