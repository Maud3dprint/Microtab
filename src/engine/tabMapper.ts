import type {
  ActiveNoteVisual,
  NoteDurationValue,
  TabBeat,
  TabMeasure,
  TabNote,
  TargetInstrument,
  TimeSignature,
} from '../types/music';
import { getDurationSixteenths } from '../data/instruments';

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FR = ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

export function midiToNoteName(midi: number, french = false): string {
  const octave = Math.floor(midi / 12) - 1;
  const idx = ((midi % 12) + 12) % 12;
  return `${french ? NOTE_NAMES_FR[idx] : NOTE_NAMES_SHARP[idx]}${octave}`;
}

export function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function getInstrumentRange(instrument: TargetInstrument): { minMidi: number; maxMidi: number } {
  const minMidi = Math.min(...instrument.tuning);
  const maxMidi = Math.max(...instrument.tuning) + instrument.fretCount;
  return { minMidi, maxMidi };
}

/**
 * Folds an out-of-range piano MIDI pitch by octaves into the target instrument's playable range.
 */
export function fitMidiToInstrument(
  midi: number,
  instrument: TargetInstrument,
  autoOctaveFold: boolean
): { midi: number; folded: boolean } {
  const { minMidi, maxMidi } = getInstrumentRange(instrument);
  if (midi >= minMidi && midi <= maxMidi) {
    return { midi, folded: false };
  }
  if (!autoOctaveFold) {
    return { midi, folded: false };
  }
  let adjusted = midi;
  while (adjusted < minMidi) adjusted += 12;
  while (adjusted > maxMidi) adjusted -= 12;
  // Final clamp fallback if instrument has very narrow range
  if (adjusted < minMidi) adjusted = minMidi;
  if (adjusted > maxMidi) adjusted = maxMidi;
  return { midi: adjusted, folded: adjusted !== midi };
}

export interface FretCandidate {
  string: number; // 1-based
  fret: number;
}

/**
 * Returns all playable (string, fret) positions for a MIDI pitch on a target instrument.
 */
export function getAlternatePositions(midi: number, instrument: TargetInstrument): FretCandidate[] {
  const positions: FretCandidate[] = [];
  for (let i = 0; i < instrument.stringCount; i++) {
    const openPitch = instrument.tuning[i];
    const fret = midi - openPitch;
    if (fret >= 0 && fret <= instrument.fretCount) {
      positions.push({ string: i + 1, fret });
    }
  }
  return positions.sort((a, b) => a.fret - b.fret);
}

/**
 * Polyphonic optimal fingering solver:
 * Maps 1..N simultaneous piano MIDI notes to unique strings on Guitar, Ukulele, or Bass,
 * minimizing hand stretch, preferring open strings & ergonomic positions close to `anchorFret`.
 */
export function mapMidiNotesToFrets(
  rawMidis: number[],
  instrument: TargetInstrument,
  anchorFret = 2,
  autoOctaveFold = true
): ActiveNoteVisual[] {
  if (rawMidis.length === 0) return [];

  // Deduplicate & sort ascending
  const uniqueRaw = Array.from(new Set(rawMidis)).sort((a, b) => a - b);

  // Fit pitches into instrument range and keep max stringCount voices
  const prepared = uniqueRaw
    .map((original) => {
      const fitted = fitMidiToInstrument(original, instrument, autoOctaveFold);
      return {
        originalMidi: original,
        midi: fitted.midi,
        folded: fitted.folded,
        candidates: getAlternatePositions(fitted.midi, instrument),
      };
    })
    .filter((item) => item.candidates.length > 0);

  if (prepared.length === 0) return [];

  // Limit simultaneous voices to stringCount (keep lowest bass + highest melody notes)
  const limited =
    prepared.length <= instrument.stringCount
      ? prepared
      : [prepared[0], ...prepared.slice(-(instrument.stringCount - 1))];

  type AssignedItem = {
    string: number;
    fret: number;
    midi: number;
    originalMidi: number;
    folded: boolean;
  };

  let bestAssignment: AssignedItem[] | null = null;
  let bestScore = Infinity;

  const usedStrings = new Set<number>();
  const current: AssignedItem[] = [];

  const evaluateSolution = () => {
    const fretted = current.filter((n) => n.fret > 0).map((n) => n.fret);
    const minFret = fretted.length > 0 ? Math.min(...fretted) : 0;
    const maxFret = fretted.length > 0 ? Math.max(...fretted) : 0;
    const span = fretted.length > 1 ? maxFret - minFret : 0;

    let score = 0;
    // Heavy penalty for unplayable hand stretch (> 4 frets)
    if (span > 4) score += (span - 4) * 38;
    else score += span * 4;

    for (const item of current) {
      // Slightly reward open strings and comfortable lower neck positions
      if (item.fret === 0) {
        score -= 3.5;
      } else {
        score += Math.abs(item.fret - anchorFret) * 2.2;
        score += item.fret * 0.45;
      }
      if (item.fret > 12) {
        score += (item.fret - 12) * 2.5;
      }
    }

    // Prefer natural string ordering (lower pitches on thicker/higher-numbered strings)
    for (let i = 0; i < current.length; i++) {
      for (let j = i + 1; j < current.length; j++) {
        if (current[i].midi < current[j].midi && current[i].string < current[j].string) {
          // Slight penalty for string crossing (less strict for High-G ukulele re-entrant string 4)
          score += instrument.id === 'ukulele_std' ? 1.5 : 5;
        }
      }
    }

    if (score < bestScore) {
      bestScore = score;
      bestAssignment = [...current];
    }
  };

  const backtrack = (idx: number) => {
    if (idx === limited.length) {
      evaluateSolution();
      return;
    }
    const item = limited[idx];
    for (const cand of item.candidates) {
      if (usedStrings.has(cand.string)) continue;
      usedStrings.add(cand.string);
      current.push({
        string: cand.string,
        fret: cand.fret,
        midi: item.midi,
        originalMidi: item.originalMidi,
        folded: item.folded,
      });
      backtrack(idx + 1);
      current.pop();
      usedStrings.delete(cand.string);
    }
  };

  backtrack(0);

  const solved = bestAssignment as AssignedItem[] | null;

  // Fallback greedy assignment if chord has duplicate pitches requiring distinct strings
  if (!solved) {
    const greedy: ActiveNoteVisual[] = [];
    const taken = new Set<number>();
    for (const item of limited) {
      const cand = item.candidates.find((c) => !taken.has(c.string));
      if (cand) {
        taken.add(cand.string);
        greedy.push({
          midi: item.midi,
          string: cand.string,
          fret: cand.fret,
          folded: item.folded,
        });
      }
    }
    return greedy;
  }

  return solved.map((a) => ({
    midi: a.midi,
    string: a.string,
    fret: a.fret,
    folded: a.folded,
  }));
}

/**
 * Converts played MIDI notes into full TabNote objects ready for insertion in a measure.
 */
export function buildTabNotesFromMidi(
  midis: number[],
  velocity: number,
  instrument: TargetInstrument,
  anchorFret = 2,
  autoOctaveFold = true
): TabNote[] {
  const mapped = mapMidiNotesToFrets(midis, instrument, anchorFret, autoOctaveFold);
  // Match original MIDI as closely as possible
  const sortedRaw = Array.from(new Set(midis)).sort((a, b) => a - b);
  return mapped
    .sort((a, b) => a.string - b.string)
    .map((m, idx) => ({
      id: createId('n'),
      string: m.string,
      fret: m.fret,
      midi: m.midi,
      originalMidi: sortedRaw[idx] ?? m.midi,
      velocity,
      techniques: {},
    }));
}

/**
 * Recognizes common chords (Major, Minor, 7, Maj7, Min7, Sus2, Sus4, Dim, Aug, Power 5).
 */
export function detectChordName(midis: number[]): string | undefined {
  if (midis.length < 2) return undefined;
  const pcs = Array.from(new Set(midis.map((m) => ((m % 12) + 12) % 12)));
  if (pcs.length < 2) return undefined;

  const patterns: { suffix: string; intervals: number[] }[] = [
    { suffix: '', intervals: [0, 4, 7] },
    { suffix: 'm', intervals: [0, 3, 7] },
    { suffix: '7', intervals: [0, 4, 7, 10] },
    { suffix: 'maj7', intervals: [0, 4, 7, 11] },
    { suffix: 'm7', intervals: [0, 3, 7, 10] },
    { suffix: 'sus2', intervals: [0, 2, 7] },
    { suffix: 'sus4', intervals: [0, 5, 7] },
    { suffix: 'dim', intervals: [0, 3, 6] },
    { suffix: 'aug', intervals: [0, 4, 8] },
    { suffix: '5', intervals: [0, 7] },
  ];

  // Try bass note first as root, then other pitch classes
  const sorted = [...midis].sort((a, b) => a - b);
  const bassPc = ((sorted[0] % 12) + 12) % 12;
  const candidateRoots = [bassPc, ...pcs.filter((p) => p !== bassPc)];

  for (const root of candidateRoots) {
    const normalized = pcs
      .map((p) => (p - root + 12) % 12)
      .sort((a, b) => a - b);

    for (const pat of patterns) {
      if (
        pat.intervals.length === normalized.length &&
        pat.intervals.every((val, i) => val === normalized[i])
      ) {
        return `${NOTE_NAMES_SHARP[root]}${pat.suffix}`;
      }
    }
  }

  return undefined;
}

export function getMeasureCapacitySixteenths(ts: TimeSignature): number {
  return (ts.numerator * 16) / ts.denominator;
}

export function getMeasureUsedSixteenths(measure: TabMeasure): number {
  return measure.beats.reduce((sum, b) => sum + getDurationSixteenths(b.duration, b.dotted), 0);
}

/**
 * Inserts a new beat (notes or rest) at the cursor or end of the song, automatically
 * rolling over to a new measure when the current measure fills up.
 */
export function appendBeatToMeasures(
  measures: TabMeasure[],
  newBeat: TabBeat,
  timeSignature: TimeSignature,
  cursorMeasureIndex: number,
  cursorBeatIndex: number | null
): {
  measures: TabMeasure[];
  nextMeasureIndex: number;
  nextBeatIndex: number | null;
} {
  const capacity = getMeasureCapacitySixteenths(timeSignature);
  const beatSize = getDurationSixteenths(newBeat.duration, newBeat.dotted);
  const cloned = measures.map((m) => ({ ...m, beats: [...m.beats] }));

  if (cloned.length === 0) {
    cloned.push({ id: createId('m'), beats: [] });
  }

  const mIdx = Math.max(0, Math.min(cursorMeasureIndex, cloned.length - 1));
  const targetMeasure = cloned[mIdx];

  // If editing/replacing an existing beat at cursorBeatIndex
  if (cursorBeatIndex !== null && cursorBeatIndex >= 0 && cursorBeatIndex < targetMeasure.beats.length) {
    targetMeasure.beats[cursorBeatIndex] = newBeat;
    const nextB = cursorBeatIndex + 1;
    if (nextB < targetMeasure.beats.length) {
      return { measures: cloned, nextMeasureIndex: mIdx, nextBeatIndex: nextB };
    }
    return { measures: cloned, nextMeasureIndex: mIdx, nextBeatIndex: null };
  }

  // Otherwise append to target measure if it fits, else create/advance to next measure
  const used = getMeasureUsedSixteenths(targetMeasure);
  if (used + beatSize <= capacity + 0.001) {
    targetMeasure.beats.push(newBeat);
    const updatedUsed = used + beatSize;
    if (updatedUsed >= capacity - 0.001) {
      // Measure is now complete: move cursor to next measure (create one if at end)
      if (mIdx + 1 >= cloned.length) {
        cloned.push({ id: createId('m'), beats: [] });
      }
      return { measures: cloned, nextMeasureIndex: mIdx + 1, nextBeatIndex: null };
    }
    return { measures: cloned, nextMeasureIndex: mIdx, nextBeatIndex: null };
  }

  // Doesn't fit in current measure -> move to next measure
  let nextIdx = mIdx + 1;
  if (nextIdx >= cloned.length) {
    cloned.push({ id: createId('m'), beats: [newBeat] });
  } else if (getMeasureUsedSixteenths(cloned[nextIdx]) + beatSize <= capacity + 0.001) {
    cloned[nextIdx].beats.push(newBeat);
  } else {
    cloned.splice(nextIdx, 0, { id: createId('m'), beats: [newBeat] });
  }

  return { measures: cloned, nextMeasureIndex: nextIdx, nextBeatIndex: null };
}

/**
 * Re-maps an entire song's tablature to a different target fretted instrument
 * (e.g., instantly converting a Guitar 6-string tab to Ukulele 4-string tab!).
 */
export function remapMeasuresToInstrument(
  measures: TabMeasure[],
  targetInstrument: TargetInstrument,
  autoOctaveFold = true
): TabMeasure[] {
  let anchorFret = 2;
  return measures.map((measure) => ({
    ...measure,
    beats: measure.beats.map((beat) => {
      if (beat.isRest || beat.notes.length === 0) return beat;
      const midis = beat.notes.map((n) => n.originalMidi || n.midi);
      const avgVel = Math.round(
        beat.notes.reduce((sum, n) => sum + n.velocity, 0) / beat.notes.length
      );
      const newNotes = buildTabNotesFromMidi(midis, avgVel, targetInstrument, anchorFret, autoOctaveFold);
      // Preserve first note's techniques if single note
      if (beat.notes.length === 1 && newNotes.length === 1) {
        newNotes[0].techniques = { ...beat.notes[0].techniques };
      }
      const fretted = newNotes.filter((n) => n.fret > 0);
      if (fretted.length > 0) {
        anchorFret = Math.round(fretted.reduce((s, n) => s + n.fret, 0) / fretted.length);
      }
      return {
        ...beat,
        notes: newNotes,
      };
    }),
  }));
}

/**
 * Computes best GP5 duration value from a raw elapsed duration in milliseconds at given BPM.
 */
export function quantizeDurationFromMs(elapsedMs: number, bpm: number): NoteDurationValue {
  const quarterMs = 60000 / bpm;
  const ratio = elapsedMs / quarterMs;
  if (ratio >= 3.0) return -2; // Whole
  if (ratio >= 1.5) return -1; // Half
  if (ratio >= 0.72) return 0; // Quarter
  if (ratio >= 0.36) return 1; // Eighth
  return 2; // Sixteenth
}
