import type { NoteAudio } from './NoteAudio';
import { renderPluck } from './pluckSynth';

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const voiceGain = 0.3;
const fadeOutSeconds = 0.03;

/** Owns browser audio resources; created lazily after a user gesture. */
export class AudioEngine implements NoteAudio {
  private context?: AudioContext;
  private voices = new Set<Voice>();
  private buffers = new Map<number, AudioBuffer>();

  get currentTime(): number {
    return this.context?.currentTime ?? 0;
  }

  async prepare(): Promise<void> {
    this.context ??= new AudioContext();
    await this.context.resume();
  }

  pluck(midi: number, time: number): void {
    const context = this.context;
    if (!context) throw new Error('Audio is not ready');
    const source = context.createBufferSource();
    source.buffer = this.buffer(context, midi);
    const gain = context.createGain();
    gain.gain.value = voiceGain;
    source.connect(gain).connect(context.destination);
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
