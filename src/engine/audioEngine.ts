import { CacheStorage, Soundfont, SplendidGrandPiano, type NoteHandle, type Smplr } from 'smplr';
import type { SoundPreset } from '../types/music';
import { getSoundPreset } from '../data/instruments';

interface FallbackVoice {
  stop: (immediate?: boolean) => void;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type LoadingListener = (isLoading: boolean, presetName?: string) => void;

/**
 * High-fidelity studio audio engine powered by real recorded instrument samples
 * (smplr SplendidGrandPiano + FluidR3_GM SoundFonts cached locally via CacheStorage),
 * with a tailored mahogany Ukulele body EQ chain and instant offline synth fallback.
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
  private storage: ReturnType<typeof CacheStorage> | null = null;

  private loadedInstruments = new Map<string, Smplr>();
  private loadingPromises = new Map<string, Promise<Smplr | null>>();
  private activeSampleHandles = new Map<number, NoteHandle>();
  private activeFallbackVoices = new Map<number, FallbackVoice>();

  private currentPreset: SoundPreset = getSoundPreset('grand_piano');
  private masterVolume = 0.86;
  private reverbMix = 0.22;
  private loadingListeners = new Set<LoadingListener>();
  private loadingCount = 0;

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

      // Standard studio instrument bus
      this.instrumentBus = this.ctx.createGain();
      this.instrumentBus.gain.value = 1.15;
      this.instrumentBus.connect(this.dryGain);
      this.instrumentBus.connect(this.wetGain);

      // Tailored Hawaiian Mahogany Ukulele acoustic body filter chain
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
   * Loads and caches a real studio SoundFont / SplendidGrandPiano instrument in memory & CacheStorage.
   */
  public preloadPreset(presetOrId: SoundPreset | string): Promise<Smplr | null> {
    const preset = typeof presetOrId === 'string' ? getSoundPreset(presetOrId) : presetOrId;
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
        // Offline or network blocked -> graceful fallback to built-in synth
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

  public setPreset(presetId: string): void {
    this.currentPreset = getSoundPreset(presetId);
    // Warm up real studio samples in background as soon as the user selects a sound
    if (this.ctx) {
      void this.preloadPreset(this.currentPreset);
    }
  }

  public setVolume(val: number): void {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setReverb(val: number): void {
    this.reverbMix = Math.max(0, Math.min(0.85, val));
    if (this.wetGain && this.dryGain && this.ctx) {
      this.wetGain.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.02);
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.25, this.ctx.currentTime, 0.02);
    }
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
    const key = this.getCacheKey(preset);
    const vel = Math.max(20, Math.min(127, Math.round(velocity)));

    // Cleanly retrigger if same note was sounding
    this.noteOff(midi);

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

    // Trigger background download of the real studio sample bank while playing instant fallback
    void this.preloadPreset(preset);
    const fallback = this.playFallbackVoice(ctx, midi, vel, preset);
    this.activeFallbackVoices.set(midi, fallback);
  }

  public noteOff(midi: number): void {
    const handle = this.activeSampleHandles.get(midi);
    if (handle) {
      // Let naturally plucked instruments ring out slightly while stopping bowed/sustained instruments cleanly
      const isSustained =
        this.currentPreset.engine === 'strings' ||
        this.currentPreset.engine === 'organ' ||
        this.currentPreset.engine === 'flute' ||
        this.currentPreset.engine === 'brass' ||
        this.currentPreset.engine === 'accordion' ||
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
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    const preset = presetOverride ?? this.currentPreset;
    const key = this.getCacheKey(preset);
    const vel = Math.max(20, Math.min(127, Math.round(velocity)));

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

    // Load real samples and play immediately once ready (or fallback if offline)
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

  /**
   * Warm acoustic fallback used only for the first ~0.5s while a new SoundFont caches,
   * or if the tablet has zero internet connectivity before caching.
   */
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
    osc1.type = 'triangle';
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
