import type { NoteAudio } from './NoteAudio';
import { renderOrgan } from './organSynth';
import { renderPiano } from './pianoSynth';
import { renderPluck } from './pluckSynth';
import { maxDelaySeconds, type DelaySettings } from './delay';
import { defaultVoice, distortionCurve, isOrganVoice, isPianoVoice, type Voice } from './voices';

/** The echo effect: a tap off the compressor, delayed, filtered, fed back, and mixed in. */
interface DelayBus {
  send: GainNode;
  delay: DelayNode;
  feedback: GainNode;
  wet: GainNode;
}

/** A note that is sounding or scheduled. */
interface PlayingNote {
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** When the note starts sounding, on the audio clock. */
  time: number;
}

/** Each note is loud; the compressor on the output keeps overlapping notes from clipping. */
const voiceGain = 0.8;
const fadeOutSeconds = 0.03;
/** How long a held sound (the organ) lasts when played without a length, and how it lets go. */
export const heldNoteSeconds = 0.9;
export const organReleaseSeconds = 0.06;
/**
 * Switching the delay off closes its send over this many echoes, within these bounds in
 * seconds, so the repeats taper away rather than dropping out.
 */
const delayReleaseEchoes = 4;
const delayReleaseMin = 0.4;
const delayReleaseMax = 2;

/**
 * How long a context may sit unused before `ensure` replaces it. Safari can leave a long-lived
 * context silent while its clock runs, and an idle one is the one most likely to be stuck, so a
 * click after a pause starts clean (a loop keeps its context alive by playing notes).
 */
export const idleContextMs = 5000;

/** Owns browser audio resources; created lazily after a user gesture. */
export class AudioEngine implements NoteAudio {
  private context?: AudioContext;
  private output?: AudioNode;
  private voices = new Set<PlayingNote>();
  private buffers = new Map<string, AudioBuffer>();
  /** One amp per driven voice, built on first use and shared by all its notes. */
  private amps = new Map<string, AudioNode>();
  private voice: Voice = defaultVoice;
  private bus?: DelayBus;
  /** A passive tap on the compressor's output, read by `outputLevel`. */
  private analyser?: AnalyserNode;
  private samples?: Float32Array<ArrayBuffer>;
  private echo?: DelaySettings;
  /** When a note was last played (or the context was made), on the `performance.now` clock. */
  private lastSound = 0;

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

  /**
   * For a sound outside the sequencer: uses the running context if it has been in use lately, so
   * a loop keeps playing and a burst of clicks is not cut off, and otherwise starts a fresh one as
   * `prepare` does (so it must also come straight from a click). A context that is not running,
   * or has sat idle for `idleContextMs`, is replaced: Safari can leave such a context silent.
   */
  async ensure(): Promise<void> {
    const recent = performance.now() - this.lastSound < idleContextMs;
    if (this.context?.state === 'running' && recent) return;
    await this.prepare();
  }

  /** Forgets the context and everything built on it; the next `prepare` makes a new one. */
  reset(): void {
    const context = this.context;
    this.voices.clear();
    this.buffers.clear();
    this.amps.clear();
    this.bus = undefined;
    this.analyser = undefined;
    this.samples = undefined;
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
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    compressor.connect(analyser);
    this.analyser = analyser;
    this.samples = new Float32Array(analyser.fftSize);
    this.output = compressor;
    this.context = context;
    this.lastSound = performance.now();
    // The echo network is only built once a delay is switched on, so the plain sound path has
    // nothing extra in it.
    if (this.echo) this.bus = this.createDelayBus(context, compressor);
    // Playing one silent sample inside the gesture is what unlocks Safari (and older iOS).
    const silent = context.createBufferSource();
    silent.buffer = context.createBuffer(1, 1, context.sampleRate);
    silent.connect(context.destination);
    silent.start(0);
    return context;
  }

  /** Takes hold at once; `undefined` stops feeding new notes in, so echoes already out fade away. */
  setDelay(delay: DelaySettings | undefined): void {
    this.echo = delay;
    if (delay && !this.bus && this.context && this.output)
      this.bus = this.createDelayBus(this.context, this.output);
    this.applyDelay();
  }

  /** The loudest recent output sample. Anything that is not a number counts as silence. */
  outputLevel(): number {
    const { analyser, samples } = this;
    if (!analyser || !samples) return 0;
    analyser.getFloatTimeDomainData(samples);
    let peak = 0;
    for (const sample of samples) if (Math.abs(sample) > peak) peak = Math.abs(sample);
    return peak;
  }

  /**
   * Wires the echo: compressor -> send -> delay -> wet -> speakers, with the delay's output
   * also dulled by a low-pass and fed back into itself, so each repeat is darker than the last.
   */
  private createDelayBus(context: AudioContext, source: AudioNode): DelayBus {
    const send = context.createGain();
    const delay = context.createDelay(maxDelaySeconds);
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3500;
    const feedback = context.createGain();
    const wet = context.createGain();
    source.connect(send);
    send.connect(delay);
    delay.connect(wet);
    wet.connect(context.destination);
    delay.connect(tone);
    tone.connect(feedback);
    feedback.connect(delay);
    const bus = { send, delay, feedback, wet };
    this.applyDelay(bus);
    return bus;
  }

  private applyDelay(bus = this.bus): void {
    if (!bus) return;
    const echo = this.echo;
    const send = bus.send.gain;
    const now = this.context?.currentTime ?? 0;
    send.cancelScheduledValues(now);
    if (echo) {
      send.value = 1;
      bus.delay.delayTime.value = echo.seconds;
      bus.feedback.gain.value = echo.feedback;
      bus.wet.gain.value = echo.mix;
      return;
    }
    // Switching off winds down instead of cutting: the send closes gradually, so the next few
    // notes still echo, a little quieter each time, and everything already in the delay line
    // keeps repeating until it fades.
    const release = Math.min(
      delayReleaseMax,
      Math.max(delayReleaseMin, bus.delay.delayTime.value * delayReleaseEchoes),
    );
    send.setValueAtTime(send.value, now);
    send.linearRampToValueAtTime(0, now + release);
  }

  /** Takes hold on the next note: notes already scheduled or ringing keep the sound they had. */
  setVoice(voice: Voice): void {
    this.voice = voice;
  }

  pluck(midi: number, time: number, duration?: number): void {
    const context = this.context;
    if (!context) throw new Error('Audio is not ready');
    this.lastSound = performance.now();
    const sound = this.voice;
    const source = context.createBufferSource();
    source.buffer = this.buffer(context, sound, midi);
    const gain = context.createGain();
    gain.gain.value = voiceGain;
    source.connect(gain).connect(this.destination(context, sound));
    const voice = { source, gain, time };
    this.voices.add(voice);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    source.start(time);
    // A held sound stops when its note does, with a short release; a plucked or struck one rings
    // on by itself. A note played outside a pattern (a click) is held briefly.
    if (isOrganVoice(sound)) {
      const end = time + (duration ?? heldNoteSeconds);
      gain.gain.setValueAtTime(voiceGain, end);
      gain.gain.linearRampToValueAtTime(0, end + organReleaseSeconds);
      source.stop(end + organReleaseSeconds + 0.01);
    }
  }

  stop(): void {
    this.silence(() => true);
    // Echoes still in the delay line stop with the notes.
    const wet = this.bus?.wet.gain;
    const now = this.context?.currentTime;
    if (wet && now !== undefined) {
      wet.cancelScheduledValues(now);
      wet.setValueAtTime(wet.value, now);
      wet.linearRampToValueAtTime(0, now + fadeOutSeconds);
    }
  }

  /**
   * Cancels the notes still waiting for their turn; the ones already sounding keep ringing and
   * free themselves when they end (or are silenced by a later `stop`).
   */
  release(): void {
    const now = this.context?.currentTime ?? 0;
    this.silence((voice) => voice.time > now);
  }

  /** Fades out the voices picked by `which` and forgets them. */
  private silence(which: (voice: PlayingNote) => boolean): void {
    const context = this.context;
    if (!context) return;
    const now = context.currentTime;
    for (const voice of [...this.voices]) {
      if (!which(voice)) continue;
      const { source, gain } = voice;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + fadeOutSeconds);
      source.stop(now + fadeOutSeconds + 0.01);
      this.voices.delete(voice);
    }
  }

  /**
   * Where a voice's notes plug in: straight into the compressor for a clean sound, or into its
   * amp (distortion curve, speaker low-pass, output level) and on to the compressor.
   */
  private destination(context: AudioContext, voice: Voice): AudioNode {
    const output = this.output ?? context.destination;
    if (voice.drive <= 0) return output;
    let amp = this.amps.get(voice.id);
    if (!amp) {
      const shaper = context.createWaveShaper();
      shaper.curve = distortionCurve(voice.drive);
      shaper.oversample = '4x';
      const speaker = context.createBiquadFilter();
      speaker.type = 'lowpass';
      speaker.frequency.value = voice.cutoff;
      const level = context.createGain();
      level.gain.value = voice.level;
      shaper.connect(speaker);
      speaker.connect(level);
      level.connect(output);
      amp = shaper;
      this.amps.set(voice.id, amp);
    }
    return amp;
  }

  /** Each pitch is rendered once per voice and context, then reused. */
  private buffer(context: AudioContext, voice: Voice, midi: number): AudioBuffer {
    const key = `${voice.id}:${midi}`;
    let buffer = this.buffers.get(key);
    if (!buffer) {
      const samples = isPianoVoice(voice)
        ? renderPiano(midi, context.sampleRate, voice.piano)
        : isOrganVoice(voice)
          ? renderOrgan(midi, context.sampleRate, voice.organ)
          : renderPluck(midi, context.sampleRate, voice.pluck);
      buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      this.buffers.set(key, buffer);
    }
    return buffer;
  }
}
