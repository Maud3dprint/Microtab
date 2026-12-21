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
 * Returns all playable (string, fret) positions for a MIDI pitch on a target instrument,
 * sorted deterministically by lowest fret first (open strings first), then highest-pitched string.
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
  return positions.sort((a, b) => a.fret - b.fret || a.string - b.string);
}

/**
 * 100% Fixed & Deterministic 1-to-1 Fret Mapper:
 * Every single piano key ALWAYS maps to the EXACT SAME string & fret number
 * (lowest fret / open string first), regardless of what notes were played before!
 * For multi-note chords, picks unique strings deterministically with minimal stretch.
 */
export function mapMidiNotesToFrets(
  rawMidis: number[],
  instrument: TargetInstrument,
  _anchorFret = 0,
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

  // Single note: 100% strict fixed 1-to-1 canonical position (NEVER changes!)
  // On High-G Ukulele (g C E A), prefer linear ascending melody strings (C, E, A) over the re-entrant g string
  // so every melody note plays smoothly AND sounds 100% in tune on both High-G and Low-G ukuleles!
  if (prepared.length === 1) {
    const item = prepared[0];
    const fixed =
      instrument.id === 'ukulele_std'
        ? item.candidates.find((c) => c.string !== 4) ?? item.candidates[0]
        : item.candidates[0];
    return [
      {
        midi: item.midi,
        originalMidi: item.originalMidi,
        string: fixed.string,
        fret: fixed.fret,
        folded: item.folded,
      },
    ];
  }

  // Deduplicate identical fitted MIDI pitches (e.g. when a 6-string guitar chord folds duplicate octaves onto a 4-string ukulele)
  const dedupedByMidi: typeof prepared = [];
  const seenFittedMidi = new Set<number>();
  for (const item of prepared) {
    if (!seenFittedMidi.has(item.midi)) {
      seenFittedMidi.add(item.midi);
      dedupedByMidi.push(item);
    }
  }

  // Limit simultaneous chord voices to stringCount while preserving distinct chord tones (root, 3rd, 5th, melody)
  let limited = dedupedByMidi;
  if (dedupedByMidi.length > instrument.stringCount) {
    const picked: typeof prepared = [];
    const seenPc = new Set<number>();
    // Always keep bass note first
    picked.push(dedupedByMidi[0]);
    seenPc.add(((dedupedByMidi[0].midi % 12) + 12) % 12);
    // Keep highest melody note next
    const topItem = dedupedByMidi[dedupedByMidi.length - 1];
    if (topItem !== dedupedByMidi[0]) {
      picked.push(topItem);
      seenPc.add(((topItem.midi % 12) + 12) % 12);
    }
    // Fill remaining slots with distinct pitch classes first
    for (const item of dedupedByMidi) {
      if (picked.length >= instrument.stringCount) break;
      if (picked.includes(item)) continue;
      const pc = ((item.midi % 12) + 12) % 12;
      if (!seenPc.has(pc)) {
        picked.push(item);
        seenPc.add(pc);
      }
    }
    // Fill any remaining string slots if still under stringCount
    for (const item of dedupedByMidi) {
      if (picked.length >= instrument.stringCount) break;
      if (!picked.includes(item)) picked.push(item);
    }
    limited = picked.sort((a, b) => a.midi - b.midi);
  }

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

    // Strictly deterministic open/low-fret preference (zero moving anchor!)
    for (const item of current) {
      if (item.fret === 0) {
        score -= 4.0;
      } else {
        score += item.fret * 2.2;
      }
      if (item.fret > 12) {
        score += (item.fret - 12) * 3.0;
      }
      // Subtle deterministic tie-breaker by string number
      score += item.string * 0.01;
    }

    // Prefer natural string ordering (lower pitches on thicker/higher-numbered strings)
    for (let i = 0; i < current.length; i++) {
      for (let j = i + 1; j < current.length; j++) {
        if (current[i].midi < current[j].midi && current[i].string < current[j].string) {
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
          originalMidi: item.originalMidi,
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
    originalMidi: a.originalMidi,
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
  _anchorFret = 0,
  autoOctaveFold = true
): TabNote[] {
  const mapped = mapMidiNotesToFrets(midis, instrument, 0, autoOctaveFold);
  return mapped
    .sort((a, b) => a.string - b.string)
    .map((m) => {
      const exactMidi = instrument.tuning[m.string - 1] + m.fret;
      return {
        id: createId('n'),
        string: m.string,
        fret: m.fret,
        midi: exactMidi,
        originalMidi: m.originalMidi ?? exactMidi,
        velocity,
        techniques: {},
      };
    });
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
 * Finds the best uniform octave shift (-24, -12, 0, +12, +24 semitones) for an entire song
 * so converting Guitar <-> Ukulele preserves ALL melodic intervals without per-note octave jumps!
 */
export function findOptimalOctaveShift(
  allMidis: number[],
  targetInstrument: TargetInstrument
): number {
  if (allMidis.length === 0) return 0;

  const { minMidi, maxMidi } = getInstrumentRange(targetInstrument);
  const highestOpen = Math.max(...targetInstrument.tuning);
  const comfortableMax = Math.min(maxMidi, highestOpen + 12); // Prefer frets 0..12
  const sweetCenter = (minMidi + comfortableMax) / 2;

  const candidates = [-24, -12, 0, 12, 24];
  let bestShift = 0;
  let bestScore = Infinity;

  for (const shift of candidates) {
    let outOfRange = 0;
    let aboveComfort = 0;
    let sum = 0;

    for (const m of allMidis) {
      const shifted = m + shift;
      sum += shifted;
      if (shifted < minMidi || shifted > maxMidi) {
        outOfRange++;
      } else if (shifted > comfortableMax) {
        aboveComfort++;
      }
    }

    const avg = sum / allMidis.length;
    // Heavy penalty for ANY out-of-range note (which would break melodic contour!),
    // moderate penalty for notes above fret 12, tiny tie-breaker preferring sweet center & shift=0.
    const score =
      outOfRange * 1000 +
      aboveComfort * 18 +
      Math.abs(avg - sweetCenter) * 0.4 +
      Math.abs(shift) * 0.05;

    if (score < bestScore) {
      bestScore = score;
      bestShift = shift;
    }
  }

  return bestShift;
}

/**
 * Re-maps an entire song's tablature to a different target fretted instrument
 * (e.g., instantly converting a Guitar 6-string tab to Ukulele 4-string tab or vice versa)
 * using uniform song-wide octave transposition so NO melody note jumps to the wrong octave!
 */
export function remapMeasuresToInstrument(
  measures: TabMeasure[],
  targetInstrument: TargetInstrument,
  autoOctaveFold = true
): TabMeasure[] {
  // 1. Collect all source pitches across the whole song to choose ONE clean uniform octave shift
  const allSourceMidis: number[] = [];
  for (const measure of measures) {
    for (const beat of measure.beats) {
      if (beat.isRest || beat.notes.length === 0) continue;
      const beatMidis = beat.notes
        .map((n) => n.originalMidi || n.midi)
        .sort((a, b) => a - b);
      // If converting a dense 5-6 string guitar chord down to a 4-string instrument,
      // evaluate octave fit on the upper playable voices so deep bass duplicates don't force fret 14+.
      const sampled =
        beatMidis.length > targetInstrument.stringCount
          ? beatMidis.slice(-targetInstrument.stringCount)
          : beatMidis;
      allSourceMidis.push(...sampled);
    }
  }

  const octaveShift = findOptimalOctaveShift(allSourceMidis, targetInstrument);

  return measures.map((measure) => ({
    ...measure,
    beats: measure.beats.map((beat) => {
      if (beat.isRest || beat.notes.length === 0) return beat;
      const rawMidis = beat.notes.map((n) => n.originalMidi || n.midi);
      const shiftedMidis = rawMidis.map((m) => m + octaveShift);
      const avgVel = Math.round(
        beat.notes.reduce((sum, n) => sum + n.velocity, 0) / beat.notes.length
      );
      const newNotes = buildTabNotesFromMidi(
        shiftedMidis,
        avgVel,
        targetInstrument,
        0,
        autoOctaveFold
      ).map((mappedNote) => ({
        ...mappedNote,
        // Keep the song's true unshifted source pitch in originalMidi so round-trip conversion
        // (e.g. Guitar -> Ukulele -> Guitar) returns cleanly to the exact original octave!
        originalMidi: (mappedNote.originalMidi ?? mappedNote.midi) - octaveShift,
      }));
      if (beat.notes.length === 1 && newNotes.length === 1) {
        newNotes[0].techniques = { ...beat.notes[0].techniques };
      }
      return {
        ...beat,
        notes: newNotes,
      };
    }),
  }));
}

/**
 * Computes natural musical GP5 duration value from a raw elapsed duration in milliseconds at given BPM.
 * Tuned so normal melodic piano taps produce comfortable 1/8 and 1/4 notes instead of frantic 1/16 runs.
 */
export function quantizeDurationFromMs(elapsedMs: number, bpm: number): NoteDurationValue {
  const quarterMs = 60000 / bpm;
  const ratio = elapsedMs / quarterMs;
  if (ratio >= 2.65) return -2; // Whole (1/1)
  if (ratio >= 1.38) return -1; // Half (1/2)
  if (ratio >= 0.56) return 0; // Quarter (1/4)
  if (ratio >= 0.24) return 1; // Eighth (1/8)
  return 2; // Sixteenth (1/16)
}

/**
 * Computes a musical rest duration for a genuine silent pause between two played melody notes,
 * or null if the gap is just a normal finger lift.
 */
export function quantizeRestFromMs(gapMs: number, bpm: number): NoteDurationValue | null {
  const quarterMs = 60000 / bpm;
  const ratio = gapMs / quarterMs;
  if (ratio < 0.9 || ratio > 4.8) return null;
  if (ratio >= 2.8) return -1; // Half rest
  if (ratio >= 1.45) return 0; // Quarter rest
  return 1; // Eighth rest
}

/**
 * Computes total musical length of a measure array in 16th-note steps.
 */
export function getMeasuresTotalSixteenths(measures: TabMeasure[]): number {
  let total = 0;
  for (const m of measures) {
    for (const b of m.beats) {
      total += getDurationSixteenths(b.duration, b.dotted);
    }
  }
  return total;
}

/**
 * Splits a positive number of 16th-note steps into standard musical rest beats.
 */
function buildRestBeatsForSteps(steps: number): TabBeat[] {
  const out: TabBeat[] = [];
  let rem = Math.max(0, Math.round(steps));
  const units: { size: number; dur: NoteDurationValue }[] = [
    { size: 16, dur: -2 },
    { size: 8, dur: -1 },
    { size: 4, dur: 0 },
    { size: 2, dur: 1 },
    { size: 1, dur: 2 },
  ];
  for (const u of units) {
    while (rem >= u.size) {
      out.push({
        id: createId('rest'),
        duration: u.dur,
        isRest: true,
        notes: [],
      });
      rem -= u.size;
    }
  }
  return out;
}

/**
 * Inserts or merges a live-recorded overdub beat at an exact 16th-note timeline position,
 * automatically padding intermediate gaps with rests so Track 2 stays 100% locked in sync
 * with Track 1 and the Drum Machine.
 */
export function insertBeatAtSixteenthStep(
  measures: TabMeasure[],
  targetStep: number,
  notes: TabNote[],
  duration: NoteDurationValue,
  chordLabel: string | undefined,
  ts: TimeSignature
): TabMeasure[] {
  const cap = getMeasureCapacitySixteenths(ts);
  const clampedTarget = Math.max(0, Math.round(targetStep));

  // Flatten existing beats into a clean sparse map keyed by start 16th-note offset
  const events = new Map<number, TabBeat>();
  let cursor = 0;
  for (const m of measures) {
    for (const b of m.beats) {
      if (!b.isRest && b.notes.length > 0) {
        events.set(cursor, {
          ...b,
          notes: [...b.notes],
        });
      }
      cursor += getDurationSixteenths(b.duration, b.dotted);
    }
  }

  // Merge if a note already sits at this exact quantized step, else place new beat
  const existing = events.get(clampedTarget);
  if (existing) {
    const mergedNotes = [...existing.notes];
    for (const n of notes) {
      if (!mergedNotes.some((e) => e.string === n.string && e.fret === n.fret)) {
        mergedNotes.push(n);
      }
    }
    events.set(clampedTarget, {
      ...existing,
      notes: mergedNotes,
      chordLabel: chordLabel ?? existing.chordLabel,
    });
  } else {
    events.set(clampedTarget, {
      id: createId('od'),
      duration,
      isRest: false,
      notes,
      chordLabel,
    });
  }

  // Rebuild clean bar-aligned TabMeasure[] from sorted events
  const sortedSteps = Array.from(events.keys()).sort((a, b) => a - b);
  const lastStep = sortedSteps[sortedSteps.length - 1] ?? 0;
  const lastBeatDur = getDurationSixteenths(events.get(lastStep)!.duration);
  const totalBars = Math.max(1, Math.ceil((lastStep + lastBeatDur) / cap));

  const rebuilt: TabMeasure[] = [];
  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * cap;
    const barEnd = barStart + cap;
    const barBeats: TabBeat[] = [];
    let pos = barStart;

    const barEventSteps = sortedSteps.filter((s) => s >= barStart && s < barEnd);
    for (let i = 0; i < barEventSteps.length; i++) {
      const evStep = barEventSteps[i];
      if (evStep > pos) {
        barBeats.push(...buildRestBeatsForSteps(evStep - pos));
        pos = evStep;
      }
      const ev = events.get(evStep)!;
      const nextStep = i + 1 < barEventSteps.length ? barEventSteps[i + 1] : barEnd;
      const maxFit = Math.max(1, nextStep - pos);
      const desired = getDurationSixteenths(ev.duration, ev.dotted);
      let finalDur: NoteDurationValue = ev.duration;
      if (desired > maxFit) {
        if (maxFit >= 8) finalDur = -1;
        else if (maxFit >= 4) finalDur = 0;
        else if (maxFit >= 2) finalDur = 1;
        else finalDur = 2;
      }
      barBeats.push({
        ...ev,
        duration: finalDur,
        dotted: false,
      });
      pos += getDurationSixteenths(finalDur);
    }

    if (pos < barEnd) {
      barBeats.push(...buildRestBeatsForSteps(barEnd - pos));
    }

    rebuilt.push({
      id: measures[bar]?.id ?? createId('m'),
      beats: barBeats,
    });
  }

  return rebuilt;
}

/**
 * Internal helper: packs a flat ordered list of beats cleanly into measures matching `ts`.
 */
function packFlatBeatsIntoMeasures(
  flatBeats: TabBeat[],
  existingMeasures: TabMeasure[],
  ts: TimeSignature
): TabMeasure[] {
  const cap = getMeasureCapacitySixteenths(ts);
  if (flatBeats.length === 0) {
    return [{ id: existingMeasures[0]?.id ?? createId('m'), beats: [] }];
  }

  const repacked: TabMeasure[] = [{ id: existingMeasures[0]?.id ?? createId('m'), beats: [] }];
  let currentUsed = 0;

  for (const b of flatBeats) {
    const size = getDurationSixteenths(b.duration, b.dotted);
    if (currentUsed > 0 && currentUsed + size > cap + 0.001) {
      const nextIdx = repacked.length;
      repacked.push({ id: existingMeasures[nextIdx]?.id ?? createId('m'), beats: [b] });
      currentUsed = size;
    } else {
      repacked[repacked.length - 1].beats.push(b);
      currentUsed += size;
      if (currentUsed >= cap - 0.001) {
        currentUsed = 0;
        const nextIdx = repacked.length;
        repacked.push({ id: existingMeasures[nextIdx]?.id ?? createId('m'), beats: [] });
      }
    }
  }

  // Remove trailing empty measure if we already have at least one populated measure
  while (repacked.length > 1 && repacked[repacked.length - 1].beats.length === 0) {
    repacked.pop();
  }

  return repacked;
}

/**
 * Updates a specific beat's musical duration (e.g. when the user releases a held piano key
 * or adjusts a note/rest duration in the inspector) and re-flows measures cleanly.
 */
export function updateBeatDurationInMeasures(
  measures: TabMeasure[],
  beatId: string,
  newDuration: NoteDurationValue,
  ts: TimeSignature
): TabMeasure[] {
  let found = false;
  const flatBeats: TabBeat[] = [];
  for (const m of measures) {
    for (const b of m.beats) {
      if (b.id === beatId) {
        found = true;
        flatBeats.push({ ...b, duration: newDuration, dotted: false });
      } else {
        flatBeats.push(b);
      }
    }
  }
  if (!found) return measures;
  return packFlatBeatsIntoMeasures(flatBeats, measures, ts);
}

/**
 * Inserts a new beat (e.g. a rest/silence) directly BEFORE or AFTER a specific beat ID,
 * and re-flows measures cleanly according to the active time signature.
 */
export function insertBeatRelativeInMeasures(
  measures: TabMeasure[],
  targetBeatId: string,
  position: 'before' | 'after',
  newBeat: TabBeat,
  ts: TimeSignature
): TabMeasure[] {
  const flatBeats: TabBeat[] = [];
  let inserted = false;
  for (const m of measures) {
    for (const b of m.beats) {
      if (b.id === targetBeatId && position === 'before') {
        flatBeats.push(newBeat);
        inserted = true;
      }
      flatBeats.push(b);
      if (b.id === targetBeatId && position === 'after') {
        flatBeats.push(newBeat);
        inserted = true;
      }
    }
  }
  if (!inserted) {
    flatBeats.push(newBeat);
  }
  return packFlatBeatsIntoMeasures(flatBeats, measures, ts);
}

/**
 * Removes a beat by ID and cleanly re-packs remaining beats into measures.
 */
export function deleteBeatByIdInMeasures(
  measures: TabMeasure[],
  beatId: string,
  ts: TimeSignature
): TabMeasure[] {
  const flatBeats: TabBeat[] = [];
  for (const m of measures) {
    for (const b of m.beats) {
      if (b.id !== beatId) {
        flatBeats.push(b);
      }
    }
  }
  return packFlatBeatsIntoMeasures(flatBeats, measures, ts);
}

/**
 * Re-packs all beats in a measure array into a new TimeSignature (e.g. 4/4 -> 3/4 or 6/8).
 */
export function repackMeasuresToTimeSignature(
  measures: TabMeasure[],
  ts: TimeSignature
): TabMeasure[] {
  const flatBeats: TabBeat[] = [];
  for (const m of measures) {
    for (const b of m.beats) {
      flatBeats.push(b);
    }
  }
  return packFlatBeatsIntoMeasures(flatBeats, measures, ts);
}
