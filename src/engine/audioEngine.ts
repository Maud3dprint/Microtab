import type { SoundPreset } from '../types/music';
import { getSoundPreset } from '../data/instruments';

interface ActiveVoice {
  stop: (immediate?: boolean) => void;
  setPitchBend: (semitones: number) => void;
  setModulation: (depth: number) => void;
  midi: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeVoices = new Map<number, ActiveVoice>();
  private sustainedNotes = new Set<number>();
  private holdEnabled = false;
  private currentPreset: SoundPreset = getSoundPreset('grand_piano');
  private pitchBendSemitones = 0;
  private modDepth = 0;
  private masterVolume = 0.82;
  private reverbMix = 0.24;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 1 - this.reverbMix * 0.35;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = this.reverbMix;

      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createImpulseResponse(this.ctx, 1.9, 2.8);

      this.dryGain.connect(this.compressor);
      this.wetGain.connect(this.convolver);
      this.convolver.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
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
        // Soft lowpass damping for realistic wooden studio room
        prev = prev * 0.65 + white * 0.35;
        data[i] = prev * env * 0.55;
      }
    }
    return impulse;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.15);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.015));
    }
    return buf;
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const k = amount;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  public setPreset(presetId: string): void {
    this.currentPreset = getSoundPreset(presetId);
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
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.3, this.ctx.currentTime, 0.02);
    }
  }

  public setHold(enabled: boolean): void {
    this.holdEnabled = enabled;
    if (!enabled) {
      for (const midi of this.sustainedNotes) {
        this.stopVoiceNow(midi);
      }
      this.sustainedNotes.clear();
    }
  }

  public setPitchBend(semitones: number): void {
    this.pitchBendSemitones = semitones;
    for (const voice of this.activeVoices.values()) {
      voice.setPitchBend(semitones);
    }
  }

  public setModulation(depth: number): void {
    this.modDepth = Math.max(0, Math.min(1, depth));
    for (const voice of this.activeVoices.values()) {
      voice.setModulation(this.modDepth);
    }
  }

  public noteOn(midi: number, velocity = 96, presetOverride?: SoundPreset): void {
    const ctx = this.ensureContext();
    const preset = presetOverride ?? this.currentPreset;

    // Retrigger cleanly if already active
    if (this.activeVoices.has(midi)) {
      this.stopVoiceNow(midi, true);
    }
    this.sustainedNotes.delete(midi);

    const voice = this.buildVoice(ctx, midi, velocity, preset);
    this.activeVoices.set(midi, voice);
  }

  public noteOff(midi: number): void {
    if (this.holdEnabled) {
      this.sustainedNotes.add(midi);
      return;
    }
    this.stopVoiceNow(midi);
  }

  public stopAll(): void {
    for (const voice of this.activeVoices.values()) {
      voice.stop(true);
    }
    this.activeVoices.clear();
    this.sustainedNotes.clear();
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
    const startAt = ctx.currentTime + delaySec;
    const voice = this.buildVoice(ctx, midi, velocity, preset, startAt);
    window.setTimeout(() => {
      voice.stop(false);
    }, Math.max(40, (delaySec + durationSec) * 1000));
  }

  public playMetronomeClick(isAccent: boolean): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 1480 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(isAccent ? 620 : 440, now + 0.032);

    gain.gain.setValueAtTime(isAccent ? 0.34 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  private stopVoiceNow(midi: number, immediate = false): void {
    const voice = this.activeVoices.get(midi);
    if (voice) {
      voice.stop(immediate);
      this.activeVoices.delete(midi);
    }
  }

  private buildVoice(
    ctx: AudioContext,
    midi: number,
    velocity: number,
    preset: SoundPreset,
    startTime?: number
  ): ActiveVoice {
    const now = startTime ?? ctx.currentTime;
    const velNorm = Math.max(0.18, Math.min(1, velocity / 127));
    const baseFreq = midiToFreq(midi);

    const voiceGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';

    const oscs: OscillatorNode[] = [];
    const baseFreqMultipliers: number[] = [];

    // Vibrato LFO controlled by Mod strip
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = preset.engine === 'strings' || preset.engine === 'flute' ? 5.2 : 5.8;
    lfoGain.gain.value = this.modDepth * 28; // cents
    lfo.connect(lfoGain);
    lfo.start(now);

    const addOsc = (type: OscillatorType, mult: number, gainLevel: number, detuneCents = 0) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(baseFreq * mult * Math.pow(2, this.pitchBendSemitones / 12), now);
      osc.detune.setValueAtTime(detuneCents, now);
      lfoGain.connect(osc.detune);
      g.gain.value = gainLevel;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscs.push(osc);
      baseFreqMultipliers.push(mult);
      return { osc, g };
    };

    const addTransientNoise = (level: number, bandpassHz: number) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = bandpassHz;
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(level * velNorm, now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.04);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(filter);
      src.start(now);
    };

    let outputNode: AudioNode = filter;
    let releaseTime = 0.22;
    let peakGain = 0.28 * velNorm;

    switch (preset.engine) {
      case 'piano': {
        addOsc('triangle', 1, 0.72, -1.5);
        addOsc('sawtooth', 1, 0.16, 1.5);
        addOsc('sine', 2, 0.28, 0.5);
        addOsc('sine', 3, 0.12, 1.2);
        addTransientNoise(0.22, 2200);
        filter.frequency.setValueAtTime(Math.min(11000, baseFreq * (5 + velNorm * 9)), now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(420, baseFreq * 2.1), now + 1.8);
        filter.Q.value = 0.8;
        releaseTime = 0.32;
        break;
      }
      case 'epiano': {
        addOsc('sine', 1, 0.78, 0);
        addOsc('triangle', 2, 0.22, 2);
        const tine = addOsc('sine', 7, 0.14 * velNorm, 0);
        tine.g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        filter.frequency.setValueAtTime(Math.min(7500, baseFreq * 7), now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(500, baseFreq * 2.5), now + 1.4);
        releaseTime = 0.35;
        break;
      }
      case 'harpsichord': {
        addOsc('sawtooth', 1, 0.55, 0);
        addOsc('sawtooth', 2, 0.32, 3);
        addTransientNoise(0.3, 4200);
        filter.frequency.setValueAtTime(9500, now);
        filter.frequency.exponentialRampToValueAtTime(1600, now + 0.9);
        releaseTime = 0.12;
        peakGain = 0.22 * velNorm;
        break;
      }
      case 'organ': {
        addOsc('sine', 0.5, 0.35, 0);
        addOsc('sine', 1, 0.6, 0);
        addOsc('sine', 2, 0.38, 1);
        addOsc('sine', 3, 0.2, 2);
        addOsc('sine', 4, 0.15, -1);
        filter.frequency.setValueAtTime(4200, now);
        releaseTime = 0.08;
        peakGain = 0.22 * velNorm;
        break;
      }
      case 'celesta': {
        addOsc('sine', 1, 0.7, 0);
        addOsc('sine', 2.756, 0.2, 0);
        addOsc('sine', 5.4, 0.08, 0);
        filter.frequency.setValueAtTime(9000, now);
        releaseTime = 0.55;
        break;
      }
      case 'nylon_guitar': {
        addOsc('triangle', 1, 0.75, 0);
        addOsc('sawtooth', 1, 0.22, 1);
        addOsc('sine', 2, 0.18, 0);
        addTransientNoise(0.32, 1600);
        filter.frequency.setValueAtTime(Math.min(6200, baseFreq * 8.5), now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(380, baseFreq * 1.9), now + 0.95);
        filter.Q.value = 1.1;
        releaseTime = 0.26;
        break;
      }
      case 'steel_guitar': {
        addOsc('sawtooth', 1, 0.44, -2);
        addOsc('triangle', 1, 0.52, 2);
        addOsc('sine', 2, 0.24, 0);
        addOsc('sine', 3, 0.14, 1);
        addTransientNoise(0.45, 3400);
        filter.frequency.setValueAtTime(Math.min(10500, baseFreq * 13), now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(520, baseFreq * 2.4), now + 1.2);
        filter.Q.value = 1.2;
        releaseTime = 0.3;
        break;
      }
      case 'electric_clean': {
        addOsc('triangle', 1, 0.65, 0);
        addOsc('sawtooth', 1, 0.28, 3);
        addOsc('sine', 2, 0.2, -2);
        addTransientNoise(0.28, 2800);
        filter.frequency.setValueAtTime(Math.min(7200, baseFreq * 9), now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(600, baseFreq * 2.8), now + 1.5);
        releaseTime = 0.24;
        break;
      }
      case 'electric_overdrive': {
        addOsc('sawtooth', 1, 0.62, -4);
        addOsc('square', 1, 0.24, 4);
        addOsc('triangle', 2, 0.18, 0);
        addTransientNoise(0.35, 3100);
        filter.frequency.setValueAtTime(4200, now);
        filter.frequency.exponentialRampToValueAtTime(1650, now + 1.4);
        filter.Q.value = 1.8;
        const shaper = ctx.createWaveShaper();
        shaper.curve = this.makeDistortionCurve(32);
        shaper.oversample = '2x';
        const cab = ctx.createBiquadFilter();
        cab.type = 'lowpass';
        cab.frequency.value = 3400;
        filter.connect(shaper);
        shaper.connect(cab);
        outputNode = cab;
        peakGain = 0.21 * velNorm;
        releaseTime = 0.2;
        break;
      }
      case 'ukulele': {
        addOsc('triangle', 1, 0.78, 0);
        addOsc('sine', 2, 0.3, 1);
        addOsc('sawtooth', 1, 0.14, 0);
        addTransientNoise(0.42, 2600);
        // Body resonance peak around 520Hz
        filter.frequency.setValueAtTime(Math.min(7500, baseFreq * 7.5), now);
        filter.frequency.exponentialRampToValueAtTime(Math.max(580, baseFreq * 2.1), now + 0.65);
        filter.Q.value = 1.4;
        releaseTime = 0.18;
        break;
      }
      case 'harp': {
        addOsc('sine', 1, 0.74, 0);
        addOsc('triangle', 2, 0.24, 1.5);
        addOsc('sine', 3, 0.12, -1);
        addTransientNoise(0.24, 2900);
        filter.frequency.setValueAtTime(8400, now);
        filter.frequency.exponentialRampToValueAtTime(1100, now + 1.8);
        releaseTime = 0.65;
        break;
      }
      case 'banjo': {
        addOsc('sawtooth', 1, 0.56, 0);
        addOsc('square', 2, 0.18, 2);
        addTransientNoise(0.55, 3900);
        filter.frequency.setValueAtTime(9200, now);
        filter.frequency.exponentialRampToValueAtTime(1400, now + 0.45);
        filter.Q.value = 2.4;
        releaseTime = 0.12;
        peakGain = 0.22 * velNorm;
        break;
      }
      case 'electric_bass': {
        addOsc('triangle', 1, 0.78, 0);
        addOsc('sawtooth', 1, 0.26, 0);
        addOsc('sine', 0.5, 0.2, 0);
        addTransientNoise(0.2, 950);
        filter.frequency.setValueAtTime(1600, now);
        filter.frequency.exponentialRampToValueAtTime(340, now + 0.85);
        releaseTime = 0.18;
        peakGain = 0.34 * velNorm;
        break;
      }
      case 'upright_bass': {
        addOsc('sine', 1, 0.85, 0);
        addOsc('triangle', 1, 0.3, 1);
        addTransientNoise(0.28, 650);
        filter.frequency.setValueAtTime(920, now);
        filter.frequency.exponentialRampToValueAtTime(220, now + 0.55);
        releaseTime = 0.22;
        peakGain = 0.36 * velNorm;
        break;
      }
      case 'synth_pad': {
        const det = preset.detune ?? 11;
        addOsc('sawtooth', 1, 0.38, -det);
        addOsc('sawtooth', 1, 0.38, det);
        addOsc('triangle', 0.5, 0.3, 0);
        filter.frequency.setValueAtTime(900, now);
        filter.frequency.linearRampToValueAtTime(2600, now + 0.6);
        filter.Q.value = 1.6;
        releaseTime = 0.7;
        peakGain = 0.22 * velNorm;
        break;
      }
      case 'synth_lead': {
        const det = preset.detune ?? 7;
        addOsc('sawtooth', 1, 0.5, -det);
        addOsc('square', 1, 0.32, det);
        filter.frequency.setValueAtTime(4800, now);
        filter.frequency.exponentialRampToValueAtTime(1800, now + 0.5);
        filter.Q.value = 3.2;
        releaseTime = 0.18;
        peakGain = 0.2 * velNorm;
        break;
      }
      case 'synth_pluck': {
        addOsc('sawtooth', 1, 0.52, -4);
        addOsc('triangle', 2, 0.3, 4);
        filter.frequency.setValueAtTime(6800, now);
        filter.frequency.exponentialRampToValueAtTime(480, now + 0.32);
        filter.Q.value = 2.1;
        releaseTime = 0.16;
        break;
      }
      case 'fm_bell': {
        const carrier = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        carrier.type = 'sine';
        mod.type = 'sine';
        carrier.frequency.setValueAtTime(baseFreq * Math.pow(2, this.pitchBendSemitones / 12), now);
        mod.frequency.setValueAtTime(baseFreq * 3.5, now);
        modGain.gain.setValueAtTime(baseFreq * 2.2 * velNorm, now);
        modGain.gain.exponentialRampToValueAtTime(1, now + 1.2);
        mod.connect(modGain);
        modGain.connect(carrier.frequency);
        lfoGain.connect(carrier.detune);
        carrier.connect(filter);
        carrier.start(now);
        mod.start(now);
        oscs.push(carrier, mod);
        baseFreqMultipliers.push(1, 3.5);
        filter.frequency.setValueAtTime(9500, now);
        releaseTime = 0.65;
        break;
      }
      case 'strings': {
        const det = preset.detune ?? 9;
        addOsc('sawtooth', 1, 0.36, -det);
        addOsc('sawtooth', 1, 0.36, det);
        addOsc('triangle', 2, 0.16, 4);
        filter.frequency.setValueAtTime(2800, now);
        filter.Q.value = 0.7;
        releaseTime = 0.55;
        peakGain = 0.21 * velNorm;
        break;
      }
      case 'flute': {
        addOsc('sine', 1, 0.76, 0);
        addOsc('triangle', 2, 0.14, 0);
        addTransientNoise(0.25, 2400);
        filter.frequency.setValueAtTime(3400, now);
        releaseTime = 0.18;
        peakGain = 0.24 * velNorm;
        break;
      }
      case 'brass': {
        addOsc('sawtooth', 1, 0.55, -3);
        addOsc('sawtooth', 1, 0.35, 3);
        filter.frequency.setValueAtTime(650, now);
        filter.frequency.exponentialRampToValueAtTime(3600, now + 0.11);
        filter.Q.value = 1.6;
        releaseTime = 0.16;
        peakGain = 0.22 * velNorm;
        break;
      }
      case 'accordion': {
        const det = preset.detune ?? 14;
        addOsc('sawtooth', 1, 0.4, -det);
        addOsc('sawtooth', 1, 0.4, det);
        addOsc('square', 2, 0.14, 0);
        filter.frequency.setValueAtTime(3800, now);
        releaseTime = 0.14;
        peakGain = 0.2 * velNorm;
        break;
      }
    }

    outputNode.connect(voiceGain);
    voiceGain.connect(this.dryGain!);
    voiceGain.connect(this.wetGain!);

    // Envelope
    const attack = Math.max(0.002, preset.attack);
    const decay = Math.max(0.4, preset.decay);
    const isSustainedType =
      preset.engine === 'organ' ||
      preset.engine === 'synth_pad' ||
      preset.engine === 'strings' ||
      preset.engine === 'flute' ||
      preset.engine === 'brass' ||
      preset.engine === 'accordion' ||
      preset.engine === 'synth_lead';

    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(peakGain, now + attack);
    if (isSustainedType) {
      voiceGain.gain.setTargetAtTime(peakGain * 0.72, now + attack, 0.25);
    } else {
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + attack + decay);
    }

    let stopped = false;

    const stop = (immediate = false) => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const rel = immediate ? 0.025 : releaseTime;
      try {
        voiceGain.gain.cancelScheduledValues(t);
        voiceGain.gain.setValueAtTime(Math.max(0.0008, voiceGain.gain.value), t);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        for (const osc of oscs) {
          osc.stop(t + rel + 0.03);
        }
        lfo.stop(t + rel + 0.03);
      } catch {
        // Ignore already-stopped nodes
      }
    };

    const setPitchBend = (semitones: number) => {
      const t = ctx.currentTime;
      const ratio = Math.pow(2, semitones / 12);
      oscs.forEach((osc, idx) => {
        const mult = baseFreqMultipliers[idx] ?? 1;
        osc.frequency.setTargetAtTime(baseFreq * mult * ratio, t, 0.012);
      });
    };

    const setModulation = (depth: number) => {
      lfoGain.gain.setTargetAtTime(depth * 30, ctx.currentTime, 0.02);
    };

    // Auto-cleanup for non-sustained plucked instruments after decay
    if (!isSustainedType) {
      window.setTimeout(() => {
        if (!stopped && !this.holdEnabled) {
          stop(false);
          if (this.activeVoices.get(midi) === voiceObj) {
            this.activeVoices.delete(midi);
          }
        }
      }, (attack + decay + 0.2) * 1000);
    }

    const voiceObj: ActiveVoice = { stop, setPitchBend, setModulation, midi };
    return voiceObj;
  }
}

export const audioEngine = new StudioAudioEngine();
