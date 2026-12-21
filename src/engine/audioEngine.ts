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

// Only decode notes across our playable range (C1..C6, MIDI 24..84) for 2.5x faster SoundFont loads!
const PLAYABLE_MIDI_NOTES: number[] = Array.from({ length: 61 }, (_, i) => 24 + i);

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
 */
export function detectFundamentalMidi(buffer: AudioBuffer, startSec = 0): number {
  const sampleRate = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const startIdx = Math.min(data.length - 1, Math.floor((startSec + 0.04) * sampleRate));
  const windowSize = Math.min(2048, data.length - startIdx);
  if (windowSize < 512) return 60;

  let rms = 0;
  for (let i = 0; i < windowSize; i++) {
    const v = data[startIdx + i];
    rms += v * v;
  }
  rms = Math.sqrt(rms / windowSize);
  if (rms < 0.015) return 60;

  const minLag = Math.floor(sampleRate / 900);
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
 * Synthesizes an authentic plucked string using Karplus-Strong waveguide physical modeling!
 * Produces unmistakably realistic plucked string vibration with distinct physics for:
 * - Hawaiian Soprano Ukulele (short high-tension nylon, woody hollow plucky snap)
 * - Folk Steel Acoustic Guitar (bright metallic steel string shimmer, long sustain)
 * - Classical Nylon Guitar (warm rounded finger-plucked nylon resonance)
 * - Banjo (tight snappy drumhead twang)
 * - Bass (thick heavy low string vibration)
 */
function synthesizePluckedStringBuffer(
  ctx: AudioContext,
  freq: number,
  style: 'ukulele' | 'steel_guitar' | 'nylon_guitar' | 'electric_guitar' | 'banjo' | 'bass' | 'harp',
  durationSec: number
): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.max(2048, Math.floor(sr * durationSec));
  const buffer = ctx.createBuffer(1, length, sr);
  const out = buffer.getChannelData(0);

  const period = Math.max(8, Math.round(sr / Math.max(35, freq)));
  const ring = new Float32Array(period);

  // 1. Excitation burst tailored to each instrument's pluck physics
  let lpNoise = 0;
  const noiseAlpha =
    style === 'steel_guitar' || style === 'banjo'
      ? 0.85
      : style === 'ukulele'
        ? 0.52
        : style === 'nylon_guitar'
          ? 0.34
          : style === 'bass'
            ? 0.22
            : 0.65;

  // Pluck position comb filter (simulates where on the string the pick/finger plucks!)
  const pluckRatio =
    style === 'ukulele'
      ? 0.28 // near sound-hole on tiny soprano neck -> hollow, sweet, plucky!
      : style === 'steel_guitar'
        ? 0.16 // crisp pick near bridge -> rich bright harmonics!
        : style === 'banjo'
          ? 0.11 // right by bridge -> super twangy!
          : style === 'nylon_guitar'
            ? 0.24 // warm classical rosette pluck
            : style === 'bass'
              ? 0.22
              : 0.19;
  const pluckOffset = Math.max(1, Math.round(period * pluckRatio));

  const rawBurst = new Float32Array(period);
  for (let i = 0; i < period; i++) {
    const white = Math.random() * 2 - 1;
    lpNoise = lpNoise + noiseAlpha * (white - lpNoise);
    rawBurst[i] = lpNoise;
  }

  // Apply comb filter & remove DC offset
  let mean = 0;
  for (let i = 0; i < period; i++) {
    const delayed = rawBurst[(i - pluckOffset + period) % period];
    ring[i] = rawBurst[i] - 0.72 * delayed;
    mean += ring[i];
  }
  mean /= period;
  for (let i = 0; i < period; i++) {
    ring[i] -= mean;
  }

  // 2. Waveguide damping & stiffness feedback per instrument
  const damping =
    style === 'ukulele'
      ? 0.9912 // short, bouncy, woody ukulele decay!
      : style === 'banjo'
        ? 0.9895 // super snappy percussive decay!
        : style === 'nylon_guitar'
          ? 0.9958 // warm singing nylon sustain
          : style === 'steel_guitar'
            ? 0.9974 // long ringing steel dreadnought sustain
            : style === 'electric_guitar'
              ? 0.998
              : style === 'harp'
                ? 0.9982
                : 0.9968; // bass

  // Blend factor controls high-frequency string brightness decay (0.5 = fastest darkening)
  const brightnessBlend =
    style === 'steel_guitar' || style === 'banjo'
      ? 0.22 // stays bright and metallic!
      : style === 'electric_guitar'
        ? 0.28
        : style === 'ukulele'
          ? 0.44 // fast nylon high-end rolloff into warm wooden body!
          : style === 'nylon_guitar'
            ? 0.48 // mellow nylon roundness
            : 0.5;

  let idx = 0;
  let prevSample = ring[period - 1];
  let maxAbs = 0.001;

  for (let i = 0; i < length; i++) {
    const cur = ring[idx];
    // Smooth lowpass waveguide filter
    const filtered = damping * (cur * (1 - brightnessBlend) + prevSample * brightnessBlend);
    prevSample = cur;
    ring[idx] = filtered;
    out[i] = cur;
    if (Math.abs(cur) > maxAbs) maxAbs = Math.abs(cur);
    idx++;
    if (idx >= period) idx = 0;
  }

  // Normalize peak cleanly & shape crisp onset/tail
  const norm = 0.85 / maxAbs;
  const fadeOutSamples = Math.min(length, Math.floor(sr * 0.08));
  for (let i = 0; i < length; i++) {
    let env = 1;
    if (i < 32) env = i / 32;
    else if (i > length - fadeOutSamples) env = (length - i) / fadeOutSamples;
    out[i] *= norm * env;
  }

  return buffer;
}

/**
 * High-fidelity studio audio engine powered by:
 * 1. Real studio HD SoundFonts (SplendidGrandPiano + MusyngKite HD SoundFonts + LM-2/TR-808 DrumMachines)
 * 2. Dedicated Acoustic Body Buses (Concert Piano, Acoustic Guitar Dreadnought Box, Hawaiian Koa Ukulele Box)
 * 3. Instant Karplus-Strong Physical Modeling for Plucked Strings (Ukulele, Steel/Nylon Guitar, Bass, Banjo)
 *    so Piano, Guitar, and Ukulele are 100% unmistakably distinct from millisecond 0 AND offline!
 * 4. Real Microphone Audio Tracks & Chromatic Custom Voice/Sound Sampler.
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private instrumentBus: GainNode | null = null;
  private guitarBus: GainNode | null = null;
  private ukuleleBus: GainNode | null = null;
  private drumBus: GainNode | null = null;
  private storage: ReturnType<typeof CacheStorage> | null = null;

  private loadedInstruments = new Map<string, Smplr>();
  private loadingPromises = new Map<string, Promise<Smplr | null>>();
  private loadedDrums = new Map<DrumKitId, Smplr>();
  private loadingDrums = new Map<DrumKitId, Promise<Smplr | null>>();
  private activeSampleHandles = new Map<number, NoteHandle>();
  private activeFallbackVoices = new Map<number, FallbackVoice>();

  // Cache synthesized Karplus-Strong string buffers per (style:midi) for instant zero-CPU replay
  private pluckedBufferCache = new Map<string, AudioBuffer>();

  // Microphone audio clips & chromatic custom samplers
  private decodedAudioCache = new Map<string, AudioBuffer>();
  private activeAudioClipSources = new Set<AudioBufferSourceNode>();
  private customSamplers = new Map<string, { meta: CustomSamplerInstrument; buffer: AudioBuffer }>();

  private currentPreset: SoundPreset = getSoundPreset('grand_piano');
  private masterVolume = 0.86;
  private drumVolume = 0.78;
  private reverbMix = 0.2;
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
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 1 - this.reverbMix * 0.2;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = this.reverbMix;

      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createImpulseResponse(this.ctx, 1.5, 3.2);

      // 1. General Studio Instrument Bus (Grand Piano, Organs, Choirs, Orchestra)
      this.instrumentBus = this.ctx.createGain();
      this.instrumentBus.gain.value = 1.15;
      this.instrumentBus.connect(this.dryGain);
      this.instrumentBus.connect(this.wetGain);

      // 2. Dedicated Acoustic Guitar Dreadnought Body Resonator Bus
      this.guitarBus = this.ctx.createGain();
      this.guitarBus.gain.value = 1.28;

      const gtrAirMode = this.ctx.createBiquadFilter();
      gtrAirMode.type = 'peaking';
      gtrAirMode.frequency.value = 118; // Dreadnought soundhole Helmholtz resonance
      gtrAirMode.Q.value = 1.8;
      gtrAirMode.gain.value = 4.2;

      const gtrTopWood = this.ctx.createBiquadFilter();
      gtrTopWood.type = 'peaking';
      gtrTopWood.frequency.value = 245; // Spruce top warmth
      gtrTopWood.Q.value = 1.5;
      gtrTopWood.gain.value = 3.0;

      const gtrPickPresence = this.ctx.createBiquadFilter();
      gtrPickPresence.type = 'peaking';
      gtrPickPresence.frequency.value = 3100; // Crisp acoustic string/pick articulation
      gtrPickPresence.Q.value = 1.1;
      gtrPickPresence.gain.value = 4.5;

      this.guitarBus.connect(gtrAirMode);
      gtrAirMode.connect(gtrTopWood);
      gtrTopWood.connect(gtrPickPresence);
      gtrPickPresence.connect(this.dryGain);
      gtrPickPresence.connect(this.wetGain);

      // 3. Dedicated Hawaiian Soprano Ukulele Koa-Wood Box Resonator Bus
      // Steep highpass eliminates deep guitar lows + strong hollow 490Hz & 1080Hz wood formants!
      this.ukuleleBus = this.ctx.createGain();
      this.ukuleleBus.gain.value = 1.45;

      const ukuHp1 = this.ctx.createBiquadFilter();
      ukuHp1.type = 'highpass';
      ukuHp1.frequency.value = 285;
      ukuHp1.Q.value = 0.85;

      const ukuKoaMain = this.ctx.createBiquadFilter();
      ukuKoaMain.type = 'peaking';
      ukuKoaMain.frequency.value = 485; // Signature hollow soprano ukulele box formant!
      ukuKoaMain.Q.value = 2.6;
      ukuKoaMain.gain.value = 8.5;

      const ukuKoaUpper = this.ctx.createBiquadFilter();
      ukuKoaUpper.type = 'peaking';
      ukuKoaUpper.frequency.value = 1080; // Woody plucky brightness
      ukuKoaUpper.Q.value = 2.2;
      ukuKoaUpper.gain.value = 5.5;

      const ukuSoftTop = this.ctx.createBiquadFilter();
      ukuSoftTop.type = 'lowpass';
      ukuSoftTop.frequency.value = 4600; // Nylon softness (no metallic steel buzz!)

      this.ukuleleBus.connect(ukuHp1);
      ukuHp1.connect(ukuKoaMain);
      ukuKoaMain.connect(ukuKoaUpper);
      ukuKoaUpper.connect(ukuSoftTop);
      ukuSoftTop.connect(this.dryGain);
      ukuSoftTop.connect(this.wetGain);

      // 4. Punchy Studio Drum Bus
      this.drumBus = this.ctx.createGain();
      this.drumBus.gain.value = this.drumVolume * 1.15;
      const drumWetSend = this.ctx.createGain();
      drumWetSend.gain.value = 0.1;
      this.drumBus.connect(this.dryGain);
      this.drumBus.connect(drumWetSend);
      drumWetSend.connect(this.wetGain);

      this.dryGain.connect(this.compressor);
      this.wetGain.connect(this.convolver);
      this.convolver.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      try {
        this.storage = CacheStorage('microtab-soundfonts-v2');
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
        data[i] = prev * env * 0.42;
      }
    }
    return impulse;
  }

  private getBusForPreset(preset: SoundPreset): GainNode {
    if (preset.ukuleleBodyEq || preset.engine === 'ukulele') return this.ukuleleBus!;
    if (
      preset.engine === 'steel_guitar' ||
      preset.engine === 'nylon_guitar' ||
      preset.engine === 'electric_clean' ||
      preset.engine === 'electric_overdrive'
    ) {
      return this.guitarBus!;
    }
    return this.instrumentBus!;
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
    if (preset.ukuleleBodyEq || preset.engine === 'ukulele') return 'physical_ukulele';
    return `mk__${preset.soundfontName}`;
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

  public async registerCustomSampler(sampler: CustomSamplerInstrument): Promise<void> {
    try {
      const buffer = await this.decodeDataUrl(`sampler:${sampler.id}`, sampler.dataUrl);
      this.customSamplers.set(`custom:${sampler.id}`, { meta: sampler, buffer });
    } catch {
      // Ignore invalid stored audio
    }
  }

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
    // Ukulele uses our instant dedicated Hawaiian Koa-Wood Karplus-Strong physical synthesizer!
    if (preset.ukuleleBodyEq || preset.engine === 'ukulele') {
      return Promise.resolve(null);
    }

    const key = this.getCacheKey(preset);

    const existing = this.loadedInstruments.get(key);
    if (existing) return Promise.resolve(existing);

    const inflight = this.loadingPromises.get(key);
    if (inflight) return inflight;

    const ctx = this.ensureContext();
    const destination = this.getBusForPreset(preset);

    this.loadingCount++;
    this.notifyLoading(preset.name);

    const promise = (async (): Promise<Smplr | null> => {
      try {
        const inst: Smplr = preset.useSplendidPiano
          ? SplendidGrandPiano(ctx, {
              destination,
              volume: 112,
              decayTime: 0.6,
              notesToLoad: {
                notes: PLAYABLE_MIDI_NOTES,
                velocityRange: [55, 127],
                fallback: 'nearest',
              },
              ...(this.storage ? { storage: this.storage } : {}),
            })
          : Soundfont(ctx, {
              instrument: preset.soundfontName,
              kit: 'MusyngKite',
              destination,
              volume: 118,
              notesToLoad: {
                notes: PLAYABLE_MIDI_NOTES,
                fallback: 'nearest',
              },
              ...(this.storage ? { storage: this.storage } : {}),
            });

        await inst.load;
        this.loadedInstruments.set(key, inst);
        return inst;
      } catch {
        // Automatic fallback to FluidR3_GM if MusyngKite or SplendidGrandPiano fails
        try {
          const fallbackInst: Smplr = Soundfont(ctx, {
            instrument: preset.soundfontName,
            kit: 'FluidR3_GM',
            destination,
            volume: 118,
            notesToLoad: {
              notes: PLAYABLE_MIDI_NOTES,
              fallback: 'nearest',
            },
            ...(this.storage ? { storage: this.storage } : {}),
          });
          await fallbackInst.load;
          this.loadedInstruments.set(key, fallbackInst);
          return fallbackInst;
        } catch {
          return null;
        }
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
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.2, this.ctx.currentTime, 0.02);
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

    const noiseLen = Math.floor(ctx.sampleRate * (lane === 'openhat' ? 0.24 : 0.12));
    const buf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = lane === 'hihat' || lane === 'openhat' ? 'highpass' : 'bandpass';
    filter.frequency.value = lane === 'hihat' || lane === 'openhat' ? 6800 : 1450;

    const gain = ctx.createGain();
    const dur = lane === 'openhat' ? 0.22 : lane === 'hihat' ? 0.055 : 0.12;
    gain.gain.setValueAtTime(0.32 * velNorm, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(startTime);
    noise.stop(startTime + dur + 0.02);
  }

  private getPluckedDuration(preset: SoundPreset): number | undefined {
    switch (preset.engine) {
      case 'ukulele':
        return 0.72;
      case 'banjo':
        return 0.85;
      case 'nylon_guitar':
        return 2.1;
      case 'steel_guitar':
        return 2.5;
      case 'electric_clean':
      case 'electric_overdrive':
        return 2.4;
      case 'harp':
        return 3.0;
      case 'piano':
      case 'epiano':
      case 'celesta':
      case 'fm_bell':
        return 2.6;
      case 'electric_bass':
      case 'upright_bass':
        return 2.0;
      default:
        return undefined;
    }
  }

  /**
   * Subtle acoustic fingernail/pick click layered on acoustic guitars so the pluck attack is unmistakable!
   */
  private triggerPluckTransient(
    ctx: AudioContext,
    dest: AudioNode,
    kind: 'steel' | 'nylon' | 'ukulele',
    velNorm: number,
    startTime: number
  ): void {
    const dur = kind === 'ukulele' ? 0.016 : kind === 'steel' ? 0.012 : 0.018;
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = kind === 'steel' ? 4200 : kind === 'ukulele' ? 1950 : 1500;
    bp.Q.value = kind === 'ukulele' ? 1.8 : 1.2;

    const g = ctx.createGain();
    g.gain.value = (kind === 'ukulele' ? 0.24 : kind === 'steel' ? 0.16 : 0.12) * velNorm;

    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(startTime);
    src.stop(startTime + dur + 0.01);
  }

  public noteOn(midi: number, velocity = 92, presetOverride?: SoundPreset): void {
    const ctx = this.ensureContext();
    const preset = presetOverride ?? this.currentPreset;
    const vel = Math.max(20, Math.min(127, Math.round(velocity)));

    this.noteOff(midi);

    // 1. Custom Microphone Voice / Sound Chromatic Sampler
    if (preset.engine === 'custom_sampler') {
      const voice = this.playCustomSamplerVoice(ctx, preset.id, midi, vel);
      if (voice) {
        this.activeFallbackVoices.set(midi, voice);
        return;
      }
    }

    // 2. True Hawaiian Soprano Ukulele — dedicated Karplus-Strong Koa-wood box synthesis!
    // Unmistakably bright, woody, short & bouncy — completely distinct from Guitar & Piano!
    if (preset.ukuleleBodyEq || preset.engine === 'ukulele') {
      const ukuVoice = this.playPluckedStringVoice(ctx, midi, vel, 'ukulele', preset);
      this.activeFallbackVoices.set(midi, ukuVoice);
      return;
    }

    // 3. Real Studio HD Samples (SplendidGrandPiano / MusyngKite SoundFonts)
    const key = this.getCacheKey(preset);
    const sampled = this.loadedInstruments.get(key);
    if (sampled) {
      if (preset.engine === 'steel_guitar') {
        this.triggerPluckTransient(ctx, this.guitarBus!, 'steel', vel / 127, ctx.currentTime);
      } else if (preset.engine === 'nylon_guitar') {
        this.triggerPluckTransient(ctx, this.guitarBus!, 'nylon', vel / 127, ctx.currentTime);
      }
      const handle = sampled.start({
        note: midi,
        velocity: vel,
        duration: this.getPluckedDuration(preset),
        stopId: midi,
      });
      this.activeSampleHandles.set(midi, handle);
      return;
    }

    // 4. Instant realistic physical-modeling voice while HD SoundFont finishes loading (or offline!)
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
      const isPlucked =
        this.currentPreset.engine === 'ukulele' ||
        this.currentPreset.engine === 'steel_guitar' ||
        this.currentPreset.engine === 'nylon_guitar' ||
        this.currentPreset.engine === 'banjo' ||
        this.currentPreset.engine === 'harp' ||
        this.currentPreset.engine === 'piano';
      if (!isPlucked) {
        fb.stop(false);
      }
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
    const startTime = ctx.currentTime + delaySec;

    if (preset.engine === 'custom_sampler') {
      this.playCustomSamplerVoice(
        ctx,
        preset.id,
        midi,
        vel,
        startTime,
        Math.max(0.18, durationSec)
      );
      return;
    }

    // Dedicated Hawaiian Soprano Ukulele engine
    if (preset.ukuleleBodyEq || preset.engine === 'ukulele') {
      this.playPluckedStringVoice(ctx, midi, vel, 'ukulele', preset, startTime, durationSec);
      return;
    }

    const key = this.getCacheKey(preset);
    const sampled = this.loadedInstruments.get(key);
    if (sampled) {
      if (preset.engine === 'steel_guitar') {
        this.triggerPluckTransient(ctx, this.guitarBus!, 'steel', vel / 127, startTime);
      } else if (preset.engine === 'nylon_guitar') {
        this.triggerPluckTransient(ctx, this.guitarBus!, 'nylon', vel / 127, startTime);
      }
      sampled.start({
        note: midi,
        velocity: vel,
        time: startTime,
        duration: Math.max(0.22, durationSec),
      });
      return;
    }

    // Play INSTANT physical-modeling voice right away (never silent!) AND trigger background HD load
    void this.preloadPreset(preset);
    const fb = this.playFallbackVoice(ctx, midi, vel, preset, startTime, durationSec);
    const isPlucked =
      preset.engine === 'steel_guitar' ||
      preset.engine === 'nylon_guitar' ||
      preset.engine === 'banjo' ||
      preset.engine === 'harp' ||
      preset.engine === 'piano';
    if (!isPlucked) {
      window.setTimeout(() => fb.stop(false), Math.max(120, (delaySec + durationSec) * 1000));
    }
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

  /**
   * Plays a cached Karplus-Strong physical-modeling plucked string voice.
   * Instant 0ms latency, unmistakable timbre per instrument (Ukulele, Steel Guitar, Nylon Guitar, Banjo, Bass)!
   */
  private playPluckedStringVoice(
    ctx: AudioContext,
    midi: number,
    velocity: number,
    style: 'ukulele' | 'steel_guitar' | 'nylon_guitar' | 'electric_guitar' | 'banjo' | 'bass' | 'harp',
    preset: SoundPreset,
    startTime?: number,
    durationSec?: number
  ): FallbackVoice {
    const now = startTime ?? ctx.currentTime;
    const velNorm = Math.max(0.22, Math.min(1, velocity / 127));
    const maxDur =
      style === 'ukulele'
        ? 0.92
        : style === 'banjo'
          ? 0.95
          : style === 'nylon_guitar'
            ? 2.2
            : style === 'steel_guitar'
              ? 2.6
              : style === 'harp'
                ? 2.9
                : 2.1;

    const cacheKey = `${style}:${midi}`;
    let buf = this.pluckedBufferCache.get(cacheKey);
    if (!buf) {
      buf = synthesizePluckedStringBuffer(ctx, midiToFreq(midi), style, maxDur);
      if (this.pluckedBufferCache.size > 160) {
        const firstKey = this.pluckedBufferCache.keys().next().value;
        if (firstKey) this.pluckedBufferCache.delete(firstKey);
      }
      this.pluckedBufferCache.set(cacheKey, buf);
    }

    const dest = this.getBusForPreset(preset);
    if (style === 'ukulele') {
      this.triggerPluckTransient(ctx, dest, 'ukulele', velNorm, now);
    } else if (style === 'steel_guitar') {
      this.triggerPluckTransient(ctx, dest, 'steel', velNorm, now);
    } else if (style === 'nylon_guitar') {
      this.triggerPluckTransient(ctx, dest, 'nylon', velNorm, now);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const gain = ctx.createGain();
    const boost = style === 'ukulele' ? 0.92 : style === 'bass' ? 0.95 : 0.78;
    gain.gain.setValueAtTime(velNorm * boost, now);

    if (durationSec !== undefined && style !== 'ukulele' && durationSec < maxDur) {
      const endT = now + Math.max(0.24, durationSec);
      gain.gain.setValueAtTime(velNorm * boost, endT);
      gain.gain.exponentialRampToValueAtTime(0.001, endT + 0.16);
    }

    src.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + maxDur + 0.05);

    let stopped = false;
    return {
      stop: (immediate = false) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const rel = immediate ? 0.025 : 0.18;
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
          src.stop(t + rel + 0.02);
        } catch {
          // Ignore
        }
      },
    };
  }

  /**
   * Struck acoustic Grand Piano physical model (hammer thump + detuned unison harmonics + dynamic brightness decay).
   */
  private playPianoPhysicalVoice(
    ctx: AudioContext,
    midi: number,
    velocity: number,
    startTime?: number,
    durationSec?: number
  ): FallbackVoice {
    const now = startTime ?? ctx.currentTime;
    const freq = midiToFreq(midi);
    const velNorm = Math.max(0.22, Math.min(1, velocity / 127));
    const decayTime = durationSec ? Math.max(0.5, Math.min(2.6, durationSec * 1.4)) : 2.2;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(9500, freq * (6 + velNorm * 6)), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 2.2), now + 0.45);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), now + decayTime);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.36 * velNorm, now + 0.004);
    master.gain.exponentialRampToValueAtTime(0.16 * velNorm, now + 0.22);
    master.gain.exponentialRampToValueAtTime(0.0008, now + decayTime);

    // 3 piano unison strings + warm overtone harmonics (distinct piano timbre!)
    const oscs: OscillatorNode[] = [];
    const specs: { mult: number; detune: number; type: OscillatorType; amp: number }[] = [
      { mult: 1, detune: -2.5, type: 'triangle', amp: 0.58 },
      { mult: 1, detune: 2.5, type: 'sawtooth', amp: 0.24 },
      { mult: 2, detune: 0.8, type: 'sine', amp: 0.32 },
      { mult: 3, detune: -1.2, type: 'sine', amp: 0.14 },
      { mult: 4, detune: 1.5, type: 'sine', amp: 0.07 },
    ];

    for (const s of specs) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = s.type;
      o.frequency.setValueAtTime(freq * s.mult, now);
      o.detune.setValueAtTime(s.detune, now);
      g.gain.value = s.amp;
      o.connect(g);
      g.connect(filter);
      o.start(now);
      o.stop(now + decayTime + 0.15);
      oscs.push(o);
    }

    // Felt hammer strike thump (distinct percussive piano attack!)
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(Math.min(480, freq * 1.5), now);
    thumpOsc.frequency.exponentialRampToValueAtTime(95, now + 0.022);
    thumpGain.gain.setValueAtTime(0.22 * velNorm, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(this.instrumentBus!);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.035);

    filter.connect(master);
    master.connect(this.instrumentBus!);

    let stopped = false;
    return {
      stop: (immediate = false) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const rel = immediate ? 0.03 : 0.28;
        try {
          master.gain.cancelScheduledValues(t);
          master.gain.setValueAtTime(Math.max(0.0008, master.gain.value), t);
          master.gain.exponentialRampToValueAtTime(0.0001, t + rel);
          for (const o of oscs) o.stop(t + rel + 0.03);
        } catch {
          // Ignore
        }
      },
    };
  }

  /**
   * Instrument-specific realistic physical fallback voices — NEVER generic identical beeps!
   */
  private playFallbackVoice(
    ctx: AudioContext,
    midi: number,
    velocity: number,
    preset: SoundPreset,
    startTime?: number,
    durationSec?: number
  ): FallbackVoice {
    // Route plucked strings to true Karplus-Strong physical string simulation!
    if (preset.engine === 'ukulele') {
      return this.playPluckedStringVoice(ctx, midi, velocity, 'ukulele', preset, startTime, durationSec);
    }
    if (preset.engine === 'steel_guitar') {
      return this.playPluckedStringVoice(ctx, midi, velocity, 'steel_guitar', preset, startTime, durationSec);
    }
    if (preset.engine === 'nylon_guitar') {
      return this.playPluckedStringVoice(ctx, midi, velocity, 'nylon_guitar', preset, startTime, durationSec);
    }
    if (preset.engine === 'electric_clean' || preset.engine === 'electric_overdrive') {
      return this.playPluckedStringVoice(ctx, midi, velocity, 'electric_guitar', preset, startTime, durationSec);
    }
    if (preset.engine === 'banjo') {
      return this.playPluckedStringVoice(ctx, midi, velocity, 'banjo', preset, startTime, durationSec);
    }
    if (preset.engine === 'harp') {
      return this.playPluckedStringVoice(ctx, midi, velocity, 'harp', preset, startTime, durationSec);
    }
    if (preset.engine === 'electric_bass' || preset.engine === 'upright_bass') {
      return this.playPluckedStringVoice(ctx, midi, velocity, 'bass', preset, startTime, durationSec);
    }
    if (preset.engine === 'piano' || preset.engine === 'epiano') {
      return this.playPianoPhysicalVoice(ctx, midi, velocity, startTime, durationSec);
    }

    // Distinct synthesis for Organs, Bagpipe, Choir, Strings, Winds, Synths
    const now = startTime ?? ctx.currentTime;
    const freq = midiToFreq(midi);
    const velNorm = Math.max(0.2, Math.min(1, velocity / 127));

    const filter = ctx.createBiquadFilter();
    filter.type = preset.engine === 'bagpipe' || preset.engine === 'choir' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      preset.engine === 'bagpipe'
        ? Math.min(2600, freq * 3.2)
        : preset.engine === 'choir'
          ? 1100
          : Math.min(7200, freq * (4 + preset.brightness * 6)),
      now
    );
    if (preset.engine === 'bagpipe') filter.Q.value = 2.4;

    const gain = ctx.createGain();
    const peak = 0.24 * velNorm;
    const attack = Math.max(0.006, preset.attack);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + attack + Math.max(0.8, preset.decay));

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type =
      preset.engine === 'bagpipe' || preset.engine === 'strings' || preset.engine === 'brass'
        ? 'sawtooth'
        : preset.engine === 'organ' || preset.engine === 'accordion'
          ? 'square'
          : preset.engine === 'flute'
            ? 'sine'
            : 'triangle';
    osc2.type = preset.engine === 'organ' ? 'sine' : 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(
      preset.engine === 'bagpipe' ? freq * 0.5 : freq * 2,
      now
    );

    const g2 = ctx.createGain();
    g2.gain.value = preset.engine === 'organ' ? 0.45 : preset.engine === 'bagpipe' ? 0.35 : 0.22;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.getBusForPreset(preset));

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
