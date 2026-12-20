import {
  CacheStorage,
  DrumMachine,
  Soundfont,
  SplendidGrandPiano,
  type NoteHandle,
  type Smplr,
} from 'smplr';
import type {
  CustomSamplerInstrument,
  DrumKitId,
  DrumLaneId,
  SoundPreset,
} from '../types/music';
import { getSoundPreset } from '../data/instruments';

interface FallbackVoice {
  stop: (immediate?: boolean) => void;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type LoadingListener = (isLoading: boolean, presetName?: string) => void;

const DRUM_SAMPLE_MAP: Record<DrumKitId, Record<DrumLaneId, string>> = {
  'LM-2': {
    kick: 'kick',
    snare: 'snare-m',
    hihat: 'hhclosed',
    openhat: 'hhopen',
    clap: 'clap',
    tom: 'tom-m',
  },
  'TR-808': {
    kick: 'kick/bd0000',
    snare: 'snare/sd0000',
    hihat: 'hihat-close/ch',
    openhat: 'hihat-open/oh25',
    clap: 'clap/cp',
    tom: 'mid-tom/mt00',
  },
};

/**
 * Extracts normalized waveform peak bars (0.1..1) from an AudioBuffer for visual waveforms.
 */
export function extractWaveformPeaks(buffer: AudioBuffer, barCount = 36): number[] {
  const data = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(data.length / barCount));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < barCount; i++) {
    let sumSq = 0;
    const start = i * blockSize;
    const end = Math.min(data.length, start + blockSize);
    for (let j = start; j < end; j++) {
      sumSq += data[j] * data[j];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    peaks.push(rms);
    if (rms > maxPeak) maxPeak = rms;
  }
  return peaks.map((p) => Math.max(0.1, Math.min(1, p / maxPeak)));
}

/**
 * Finds the start time (in seconds) of actual sound so sampled keyboard notes trigger with zero lag.
 */
export function detectLeadingSilenceSec(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const threshold = 0.02;
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) > threshold) {
      return Math.max(0, (i - Math.floor(buffer.sampleRate * 0.008)) / buffer.sampleRate);
    }
  }
  return 0;
}

/**
 * Estimates fundamental pitch (MIDI note) of a recorded vocal or instrument sample using autocorrelation.
 * Falls back cleanly to C4 (MIDI 60) for percussive or unpitched sounds.
 */
export function detectFundamentalMidi(buffer: AudioBuffer, startSec = 0): number {
  const sampleRate = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const startIdx = Math.min(data.length - 1, Math.floor((startSec + 0.04) * sampleRate));
  const windowSize = Math.min(2048, data.length - startIdx);
  if (windowSize < 512) return 60;

  // Check energy
  let rms = 0;
  for (let i = 0; i < windowSize; i++) {
    const v = data[startIdx + i];
    rms += v * v;
  }
  rms = Math.sqrt(rms / windowSize);
  if (rms < 0.015) return 60;

  const minLag = Math.floor(sampleRate / 900); // ~A5
  const maxLag = Math.min(Math.floor(sampleRate / 85), Math.floor(windowSize / 2));
  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < windowSize - lag; i++) {
      const a = data[startIdx + i];
      const b = data[startIdx + i + lag];
      corr += a * b;
      normA += a * a;
      normB += b * b;
    }
    const normalized = corr / (Math.sqrt(normA * normB) + 1e-9);
    if (normalized > bestCorr) {
      bestCorr = normalized;
      bestLag = lag;
    }
  }

  if (bestCorr < 0.55 || bestLag <= 0) return 60;
  const freq = sampleRate / bestLag;
  const midi = Math.round(69 + 12 * Math.log2(freq / 440));
  return Math.max(48, Math.min(76, midi));
}

/**
 * High-fidelity studio audio engine powered by real recorded instrument samples
 * (SplendidGrandPiano + FluidR3_GM SoundFonts + LM-2/TR-808 DrumMachines)
 * PLUS real microphone audio tracks and chromatic custom voice/sound sampling!
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private instrumentBus: GainNode | null = null;
  private ukuleleBus: GainNode | null = null;
  private drumBus: GainNode | null = null;
  private storage: ReturnType<typeof CacheStorage> | null = null;

  private loadedInstruments = new Map<string, Smplr>();
  private loadingPromises = new Map<string, Promise<Smplr | null>>();
  private loadedDrums = new Map<DrumKitId, Smplr>();
  private loadingDrums = new Map<DrumKitId, Promise<Smplr | null>>();
  private activeSampleHandles = new Map<number, NoteHandle>();
  private activeFallbackVoices = new Map<number, FallbackVoice>();

  // Microphone audio clips & chromatic custom samplers
  private decodedAudioCache = new Map<string, AudioBuffer>();
  private activeAudioClipSources = new Set<AudioBufferSourceNode>();
  private customSamplers = new Map<string, { meta: CustomSamplerInstrument; buffer: AudioBuffer }>();

  private currentPreset: SoundPreset = getSoundPreset('grand_piano');
  private masterVolume = 0.86;
  private drumVolume = 0.78;
  private reverbMix = 0.22;
  private loadingListeners = new Set<LoadingListener>();
  private loadingCount = 0;

  public getAudioContext(): AudioContext {
    return this.ensureContext();
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 1 - this.reverbMix * 0.25;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = this.reverbMix;

      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createImpulseResponse(this.ctx, 1.7, 3.0);

      this.instrumentBus = this.ctx.createGain();
      this.instrumentBus.gain.value = 1.15;
      this.instrumentBus.connect(this.dryGain);
      this.instrumentBus.connect(this.wetGain);

      this.drumBus = this.ctx.createGain();
      this.drumBus.gain.value = this.drumVolume * 1.15;
      const drumWetSend = this.ctx.createGain();
      drumWetSend.gain.value = 0.12;
      this.drumBus.connect(this.dryGain);
      this.drumBus.connect(drumWetSend);
      drumWetSend.connect(this.wetGain);

      this.ukuleleBus = this.ctx.createGain();
      this.ukuleleBus.gain.value = 1.25;
      const ukuHp = this.ctx.createBiquadFilter();
      ukuHp.type = 'highpass';
      ukuHp.frequency.value = 235;
      ukuHp.Q.value = 0.7;

      const ukuBody = this.ctx.createBiquadFilter();
      ukuBody.type = 'peaking';
      ukuBody.frequency.value = 510;
      ukuBody.Q.value = 1.4;
      ukuBody.gain.value = 4.5;

      const ukuSparkle = this.ctx.createBiquadFilter();
      ukuSparkle.type = 'highshelf';
      ukuSparkle.frequency.value = 2600;
      ukuSparkle.gain.value = 3.2;

      this.ukuleleBus.connect(ukuHp);
      ukuHp.connect(ukuBody);
      ukuBody.connect(ukuSparkle);
      ukuSparkle.connect(this.dryGain);
      ukuSparkle.connect(this.wetGain);

      this.dryGain.connect(this.compressor);
      this.wetGain.connect(this.convolver);
      this.convolver.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      try {
        this.storage = CacheStorage('microtab-soundfonts-v1');
      } catch {
        this.storage = null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  private createImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        const white = Math.random() * 2 - 1;
        prev = prev * 0.68 + white * 0.32;
        data[i] = prev * env * 0.45;
      }
    }
    return impulse;
  }

  public subscribeLoading(listener: LoadingListener): () => void {
    this.loadingListeners.add(listener);
    return () => {
      this.loadingListeners.delete(listener);
    };
  }

  private notifyLoading(presetName?: string): void {
    const busy = this.loadingCount > 0;
    for (const fn of this.loadingListeners) {
      fn(busy, presetName);
    }
  }

  private getCacheKey(preset: SoundPreset): string {
    if (preset.useSplendidPiano) return 'splendid_grand_piano';
    return `${preset.soundfontName}${preset.ukuleleBodyEq ? '__uku' : ''}`;
  }

  /**
   * Decodes a recorded base64 DataURL into a cached Web Audio AudioBuffer.
   */
  public async decodeDataUrl(cacheId: string, dataUrl: string): Promise<AudioBuffer> {
    const cached = this.decodedAudioCache.get(cacheId);
    if (cached) return cached;
    const ctx = this.ensureContext();
    const res = await fetch(dataUrl);
    const arrayBuf = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    this.decodedAudioCache.set(cacheId, decoded);
    return decoded;
  }

  /**
   * Registers a user-recorded voice or sound as a playable chromatic piano sampler.
   */
  public async registerCustomSampler(sampler: CustomSamplerInstrument): Promise<void> {
    try {
      const buffer = await this.decodeDataUrl(`sampler:${sampler.id}`, sampler.dataUrl);
      this.customSamplers.set(`custom:${sampler.id}`, { meta: sampler, buffer });
    } catch {
      // Ignore invalid or corrupted stored audio
    }
  }

  /**
   * Plays a full recorded microphone audio track (voice, real guitar, sound effect).
   */
  public async playAudioClip(
    clipId: string,
    dataUrl: string,
    volume = 0.9,
    delaySec = 0
  ): Promise<void> {
    try {
      const ctx = this.ensureContext();
      const buffer = await this.decodeDataUrl(`clip:${clipId}`, dataUrl);
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1.4, volume * 1.15));

      source.connect(gain);
      gain.connect(this.instrumentBus!);

      source.onended = () => {
        this.activeAudioClipSources.delete(source);
      };
      this.activeAudioClipSources.add(source);
      source.start(ctx.currentTime + delaySec);
    } catch {
      // Ignore playback errors
    }
  }

  public stopAudioClips(): void {
    for (const src of this.activeAudioClipSources) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    this.activeAudioClipSources.clear();
  }

  private playCustomSamplerVoice(
    ctx: AudioContext,
    presetId: string,
    midi: number,
    velocity: number,
    startTime?: number,
    durationSec?: number
  ): FallbackVoice | null {
    const entry = this.customSamplers.get(presetId);
    if (!entry) return null;

    const now = startTime ?? ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = entry.buffer;
    const ratio = Math.pow(2, (midi - entry.meta.rootMidi) / 12);
    source.playbackRate.setValueAtTime(Math.max(0.25, Math.min(4, ratio)), now);

    const gain = ctx.createGain();
    const velNorm = Math.max(0.22, Math.min(1, velocity / 127));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(velNorm * 1.15, now + 0.015);

    const maxPlayable = Math.max(0.15, (entry.buffer.duration - entry.meta.trimStartSec) / ratio);
    const effectiveDur = durationSec ? Math.min(durationSec, maxPlayable) : maxPlayable;

    source.connect(gain);
    gain.connect(this.instrumentBus!);
    source.start(now, entry.meta.trimStartSec, effectiveDur + 0.08);

    if (durationSec !== undefined) {
      gain.gain.setValueAtTime(velNorm * 1.15, now + Math.max(0.04, effectiveDur - 0.06));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + effectiveDur + 0.06);
    }

    let stopped = false;
    return {
      stop: (immediate = false) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const rel = immediate ? 0.025 : 0.14;
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(0.0008, gain.gain.value), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
          source.stop(t + rel + 0.02);
        } catch {
          // Ignore
        }
      },
    };
  }

  public preloadPreset(presetOrId: SoundPreset | string): Promise<Smplr | null> {
    if (typeof presetOrId === 'string' && presetOrId.startsWith('custom:')) {
      return Promise.resolve(null);
    }
    const preset = typeof presetOrId === 'string' ? getSoundPreset(presetOrId) : presetOrId;
    if (preset.engine === 'custom_sampler') {
      return Promise.resolve(null);
    }
    const key = this.getCacheKey(preset);

    const existing = this.loadedInstruments.get(key);
    if (existing) return Promise.resolve(existing);

    const inflight = this.loadingPromises.get(key);
    if (inflight) return inflight;

    const ctx = this.ensureContext();
    const destination = preset.ukuleleBodyEq ? this.ukuleleBus! : this.instrumentBus!;

    this.loadingCount++;
    this.notifyLoading(preset.name);

    const promise = (async (): Promise<Smplr | null> => {
      try {
        const inst: Smplr = preset.useSplendidPiano
          ? SplendidGrandPiano(ctx, {
              destination,
              volume: 112,
              decayTime: 0.55,
              ...(this.storage ? { storage: this.storage } : {}),
            })
          : Soundfont(ctx, {
              instrument: preset.soundfontName,
              kit: 'FluidR3_GM',
              destination,
              volume: 115,
              ...(this.storage ? { storage: this.storage } : {}),
            });

        await inst.load;
        this.loadedInstruments.set(key, inst);
        return inst;
      } catch {
        return null;
      } finally {
        this.loadingPromises.delete(key);
        this.loadingCount = Math.max(0, this.loadingCount - 1);
        this.notifyLoading();
      }
    })();

    this.loadingPromises.set(key, promise);
    return promise;
  }

  public preloadDrumKit(kitId: DrumKitId): Promise<Smplr | null> {
    const existing = this.loadedDrums.get(kitId);
    if (existing) return Promise.resolve(existing);

    const inflight = this.loadingDrums.get(kitId);
    if (inflight) return inflight;

    const ctx = this.ensureContext();
    this.loadingCount++;
    this.notifyLoading(`Batterie ${kitId}`);

    const promise = (async (): Promise<Smplr | null> => {
      try {
        const dm = DrumMachine(ctx, {
          instrument: kitId,
          destination: this.drumBus!,
          volume: 116,
          ...(this.storage ? { storage: this.storage } : {}),
        });
        await dm.load;
        this.loadedDrums.set(kitId, dm);
        return dm;
      } catch {
        return null;
      } finally {
        this.loadingDrums.delete(kitId);
        this.loadingCount = Math.max(0, this.loadingCount - 1);
        this.notifyLoading();
      }
    })();

    this.loadingDrums.set(kitId, promise);
    return promise;
  }

  public setPreset(presetOrId: SoundPreset | string): void {
    this.currentPreset =
      typeof presetOrId === 'string' ? getSoundPreset(presetOrId) : presetOrId;
    if (this.ctx && this.currentPreset.engine !== 'custom_sampler') {
      void this.preloadPreset(this.currentPreset);
    }
  }

  public setVolume(val: number): void {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setDrumVolume(val: number): void {
    this.drumVolume = Math.max(0, Math.min(1, val));
    if (this.drumBus && this.ctx) {
      this.drumBus.gain.setTargetAtTime(this.drumVolume * 1.15, this.ctx.currentTime, 0.015);
    }
  }

  public setReverb(val: number): void {
    this.reverbMix = Math.max(0, Math.min(0.85, val));
    if (this.wetGain && this.dryGain && this.ctx) {
      this.wetGain.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.02);
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.25, this.ctx.currentTime, 0.02);
    }
  }

  public playDrumHit(
    lane: DrumLaneId,
    kitId: DrumKitId = 'LM-2',
    velocity = 104,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    const vel = Math.max(25, Math.min(127, Math.round(velocity)));
    const kit = this.loadedDrums.get(kitId);

    if (kit) {
      const sampleName = DRUM_SAMPLE_MAP[kitId][lane];
      try {
        kit.start({
          note: sampleName,
          velocity: vel,
          time: ctx.currentTime + delaySec,
        });
        return;
      } catch {
        // Fallback below
      }
    }

    void this.preloadDrumKit(kitId);
    this.playFallbackDrumHit(ctx, lane, vel / 127, ctx.currentTime + delaySec);
  }

  private playFallbackDrumHit(
    ctx: AudioContext,
    lane: DrumLaneId,
    velNorm: number,
    startTime: number
  ): void {
    const dest = this.drumBus ?? this.masterGain!;
    if (lane === 'kick' || lane === 'tom') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const startFreq = lane === 'kick' ? 148 : 210;
      const endFreq = lane === 'kick' ? 42 : 95;
      const dur = lane === 'kick' ? 0.22 : 0.18;
      osc.frequency.setValueAtTime(startFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur);
      gain.gain.setValueAtTime(0.55 * velNorm, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.02);
      return;
    }

    const dur = lane === 'openhat' ? 0.28 : lane === 'hihat' ? 0.065 : 0.16;
    const bufLen = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = lane === 'hihat' || lane === 'openhat' ? 'highpass' : 'bandpass';
    filter.frequency.value =
      lane === 'hihat' || lane === 'openhat' ? 6800 : lane === 'clap' ? 1900 : 1400;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime((lane === 'hihat' ? 0.22 : 0.36) * velNorm, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(startTime);
    noise.stop(startTime + dur + 0.02);
  }

  private getPluckedDuration(preset: SoundPreset): number | undefined {
    if (preset.ukuleleBodyEq) return 1.05;
    if (preset.engine === 'banjo') return 0.9;
    if (preset.engine === 'nylon_guitar' || preset.engine === 'steel_guitar') return 2.2;
    return undefined;
  }

  public noteOn(midi: number, velocity = 92, presetOverride?: SoundPreset): void {
    const ctx = this.ensureContext();
    const preset = presetOverride ?? this.currentPreset;
    const vel = Math.max(20, Math.min(127, Math.round(velocity)));

    this.noteOff(midi);

    // Custom Microphone Voice / Sound Chromatic Sampler!
    if (preset.engine === 'custom_sampler') {
      const voice = this.playCustomSamplerVoice(ctx, preset.id, midi, vel);
      if (voice) {
        this.activeFallbackVoices.set(midi, voice);
        return;
      }
    }

    const key = this.getCacheKey(preset);
    const sampled = this.loadedInstruments.get(key);
    if (sampled) {
      const handle = sampled.start({
        note: midi,
        velocity: vel,
        duration: this.getPluckedDuration(preset),
        stopId: midi,
      });
      this.activeSampleHandles.set(midi, handle);
      return;
    }

    void this.preloadPreset(preset);
    const fallback = this.playFallbackVoice(ctx, midi, vel, preset);
    this.activeFallbackVoices.set(midi, fallback);
  }

  public noteOff(midi: number): void {
    const handle = this.activeSampleHandles.get(midi);
    if (handle) {
      const isSustained =
        this.currentPreset.engine === 'strings' ||
        this.currentPreset.engine === 'organ' ||
        this.currentPreset.engine === 'flute' ||
        this.currentPreset.engine === 'brass' ||
        this.currentPreset.engine === 'accordion' ||
        this.currentPreset.engine === 'bagpipe' ||
        this.currentPreset.engine === 'choir' ||
        this.currentPreset.engine === 'synth_pad' ||
        this.currentPreset.engine === 'synth_lead';
      if (isSustained) {
        try {
          handle.stop();
        } catch {
          // Ignore
        }
      }
      this.activeSampleHandles.delete(midi);
    }

    const fb = this.activeFallbackVoices.get(midi);
    if (fb) {
      fb.stop(false);
      this.activeFallbackVoices.delete(midi);
    }
  }

  public stopAll(): void {
    this.stopAudioClips();

    for (const handle of this.activeSampleHandles.values()) {
      try {
        handle.stop();
      } catch {
        // Ignore
      }
    }
    this.activeSampleHandles.clear();

    for (const inst of this.loadedInstruments.values()) {
      try {
        inst.stop();
      } catch {
        // Ignore
      }
    }

    for (const dm of this.loadedDrums.values()) {
      try {
        dm.stop();
      } catch {
        // Ignore
      }
    }

    for (const fb of this.activeFallbackVoices.values()) {
      fb.stop(true);
    }
    this.activeFallbackVoices.clear();
  }

  public playScheduledNote(
    midi: number,
    durationSec: number,
    velocity = 92,
    presetOverride?: SoundPreset,
    delaySec = 0,
    volumeScale = 1
  ): void {
    const ctx = this.ensureContext();
    const preset = presetOverride ?? this.currentPreset;
    const vel = Math.max(18, Math.min(127, Math.round(velocity * volumeScale)));

    if (preset.engine === 'custom_sampler') {
      this.playCustomSamplerVoice(
        ctx,
        preset.id,
        midi,
        vel,
        ctx.currentTime + delaySec,
        Math.max(0.18, durationSec)
      );
      return;
    }

    const key = this.getCacheKey(preset);
    const sampled = this.loadedInstruments.get(key);
    if (sampled) {
      const startTime = ctx.currentTime + delaySec;
      const effectiveDur = preset.ukuleleBodyEq
        ? Math.min(durationSec, 1.0)
        : Math.max(0.18, durationSec);
      sampled.start({
        note: midi,
        velocity: vel,
        time: startTime,
        duration: effectiveDur,
      });
      return;
    }

    void this.preloadPreset(preset).then((loaded) => {
      if (loaded) {
        loaded.start({
          note: midi,
          velocity: vel,
          time: ctx.currentTime + delaySec,
          duration: Math.max(0.2, durationSec),
        });
      } else {
        const fb = this.playFallbackVoice(ctx, midi, vel, preset, ctx.currentTime + delaySec);
        window.setTimeout(() => fb.stop(false), Math.max(80, (delaySec + durationSec) * 1000));
      }
    });
  }

  public playMetronomeClick(isAccent: boolean): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 1520 : 1020, now);
    osc.frequency.exponentialRampToValueAtTime(isAccent ? 640 : 460, now + 0.028);

    gain.gain.setValueAtTime(isAccent ? 0.3 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  private playFallbackVoice(
    ctx: AudioContext,
    midi: number,
    velocity: number,
    preset: SoundPreset,
    startTime?: number
  ): FallbackVoice {
    const now = startTime ?? ctx.currentTime;
    const freq = midiToFreq(midi);
    const velNorm = Math.max(0.2, Math.min(1, velocity / 127));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(7200, freq * (4 + preset.brightness * 6)), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 2.1), now + 1.1);

    const gain = ctx.createGain();
    const peak = 0.24 * velNorm;
    const attack = Math.max(0.004, preset.attack);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + attack + Math.max(0.6, preset.decay));

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = preset.engine === 'bagpipe' || preset.engine === 'organ' ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = ctx.createGain();
    g2.gain.value = 0.24;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(preset.ukuleleBodyEq ? this.ukuleleBus! : this.instrumentBus!);

    osc1.start(now);
    osc2.start(now);

    let stopped = false;
    return {
      stop: (immediate = false) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const rel = immediate ? 0.025 : 0.22;
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(0.0008, gain.gain.value), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
          osc1.stop(t + rel + 0.02);
          osc2.stop(t + rel + 0.02);
        } catch {
          // Ignore
        }
      },
    };
  }
}

export const audioEngine = new StudioAudioEngine();
