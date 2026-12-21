export type SoundCategory =
  | 'pianos'
  | 'guitars'
  | 'ukulele_strings'
  | 'orchestra'
  | 'vocals'
  | 'synths';

export type SynthEngineType =
  | 'piano'
  | 'epiano'
  | 'harpsichord'
  | 'organ'
  | 'celesta'
  | 'nylon_guitar'
  | 'steel_guitar'
  | 'electric_clean'
  | 'electric_overdrive'
  | 'ukulele'
  | 'harp'
  | 'banjo'
  | 'electric_bass'
  | 'upright_bass'
  | 'synth_pad'
  | 'synth_lead'
  | 'synth_pluck'
  | 'fm_bell'
  | 'strings'
  | 'flute'
  | 'brass'
  | 'accordion'
  | 'bagpipe'
  | 'choir'
  | 'custom_sampler';

export interface SoundPreset {
  id: string;
  name: string;
  category: SoundCategory;
  categoryLabel: string;
  engine: SynthEngineType;
  /** Exact General MIDI SoundFont instrument name for smplr real studio samples */
  soundfontName: string;
  /** Use SplendidGrandPiano multi-velocity concert Steinway samples */
  useSplendidPiano?: boolean;
  /** Route nylon guitar sample through authentic mahogany soprano ukulele body EQ */
  ukuleleBodyEq?: boolean;
  /** Authentic default keyboard base octave for this instrument (e.g. 2 for Bass, 3 for Guitar/Piano, 4 for Ukulele/Violin/Flute) */
  defaultOctave: number;
  /** Optional matching tablature instrument automatically selected when picking this instrument family */
  defaultTabInstrumentId?: TargetInstrumentId;
  gmProgram: number; // General MIDI program (0-127)
  description: string;
  brightness: number; // 0-1
  decay: number; // seconds
  attack: number; // seconds
  detune?: number;
}

export type TargetInstrumentId =
  | 'guitar_std'
  | 'guitar_drop_d'
  | 'guitar_dadgad'
  | 'guitar_open_g'
  | 'ukulele_std'
  | 'ukulele_low_g'
  | 'ukulele_baritone'
  | 'bass_4'
  | 'guitar_7';

export interface TargetInstrument {
  id: TargetInstrumentId;
  family: 'guitar' | 'ukulele' | 'bass';
  name: string;
  shortName: string;
  tuningLabel: string;
  stringCount: number;
  /** MIDI pitches from String 1 (highest visual line in tab) to String N (lowest line) */
  tuning: number[];
  /** String display labels from String 1 to String N */
  stringLabels: string[];
  fretCount: number;
  gmProgram: number;
}

/**
 * Duration in GP5 convention:
 * -2 = whole (ronde, 16 sixteenths)
 * -1 = half (blanche, 8 sixteenths)
 *  0 = quarter (noire, 4 sixteenths)
 *  1 = eighth (croche, 2 sixteenths)
 *  2 = sixteenth (double-croche, 1 sixteenth)
 */
export type NoteDurationValue = -2 | -1 | 0 | 1 | 2;

export interface NoteTechniques {
  hammerPull?: boolean;
  slide?: boolean;
  palmMute?: boolean;
  letRing?: boolean;
  vibrato?: boolean;
  deadNote?: boolean;
}

export interface TabNote {
  id: string;
  /** 1-based string number (1 = top/thinnest string on tab, N = bottom/thickest string) */
  string: number;
  fret: number;
  /** Actual MIDI pitch played on the fretted instrument */
  midi: number;
  /** Original MIDI pitch pressed on keyboard (before any octave fold) */
  originalMidi: number;
  velocity: number; // 1..127
  techniques: NoteTechniques;
}

export interface TabBeat {
  id: string;
  duration: NoteDurationValue;
  dotted?: boolean;
  isRest: boolean;
  notes: TabNote[];
  chordLabel?: string;
  originalChordLabel?: string;
  /** Exact per-instrument fret/string snapshots so switching Guitar <-> Ukulele <-> Guitar restores the exact original tablature */
  savedNotesByInstrument?: Partial<Record<TargetInstrumentId, TabNote[]>>;
}

export interface TabMeasure {
  id: string;
  beats: TabBeat[];
}

export interface TimeSignature {
  numerator: number;
  denominator: number;
}

export interface SongTrack {
  id: string;
  name: string;
  soundPresetId: string;
  targetInstrumentId: TargetInstrumentId;
  measures: TabMeasure[];
  muted: boolean;
  volume: number; // 0..1
  color: string;
}

/**
 * Recorded microphone audio track (voice, real guitar/ukulele, percussion, ambient noise)
 * that plays back in sync with instrument tracks and drums.
 */
export interface AudioClipTrack {
  id: string;
  name: string;
  dataUrl: string;
  durationSec: number;
  muted: boolean;
  volume: number; // 0..1
  color: string;
  waveform: number[];
}

/**
 * Recorded microphone sound turned into a playable chromatic keyboard instrument!
 */
export interface CustomSamplerInstrument {
  id: string;
  name: string;
  dataUrl: string;
  rootMidi: number;
  trimStartSec: number;
  durationSec: number;
  waveform: number[];
}

export type DrumKitId = 'LM-2' | 'TR-808';

export type DrumLaneId = 'kick' | 'snare' | 'hihat' | 'openhat' | 'clap' | 'tom';

export interface DrumPattern {
  id: string;
  name: string;
  style: string;
  kitId: DrumKitId;
  steps: Record<DrumLaneId, boolean[]>; // 16 sixteenth steps per bar
}

export interface DrumSettings {
  enabled: boolean;
  kitId: DrumKitId;
  patternId: string;
  volume: number; // 0..1
  steps: Record<DrumLaneId, boolean[]>;
}

export type ColorDisplayMode = 'notes' | 'dynamics';

export interface SongProject {
  id: string;
  title: string;
  artist: string;
  album: string;
  tabAuthor: string;
  tempo: number;
  timeSignature: TimeSignature;
  soundPresetId: string;
  targetInstrumentId: TargetInstrumentId;
  measures: TabMeasure[];
  /** Multi-track layers (each with its own sound, volume, mute, and tablature) */
  tracks?: SongTrack[];
  /** Currently active track shown on the tablature & recorded by the piano */
  activeTrackId?: string;
  /** Recorded microphone audio tracks (voice, real instruments, sound effects) */
  audioClips?: AudioClipTrack[];
  /** Custom recorded sounds playable chromatically on the piano keyboard */
  customSamplers?: CustomSamplerInstrument[];
  /** Integrated studio drum machine pattern & state */
  drums?: DrumSettings;
  updatedAt: number;
}

export type ChordModeType =
  | 'major'
  | 'minor'
  | 'seventh'
  | 'maj7'
  | 'min7'
  | 'power'
  | 'sus2';

export interface ActiveNoteVisual {
  midi: number;
  originalMidi?: number;
  string: number;
  fret: number;
  folded: boolean;
}

export interface GP5ExportOptions {
  includePianoTrack: boolean;
  padMeasuresWithRests: boolean;
  includeChordLabels: boolean;
}
