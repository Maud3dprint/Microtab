import type {
  ChordModeType,
  CustomSamplerInstrument,
  DrumLaneId,
  DrumPattern,
  DrumSettings,
  NoteDurationValue,
  SongProject,
  SoundCategory,
  SoundPreset,
  TargetInstrument,
} from '../types/music';

export const TRACK_COLORS = [
  '#F59E0B', // Warm Amber
  '#0EA5E9', // Sky Blue
  '#8B5CF6', // Vivid Violet
  '#10B981', // Emerald
  '#EC4899', // Rose Pink
  '#EF4444', // Coral Red
];

/**
 * Intuitive Boomwhacker / Do-Ré-Mi color palette so every piano key matches its tablature note color!
 */
export interface NoteColorInfo {
  pitchClass: number;
  frName: string;
  enName: string;
  hex: string;
  softBg: string;
  darkText: string;
}

const PITCH_CLASS_COLORS: NoteColorInfo[] = [
  { pitchClass: 0, frName: 'Do', enName: 'C', hex: '#EF4444', softBg: '#FEE2E2', darkText: '#991B1B' },
  { pitchClass: 1, frName: 'Do#', enName: 'C#', hex: '#DC2626', softBg: '#FEE2E2', darkText: '#991B1B' },
  { pitchClass: 2, frName: 'Ré', enName: 'D', hex: '#F97316', softBg: '#FFEDD5', darkText: '#9A3412' },
  { pitchClass: 3, frName: 'Ré#', enName: 'D#', hex: '#EA580C', softBg: '#FFEDD5', darkText: '#9A3412' },
  { pitchClass: 4, frName: 'Mi', enName: 'E', hex: '#EAB308', softBg: '#FEF9C3', darkText: '#854D0E' },
  { pitchClass: 5, frName: 'Fa', enName: 'F', hex: '#10B981', softBg: '#D1FAE5', darkText: '#065F46' },
  { pitchClass: 6, frName: 'Fa#', enName: 'F#', hex: '#059669', softBg: '#D1FAE5', darkText: '#065F46' },
  { pitchClass: 7, frName: 'Sol', enName: 'G', hex: '#06B6D4', softBg: '#CFFAFE', darkText: '#155E75' },
  { pitchClass: 8, frName: 'Sol#', enName: 'G#', hex: '#0891B2', softBg: '#CFFAFE', darkText: '#155E75' },
  { pitchClass: 9, frName: 'La', enName: 'A', hex: '#3B82F6', softBg: '#DBEAFE', darkText: '#1E40AF' },
  { pitchClass: 10, frName: 'La#', enName: 'A#', hex: '#2563EB', softBg: '#DBEAFE', darkText: '#1E40AF' },
  { pitchClass: 11, frName: 'Si', enName: 'B', hex: '#8B5CF6', softBg: '#EDE9FE', darkText: '#5B21B6' },
];

export function getNoteColorInfo(midi: number): NoteColorInfo {
  const pc = ((midi % 12) + 12) % 12;
  return PITCH_CLASS_COLORS[pc];
}

export function buildCustomSamplerPreset(sampler: CustomSamplerInstrument): SoundPreset {
  return {
    id: `custom:${sampler.id}`,
    name: `🎙 ${sampler.name}`,
    category: 'vocals',
    categoryLabel: 'Mon Micro (Sampleur)',
    engine: 'custom_sampler',
    soundfontName: 'choir_aahs',
    gmProgram: 52,
    description: 'Son enregistré avec votre micro, jouable sur toutes les touches du clavier',
    brightness: 0.7,
    decay: Math.max(0.8, sampler.durationSec),
    attack: 0.015,
  };
}

export const SOUND_CATEGORIES: { id: SoundCategory; label: string }[] = [
  { id: 'pianos', label: 'Pianos & Orgues' },
  { id: 'guitars', label: 'Guitares' },
  { id: 'ukulele_strings', label: 'Ukulélé & Cordes' },
  { id: 'orchestra', label: 'Orchestre & Vents' },
  { id: 'vocals', label: 'Voix & Chœurs' },
  { id: 'synths', label: 'Synthétiseurs' },
];

export const SOUND_PRESETS: SoundPreset[] = [
  // Pianos & Orgues
  {
    id: 'grand_piano',
    name: 'Piano à Queue',
    category: 'pianos',
    categoryLabel: 'Pianos & Orgues',
    engine: 'piano',
    soundfontName: 'acoustic_grand_piano',
    useSplendidPiano: true,
    gmProgram: 0,
    description: 'Vrai piano de concert Steinway enregistré en studio',
    brightness: 0.72,
    decay: 2.6,
    attack: 0.006,
  },
  {
    id: 'rhodes_ep',
    name: 'Piano Électrique Rhodes',
    category: 'pianos',
    categoryLabel: 'Pianos & Orgues',
    engine: 'epiano',
    soundfontName: 'electric_piano_1',
    gmProgram: 4,
    description: 'Véritable piano électrique chaleureux et cristallin',
    brightness: 0.58,
    decay: 2.2,
    attack: 0.008,
  },
  {
    id: 'church_organ',
    name: 'Orgue de Cathédrale',
    category: 'pianos',
    categoryLabel: 'Pianos & Orgues',
    engine: 'organ',
    soundfontName: 'church_organ',
    gmProgram: 19,
    description: 'Grand orgue à tuyaux majestueux et profond',
    brightness: 0.7,
    decay: 3.6,
    attack: 0.03,
  },
  {
    id: 'hammond_organ',
    name: 'Orgue Hammond',
    category: 'pianos',
    categoryLabel: 'Pianos & Orgues',
    engine: 'organ',
    soundfontName: 'drawbar_organ',
    gmProgram: 16,
    description: 'Orgue à tirettes jazz, gospel et soul soutenu',
    brightness: 0.65,
    decay: 3.5,
    attack: 0.015,
  },
  {
    id: 'rock_organ',
    name: 'Orgue Rock Vintage',
    category: 'pianos',
    categoryLabel: 'Pianos & Orgues',
    engine: 'organ',
    soundfontName: 'rock_organ',
    gmProgram: 18,
    description: 'Orgue électrique énergique et chaleureux pour le rock',
    brightness: 0.76,
    decay: 3.2,
    attack: 0.012,
  },
  {
    id: 'harpsichord',
    name: 'Clavecin Baroque',
    category: 'pianos',
    categoryLabel: 'Pianos & Orgues',
    engine: 'harpsichord',
    soundfontName: 'harpsichord',
    gmProgram: 6,
    description: 'Cordes pincées brillantes et incisives',
    brightness: 0.9,
    decay: 1.3,
    attack: 0.003,
  },
  {
    id: 'celesta',
    name: 'Célesta',
    category: 'pianos',
    categoryLabel: 'Pianos & Orgues',
    engine: 'celesta',
    soundfontName: 'celesta',
    gmProgram: 8,
    description: 'Son doux de clochettes et lames frappées',
    brightness: 0.85,
    decay: 1.9,
    attack: 0.004,
  },

  // Guitares
  {
    id: 'nylon_guitar',
    name: 'Guitare Classique Nylon',
    category: 'guitars',
    categoryLabel: 'Guitares',
    engine: 'nylon_guitar',
    soundfontName: 'acoustic_guitar_nylon',
    gmProgram: 24,
    description: 'Vraie guitare classique cordes nylon enregistrée',
    brightness: 0.55,
    decay: 2.0,
    attack: 0.005,
  },
  {
    id: 'steel_guitar',
    name: 'Guitare Folk Acoustique',
    category: 'guitars',
    categoryLabel: 'Guitares',
    engine: 'steel_guitar',
    soundfontName: 'acoustic_guitar_steel',
    gmProgram: 25,
    description: 'Vraie guitare folk cordes acier idéale en fingerstyle',
    brightness: 0.8,
    decay: 2.4,
    attack: 0.004,
  },
  {
    id: 'electric_clean',
    name: 'Guitare Électrique Clean',
    category: 'guitars',
    categoryLabel: 'Guitares',
    engine: 'electric_clean',
    soundfontName: 'electric_guitar_clean',
    gmProgram: 27,
    description: 'Son clair de guitare électrique jazz et pop',
    brightness: 0.7,
    decay: 2.3,
    attack: 0.005,
  },
  {
    id: 'electric_overdrive',
    name: 'Guitare Overdrive Rock',
    category: 'guitars',
    categoryLabel: 'Guitares',
    engine: 'electric_overdrive',
    soundfontName: 'overdriven_guitar',
    gmProgram: 29,
    description: 'Guitare électrique saturée rock avec sustain',
    brightness: 0.82,
    decay: 2.5,
    attack: 0.004,
  },

  // Ukulélé & Cordes
  {
    id: 'ukulele_soprano',
    name: 'Ukulélé Soprano',
    category: 'ukulele_strings',
    categoryLabel: 'Ukulélé & Cordes',
    engine: 'ukulele',
    soundfontName: 'acoustic_guitar_nylon',
    ukuleleBodyEq: true,
    gmProgram: 24,
    description: 'Cordes nylon boisées sculptées façon ukulélé hawaïen',
    brightness: 0.74,
    decay: 1.15,
    attack: 0.003,
  },
  {
    id: 'celtic_harp',
    name: 'Harpe Celtique',
    category: 'ukulele_strings',
    categoryLabel: 'Ukulélé & Cordes',
    engine: 'harp',
    soundfontName: 'orchestral_harp',
    gmProgram: 46,
    description: 'Vraie harpe de concert à longue résonance naturelle',
    brightness: 0.76,
    decay: 3.1,
    attack: 0.006,
  },
  {
    id: 'banjo',
    name: 'Banjo Country',
    category: 'ukulele_strings',
    categoryLabel: 'Ukulélé & Cordes',
    engine: 'banjo',
    soundfontName: 'banjo',
    gmProgram: 105,
    description: 'Vrai banjo 5 cordes percussif et brillant',
    brightness: 0.92,
    decay: 1.0,
    attack: 0.002,
  },
  {
    id: 'electric_bass',
    name: 'Basse Électrique',
    category: 'ukulele_strings',
    categoryLabel: 'Ukulélé & Cordes',
    engine: 'electric_bass',
    soundfontName: 'electric_bass_finger',
    gmProgram: 33,
    description: 'Vraie basse électrique jouée aux doigts',
    brightness: 0.45,
    decay: 1.9,
    attack: 0.006,
  },
  {
    id: 'upright_bass',
    name: 'Contrebasse Pizzicato',
    category: 'ukulele_strings',
    categoryLabel: 'Ukulélé & Cordes',
    engine: 'upright_bass',
    soundfontName: 'acoustic_bass',
    gmProgram: 32,
    description: 'Vraie contrebasse acoustique jazz profonde',
    brightness: 0.35,
    decay: 1.6,
    attack: 0.008,
  },

  // Orchestre & Vents
  {
    id: 'bagpipe',
    name: 'Cornemuse Écossaise',
    category: 'orchestra',
    categoryLabel: 'Orchestre & Vents',
    engine: 'bagpipe',
    soundfontName: 'bagpipe',
    gmProgram: 109,
    description: 'Véritable cornemuse celtique traditionnelle enregistrée',
    brightness: 0.78,
    decay: 3.4,
    attack: 0.04,
  },
  {
    id: 'violin_solo',
    name: 'Violon Solo',
    category: 'orchestra',
    categoryLabel: 'Orchestre & Vents',
    engine: 'strings',
    soundfontName: 'violin',
    gmProgram: 40,
    description: 'Vrai violon solo expressif enregistré à l’archet',
    brightness: 0.68,
    decay: 2.8,
    attack: 0.08,
  },
  {
    id: 'strings_ensemble',
    name: 'Ensemble de Violons',
    category: 'orchestra',
    categoryLabel: 'Orchestre & Vents',
    engine: 'strings',
    soundfontName: 'string_ensemble_1',
    gmProgram: 48,
    description: 'Section complète de cordes symphoniques',
    brightness: 0.62,
    decay: 3.0,
    attack: 0.16,
    detune: 9,
  },
  {
    id: 'flute',
    name: 'Flûte Traversière',
    category: 'orchestra',
    categoryLabel: 'Orchestre & Vents',
    engine: 'flute',
    soundfontName: 'flute',
    gmProgram: 73,
    description: 'Vraie flûte traversière au souffle naturel',
    brightness: 0.6,
    decay: 2.4,
    attack: 0.06,
  },
  {
    id: 'brass_section',
    name: 'Saxophone Alto',
    category: 'orchestra',
    categoryLabel: 'Orchestre & Vents',
    engine: 'brass',
    soundfontName: 'alto_sax',
    gmProgram: 65,
    description: 'Vrai saxophone alto jazz et pop chaleureux',
    brightness: 0.75,
    decay: 2.1,
    attack: 0.045,
  },
  {
    id: 'accordion',
    name: 'Accordéon Musette',
    category: 'orchestra',
    categoryLabel: 'Orchestre & Vents',
    engine: 'accordion',
    soundfontName: 'accordion',
    gmProgram: 21,
    description: 'Vrai accordéon français aux anches authentiques',
    brightness: 0.72,
    decay: 2.6,
    attack: 0.03,
    detune: 14,
  },

  // Voix & Chœurs (Vrais enregistrements choraux)
  {
    id: 'choir_aahs',
    name: 'Chœur Studio (Aahs)',
    category: 'vocals',
    categoryLabel: 'Voix & Chœurs',
    engine: 'choir',
    soundfontName: 'choir_aahs',
    gmProgram: 52,
    description: 'Vraies voix chorales harmonieuses chantant « Aah »',
    brightness: 0.58,
    decay: 3.4,
    attack: 0.12,
  },
  {
    id: 'voice_oohs',
    name: 'Voix Douces (Oohs)',
    category: 'vocals',
    categoryLabel: 'Voix & Chœurs',
    engine: 'choir',
    soundfontName: 'voice_oohs',
    gmProgram: 53,
    description: 'Voix humaines douces et veloutées chantant « Ooh »',
    brightness: 0.5,
    decay: 3.2,
    attack: 0.1,
  },
  {
    id: 'angelic_choir',
    name: 'Chœur Angélique',
    category: 'vocals',
    categoryLabel: 'Voix & Chœurs',
    engine: 'choir',
    soundfontName: 'pad_4_choir',
    gmProgram: 91,
    description: 'Chœur aérien et cinématique idéal en nappes d’accords',
    brightness: 0.62,
    decay: 3.8,
    attack: 0.18,
  },
  {
    id: 'vocal_lead',
    name: 'Voix Mélodique',
    category: 'vocals',
    categoryLabel: 'Voix & Chœurs',
    engine: 'choir',
    soundfontName: 'lead_6_voice',
    gmProgram: 85,
    description: 'Timbre vocal expressif pensé pour jouer des mélodies',
    brightness: 0.66,
    decay: 2.8,
    attack: 0.05,
  },

  // Synthétiseurs
  {
    id: 'synth_pad',
    name: 'Nappe Analogique',
    category: 'synths',
    categoryLabel: 'Synthétiseurs',
    engine: 'synth_pad',
    soundfontName: 'pad_2_warm',
    gmProgram: 89,
    description: 'Pad stéréo velouté et enveloppant',
    brightness: 0.55,
    decay: 3.2,
    attack: 0.14,
    detune: 11,
  },
  {
    id: 'synth_lead',
    name: 'Lead Synthé Analogique',
    category: 'synths',
    categoryLabel: 'Synthétiseurs',
    engine: 'synth_lead',
    soundfontName: 'lead_2_sawtooth',
    gmProgram: 81,
    description: 'Lead synthétique expressif et incisif',
    brightness: 0.85,
    decay: 2.2,
    attack: 0.012,
    detune: 7,
  },
  {
    id: 'synth_pluck',
    name: 'Synthé Polyphonique',
    category: 'synths',
    categoryLabel: 'Synthétiseurs',
    engine: 'synth_pluck',
    soundfontName: 'pad_3_polysynth',
    gmProgram: 90,
    description: 'Son synthétique polyphonique moderne',
    brightness: 0.78,
    decay: 1.2,
    attack: 0.006,
  },
  {
    id: 'fm_bell',
    name: 'Cloches Tubulaires',
    category: 'synths',
    categoryLabel: 'Synthétiseurs',
    engine: 'fm_bell',
    soundfontName: 'tubular_bells',
    gmProgram: 14,
    description: 'Vraies cloches cristallines à longue résonance',
    brightness: 0.88,
    decay: 2.5,
    attack: 0.003,
  },
];

// Helper to create a 16-step boolean lane from hit indices (0..15)
function stepsFrom(hits: number[]): boolean[] {
  const arr = Array<boolean>(16).fill(false);
  for (const idx of hits) {
    if (idx >= 0 && idx < 16) arr[idx] = true;
  }
  return arr;
}

export const DRUM_LANES: { id: DrumLaneId; label: string; short: string; color: string }[] = [
  { id: 'kick', label: 'Grosse Caisse', short: 'Kick', color: '#F5A642' },
  { id: 'snare', label: 'Caisse Claire', short: 'Snare', color: '#FB7185' },
  { id: 'hihat', label: 'Charley Fermé', short: 'HH', color: '#38BDF8' },
  { id: 'openhat', label: 'Charley Ouvert', short: 'Open', color: '#22D3EE' },
  { id: 'clap', label: 'Clap / Rim', short: 'Clap', color: '#A78BFA' },
  { id: 'tom', label: 'Tom Studio', short: 'Tom', color: '#34D399' },
];

export const DRUM_PATTERNS: DrumPattern[] = [
  {
    id: 'pop_rock',
    name: 'Pop / Rock',
    style: 'Polyvalent',
    kitId: 'LM-2',
    steps: {
      kick: stepsFrom([0, 8, 10]),
      snare: stepsFrom([4, 12]),
      hihat: stepsFrom([0, 2, 4, 6, 8, 10, 12, 14]),
      openhat: stepsFrom([14]),
      clap: stepsFrom([]),
      tom: stepsFrom([]),
    },
  },
  {
    id: 'acoustic_uku',
    name: 'Acoustique / Ukulélé',
    style: 'Doux & Naturel',
    kitId: 'LM-2',
    steps: {
      kick: stepsFrom([0, 6, 10]),
      snare: stepsFrom([4, 12]),
      hihat: stepsFrom([0, 2, 4, 6, 8, 10, 12, 14]),
      openhat: stepsFrom([]),
      clap: stepsFrom([12]),
      tom: stepsFrom([14]),
    },
  },
  {
    id: 'ballad_slow',
    name: 'Ballade Douce',
    style: 'Piano & Voix',
    kitId: 'LM-2',
    steps: {
      kick: stepsFrom([0, 8]),
      snare: stepsFrom([4, 12]),
      hihat: stepsFrom([0, 4, 8, 12]),
      openhat: stepsFrom([14]),
      clap: stepsFrom([]),
      tom: stepsFrom([15]),
    },
  },
  {
    id: 'celtic_march',
    name: 'Celtique / Marche',
    style: 'Cornemuse & Harpe',
    kitId: 'LM-2',
    steps: {
      kick: stepsFrom([0, 4, 8, 12]),
      snare: stepsFrom([0, 3, 4, 8, 11, 12, 14, 15]),
      hihat: stepsFrom([]),
      openhat: stepsFrom([]),
      clap: stepsFrom([]),
      tom: stepsFrom([6, 14]),
    },
  },
  {
    id: 'reggae_island',
    name: 'Reggae / Îles',
    style: 'Offbeat',
    kitId: 'LM-2',
    steps: {
      kick: stepsFrom([0, 8]),
      snare: stepsFrom([8]),
      hihat: stepsFrom([2, 6, 10, 14]),
      openhat: stepsFrom([14]),
      clap: stepsFrom([4, 12]),
      tom: stepsFrom([15]),
    },
  },
  {
    id: 'funk_groove',
    name: 'Funk Groove',
    style: 'Syncopé',
    kitId: 'TR-808',
    steps: {
      kick: stepsFrom([0, 3, 8, 10]),
      snare: stepsFrom([4, 12]),
      hihat: stepsFrom([0, 2, 4, 6, 8, 10, 12, 14]),
      openhat: stepsFrom([6, 14]),
      clap: stepsFrom([4, 12]),
      tom: stepsFrom([15]),
    },
  },
  {
    id: 'electro_dance',
    name: 'Électro / Dance',
    style: '4 temps',
    kitId: 'TR-808',
    steps: {
      kick: stepsFrom([0, 4, 8, 12]),
      snare: stepsFrom([]),
      hihat: stepsFrom([0, 4, 8, 12]),
      openhat: stepsFrom([2, 6, 10, 14]),
      clap: stepsFrom([4, 12]),
      tom: stepsFrom([14]),
    },
  },
];

export function cloneDrumSteps(steps: Record<DrumLaneId, boolean[]>): Record<DrumLaneId, boolean[]> {
  return {
    kick: [...steps.kick],
    snare: [...steps.snare],
    hihat: [...steps.hihat],
    openhat: [...steps.openhat],
    clap: [...steps.clap],
    tom: [...steps.tom],
  };
}

export function createDefaultDrumSettings(): DrumSettings {
  const pat = DRUM_PATTERNS[1]; // Acoustique / Ukulélé by default
  return {
    enabled: false,
    kitId: pat.kitId,
    patternId: pat.id,
    volume: 0.78,
    steps: cloneDrumSteps(pat.steps),
  };
}

export const TARGET_INSTRUMENTS: TargetInstrument[] = [
  {
    id: 'guitar_std',
    family: 'guitar',
    name: 'Guitare 6 cordes (Standard)',
    shortName: 'Guitare 6c',
    tuningLabel: 'E A D G B e',
    stringCount: 6,
    tuning: [64, 59, 55, 50, 45, 40],
    stringLabels: ['e', 'B', 'G', 'D', 'A', 'E'],
    fretCount: 22,
    gmProgram: 25,
  },
  {
    id: 'guitar_drop_d',
    family: 'guitar',
    name: 'Guitare 6 cordes (Drop D)',
    shortName: 'Guitare Drop D',
    tuningLabel: 'D A D G B e',
    stringCount: 6,
    tuning: [64, 59, 55, 50, 45, 38],
    stringLabels: ['e', 'B', 'G', 'D', 'A', 'D'],
    fretCount: 22,
    gmProgram: 29,
  },
  {
    id: 'guitar_dadgad',
    family: 'guitar',
    name: 'Guitare 6 cordes (DADGAD)',
    shortName: 'Guitare DADGAD',
    tuningLabel: 'D A D G A d',
    stringCount: 6,
    tuning: [62, 57, 55, 50, 45, 38],
    stringLabels: ['d', 'A', 'G', 'D', 'A', 'D'],
    fretCount: 22,
    gmProgram: 25,
  },
  {
    id: 'guitar_open_g',
    family: 'guitar',
    name: 'Guitare 6 cordes (Open G)',
    shortName: 'Guitare Open G',
    tuningLabel: 'D G D G B d',
    stringCount: 6,
    tuning: [62, 59, 55, 50, 43, 38],
    stringLabels: ['d', 'B', 'G', 'D', 'G', 'D'],
    fretCount: 22,
    gmProgram: 25,
  },
  {
    id: 'ukulele_std',
    family: 'ukulele',
    name: 'Ukulélé 4 cordes (Standard High-G)',
    shortName: 'Ukulélé',
    tuningLabel: 'g C E A',
    stringCount: 4,
    tuning: [69, 64, 60, 67],
    stringLabels: ['A', 'E', 'C', 'g'],
    fretCount: 18,
    gmProgram: 24,
  },
  {
    id: 'ukulele_low_g',
    family: 'ukulele',
    name: 'Ukulélé 4 cordes (Low-G)',
    shortName: 'Ukulélé Low-G',
    tuningLabel: 'G C E A',
    stringCount: 4,
    tuning: [69, 64, 60, 55],
    stringLabels: ['A', 'E', 'C', 'G'],
    fretCount: 18,
    gmProgram: 24,
  },
  {
    id: 'ukulele_baritone',
    family: 'ukulele',
    name: 'Ukulélé Baryton (D G B E)',
    shortName: 'Uku Baryton',
    tuningLabel: 'D G B e',
    stringCount: 4,
    tuning: [64, 59, 55, 50],
    stringLabels: ['e', 'B', 'G', 'D'],
    fretCount: 18,
    gmProgram: 24,
  },
  {
    id: 'bass_4',
    family: 'bass',
    name: 'Basse 4 cordes (Standard)',
    shortName: 'Basse 4c',
    tuningLabel: 'E A D G',
    stringCount: 4,
    tuning: [43, 38, 33, 28],
    stringLabels: ['G', 'D', 'A', 'E'],
    fretCount: 20,
    gmProgram: 33,
  },
  {
    id: 'guitar_7',
    family: 'guitar',
    name: 'Guitare 7 cordes (Standard)',
    shortName: 'Guitare 7c',
    tuningLabel: 'B E A D G B e',
    stringCount: 7,
    tuning: [64, 59, 55, 50, 45, 40, 35],
    stringLabels: ['e', 'B', 'G', 'D', 'A', 'E', 'B'],
    fretCount: 24,
    gmProgram: 29,
  },
];

export const DURATION_OPTIONS: {
  value: NoteDurationValue;
  label: string;
  shortLabel: string;
  symbol: string;
  sixteenths: number;
}[] = [
  { value: -2, label: 'Ronde', shortLabel: '1/1', symbol: '𝅝', sixteenths: 16 },
  { value: -1, label: 'Blanche', shortLabel: '1/2', symbol: '𝅗𝅥', sixteenths: 8 },
  { value: 0, label: 'Noire', shortLabel: '1/4', symbol: '♩', sixteenths: 4 },
  { value: 1, label: 'Croche', shortLabel: '1/8', symbol: '♪', sixteenths: 2 },
  { value: 2, label: 'Double', shortLabel: '1/16', symbol: '♬', sixteenths: 1 },
];

export const CHORD_MODE_INTERVALS: Record<ChordModeType, { label: string; intervals: number[] }> = {
  major: { label: 'Majeur', intervals: [0, 4, 7] },
  minor: { label: 'Mineur', intervals: [0, 3, 7] },
  seventh: { label: '7e Dom', intervals: [0, 4, 7, 10] },
  maj7: { label: 'Maj7', intervals: [0, 4, 7, 11] },
  min7: { label: 'Min7', intervals: [0, 3, 7, 10] },
  power: { label: 'Power (5)', intervals: [0, 7, 12] },
  sus2: { label: 'Sus2', intervals: [0, 2, 7] },
};

export function getSoundPreset(id: string): SoundPreset {
  return SOUND_PRESETS.find((p) => p.id === id) ?? SOUND_PRESETS[0];
}

export function getTargetInstrument(id: string): TargetInstrument {
  return TARGET_INSTRUMENTS.find((i) => i.id === id) ?? TARGET_INSTRUMENTS[0];
}

export function getDurationSixteenths(duration: NoteDurationValue, dotted?: boolean): number {
  const base = DURATION_OPTIONS.find((d) => d.value === duration)?.sixteenths ?? 4;
  return dotted ? base * 1.5 : base;
}

export const DEMO_SONGS: SongProject[] = [
  {
    id: 'demo-guitar-arpeggio',
    title: 'Arpège Doux en La Mineur',
    artist: 'MicroTab Studio',
    album: 'Exemples',
    tabAuthor: 'MicroTab',
    tempo: 104,
    timeSignature: { numerator: 4, denominator: 4 },
    soundPresetId: 'grand_piano',
    targetInstrumentId: 'guitar_std',
    updatedAt: Date.now(),
    measures: [
      {
        id: 'm1',
        beats: [
          { id: 'b1', duration: 1, isRest: false, chordLabel: 'Am', notes: [{ id: 'n1', string: 5, fret: 0, midi: 45, originalMidi: 45, velocity: 95, techniques: { letRing: true } }] },
          { id: 'b2', duration: 1, isRest: false, notes: [{ id: 'n2', string: 4, fret: 2, midi: 52, originalMidi: 52, velocity: 85, techniques: { letRing: true } }] },
          { id: 'b3', duration: 1, isRest: false, notes: [{ id: 'n3', string: 3, fret: 2, midi: 57, originalMidi: 57, velocity: 88, techniques: { letRing: true } }] },
          { id: 'b4', duration: 1, isRest: false, notes: [{ id: 'n4', string: 2, fret: 1, midi: 60, originalMidi: 60, velocity: 92, techniques: { letRing: true } }] },
          { id: 'b5', duration: 1, isRest: false, notes: [{ id: 'n5', string: 1, fret: 0, midi: 64, originalMidi: 64, velocity: 96, techniques: { letRing: true } }] },
          { id: 'b6', duration: 1, isRest: false, notes: [{ id: 'n6', string: 2, fret: 1, midi: 60, originalMidi: 60, velocity: 82, techniques: { letRing: true } }] },
          { id: 'b7', duration: 1, isRest: false, notes: [{ id: 'n7', string: 3, fret: 2, midi: 57, originalMidi: 57, velocity: 80, techniques: { letRing: true } }] },
          { id: 'b8', duration: 1, isRest: false, notes: [{ id: 'n8', string: 4, fret: 2, midi: 52, originalMidi: 52, velocity: 78, techniques: { letRing: true } }] },
        ],
      },
      {
        id: 'm2',
        beats: [
          {
            id: 'b9',
            duration: 0,
            isRest: false,
            chordLabel: 'F',
            notes: [
              { id: 'n9a', string: 4, fret: 3, midi: 53, originalMidi: 53, velocity: 96, techniques: {} },
              { id: 'n9b', string: 3, fret: 2, midi: 57, originalMidi: 57, velocity: 92, techniques: {} },
              { id: 'n9c', string: 2, fret: 1, midi: 60, originalMidi: 60, velocity: 94, techniques: {} },
            ],
          },
          { id: 'b10', duration: 0, isRest: false, notes: [{ id: 'n10', string: 1, fret: 0, midi: 64, originalMidi: 64, velocity: 88, techniques: {} }] },
          {
            id: 'b11',
            duration: 0,
            isRest: false,
            chordLabel: 'G',
            notes: [
              { id: 'n11a', string: 6, fret: 3, midi: 43, originalMidi: 43, velocity: 98, techniques: {} },
              { id: 'n11b', string: 3, fret: 0, midi: 55, originalMidi: 55, velocity: 90, techniques: {} },
              { id: 'n11c', string: 2, fret: 0, midi: 59, originalMidi: 59, velocity: 92, techniques: {} },
            ],
          },
          {
            id: 'b12',
            duration: 0,
            isRest: false,
            chordLabel: 'C',
            notes: [
              { id: 'n12a', string: 5, fret: 3, midi: 48, originalMidi: 48, velocity: 98, techniques: { letRing: true } },
              { id: 'n12b', string: 4, fret: 2, midi: 52, originalMidi: 52, velocity: 92, techniques: { letRing: true } },
              { id: 'n12c', string: 3, fret: 0, midi: 55, originalMidi: 55, velocity: 92, techniques: { letRing: true } },
              { id: 'n12d', string: 2, fret: 1, midi: 60, originalMidi: 60, velocity: 96, techniques: { letRing: true } },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'demo-ukulele-island',
    title: 'Balade Ukulélé (C - G - Am - F)',
    artist: 'MicroTab Studio',
    album: 'Exemples',
    tabAuthor: 'MicroTab',
    tempo: 112,
    timeSignature: { numerator: 4, denominator: 4 },
    soundPresetId: 'ukulele_soprano',
    targetInstrumentId: 'ukulele_std',
    updatedAt: Date.now() - 1000,
    measures: [
      {
        id: 'um1',
        beats: [
          {
            id: 'ub1',
            duration: 0,
            isRest: false,
            chordLabel: 'C',
            notes: [
              { id: 'un1a', string: 4, fret: 0, midi: 67, originalMidi: 67, velocity: 94, techniques: {} },
              { id: 'un1b', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 96, techniques: {} },
              { id: 'un1c', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 94, techniques: {} },
              { id: 'un1d', string: 1, fret: 3, midi: 72, originalMidi: 72, velocity: 98, techniques: {} },
            ],
          },
          { id: 'ub2', duration: 1, isRest: false, notes: [{ id: 'un2', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 84, techniques: {} }] },
          { id: 'ub3', duration: 1, isRest: false, notes: [{ id: 'un3', string: 1, fret: 3, midi: 72, originalMidi: 72, velocity: 88, techniques: {} }] },
          {
            id: 'ub4',
            duration: 0,
            isRest: false,
            chordLabel: 'G',
            notes: [
              { id: 'un4a', string: 4, fret: 0, midi: 67, originalMidi: 67, velocity: 94, techniques: {} },
              { id: 'un4b', string: 3, fret: 2, midi: 62, originalMidi: 62, velocity: 94, techniques: {} },
              { id: 'un4c', string: 2, fret: 3, midi: 67, originalMidi: 67, velocity: 94, techniques: {} },
              { id: 'un4d', string: 1, fret: 2, midi: 71, originalMidi: 71, velocity: 96, techniques: {} },
            ],
          },
          { id: 'ub5', duration: 0, isRest: false, notes: [{ id: 'un5', string: 1, fret: 2, midi: 71, originalMidi: 71, velocity: 86, techniques: {} }] },
        ],
      },
      {
        id: 'um2',
        beats: [
          {
            id: 'ub6',
            duration: 0,
            isRest: false,
            chordLabel: 'Am',
            notes: [
              { id: 'un6a', string: 4, fret: 2, midi: 69, originalMidi: 69, velocity: 95, techniques: {} },
              { id: 'un6b', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 94, techniques: {} },
              { id: 'un6c', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 94, techniques: {} },
              { id: 'un6d', string: 1, fret: 0, midi: 69, originalMidi: 69, velocity: 95, techniques: {} },
            ],
          },
          { id: 'ub7', duration: 0, isRest: false, notes: [{ id: 'un7', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 85, techniques: {} }] },
          {
            id: 'ub8',
            duration: -1,
            isRest: false,
            chordLabel: 'F',
            notes: [
              { id: 'un8a', string: 4, fret: 2, midi: 69, originalMidi: 69, velocity: 96, techniques: { letRing: true } },
              { id: 'un8b', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 94, techniques: { letRing: true } },
              { id: 'un8c', string: 2, fret: 1, midi: 65, originalMidi: 65, velocity: 96, techniques: { letRing: true } },
              { id: 'un8d', string: 1, fret: 0, midi: 69, originalMidi: 69, velocity: 94, techniques: { letRing: true } },
            ],
          },
        ],
      },
    ],
  },
];
