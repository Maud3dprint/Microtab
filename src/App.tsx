import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AudioClipTrack,
  ColorDisplayMode,
  CustomSamplerInstrument,
  DrumSettings,
  NoteDurationValue,
  SongProject,
  SongTrack,
  SoundPreset,
  TabBeat,
  TargetInstrumentId,
  TimeSignature,
} from './types/music';
import {
  DRUM_LANES,
  TRACK_COLORS,
  buildCustomSamplerPreset,
  createDefaultDrumSettings,
  getDurationSixteenths,
  getSoundPreset,
  getTargetInstrument,
} from './data/instruments';
import { audioEngine } from './engine/audioEngine';
import {
  appendBeatToMeasures,
  buildTabNotesFromMidi,
  createId,
  deleteBeatByIdInMeasures,
  detectChordName,
  getMeasuresTotalSixteenths,
  insertBeatAtSixteenthStep,
  insertBeatRelativeInMeasures,
  quantizeDurationFromMs,
  quantizeRestFromMs,
  remapMeasuresToInstrument,
  repackMeasuresToTimeSignature,
  updateBeatDurationInMeasures,
} from './engine/tabMapper';
import { StudioTopBar } from './components/StudioTopBar';
import { LiveTabCanvas } from './components/LiveTabCanvas';
import { TabletPianoKeyboard } from './components/TabletPianoKeyboard';
import { InteractiveFretboard } from './components/InteractiveFretboard';
import { SoundPickerModal } from './components/SoundPickerModal';
import { ProjectsModal } from './components/ProjectsModal';
import { ExportGP5Modal } from './components/ExportGP5Modal';
import { DrumMachineModal } from './components/DrumMachineModal';
import { TracksModal } from './components/TracksModal';
import { MicrophoneModal } from './components/MicrophoneModal';

const STORAGE_KEY = 'microtab_dark_projects_v2';

const AZERTY_KEY_MAP: Record<string, number> = {
  q: 0,
  z: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
  m: 16,
  ù: 17,
};

function normalizeProject(raw: SongProject): SongProject {
  const drums: DrumSettings = raw.drums ?? createDefaultDrumSettings();
  const audioClips: AudioClipTrack[] = Array.isArray(raw.audioClips) ? raw.audioClips : [];
  const customSamplers: CustomSamplerInstrument[] = Array.isArray(raw.customSamplers)
    ? raw.customSamplers
    : [];

  let tracks: SongTrack[];
  if (Array.isArray(raw.tracks) && raw.tracks.length > 0) {
    tracks = raw.tracks;
  } else {
    const preset = getSoundPreset(raw.soundPresetId);
    tracks = [
      {
        id: 'track_1',
        name: preset.name.split(' ')[0] || 'Piste 1',
        soundPresetId: raw.soundPresetId,
        targetInstrumentId: raw.targetInstrumentId,
        measures: raw.measures?.length ? raw.measures : [{ id: createId('m'), beats: [] }],
        muted: false,
        volume: 0.9,
        color: TRACK_COLORS[0],
      },
    ];
  }

  const activeTrack = tracks.find((t) => t.id === raw.activeTrackId) ?? tracks[0];

  return {
    ...raw,
    tracks,
    activeTrackId: activeTrack.id,
    audioClips,
    customSamplers,
    drums,
    soundPresetId: activeTrack.soundPresetId,
    targetInstrumentId: activeTrack.targetInstrumentId,
    measures: activeTrack.measures,
  };
}

function createStarterFingerstyleSong(): SongProject {
  const starterMeasures = [
    {
      id: 'sm1',
      beats: [
        { id: 'sb1', duration: 1 as NoteDurationValue, isRest: false, chordLabel: 'C', notes: [{ id: 'sn1', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 52, techniques: {} }] },
        { id: 'sb2', duration: 1 as NoteDurationValue, isRest: false, notes: [{ id: 'sn2', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 84, techniques: {} }] },
        { id: 'sb3', duration: 1 as NoteDurationValue, isRest: false, notes: [{ id: 'sn3', string: 4, fret: 0, midi: 67, originalMidi: 67, velocity: 88, techniques: {} }] },
        { id: 'sb4', duration: 0 as NoteDurationValue, isRest: false, notes: [{ id: 'sn4', string: 1, fret: 3, midi: 72, originalMidi: 72, velocity: 118, techniques: {} }] },
        { id: 'sb5', duration: 1 as NoteDurationValue, isRest: false, chordLabel: 'G', notes: [{ id: 'sn5', string: 3, fret: 2, midi: 62, originalMidi: 62, velocity: 54, techniques: {} }] },
        { id: 'sb6', duration: 1 as NoteDurationValue, isRest: false, notes: [{ id: 'sn6', string: 2, fret: 3, midi: 67, originalMidi: 67, velocity: 86, techniques: {} }] },
        { id: 'sb7', duration: 0 as NoteDurationValue, isRest: false, notes: [{ id: 'sn7', string: 1, fret: 2, midi: 71, originalMidi: 71, velocity: 116, techniques: {} }] },
      ],
    },
    {
      id: 'sm2',
      beats: [
        { id: 'sb9', duration: 1 as NoteDurationValue, isRest: false, chordLabel: 'Am', notes: [{ id: 'sn9', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 52, techniques: {} }] },
        { id: 'sb10', duration: 1 as NoteDurationValue, isRest: false, notes: [{ id: 'sn10', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 86, techniques: {} }] },
        { id: 'sb11', duration: 1 as NoteDurationValue, isRest: false, notes: [{ id: 'sn11', string: 1, fret: 0, midi: 69, originalMidi: 69, velocity: 90, techniques: {} }] },
        { id: 'sb12', duration: 0 as NoteDurationValue, isRest: false, notes: [{ id: 'sn12', string: 1, fret: 3, midi: 72, originalMidi: 72, velocity: 118, techniques: {} }] },
        { id: 'sb13', duration: 1 as NoteDurationValue, isRest: false, chordLabel: 'F', notes: [{ id: 'sn13', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 54, techniques: {} }] },
        { id: 'sb14', duration: 1 as NoteDurationValue, isRest: false, notes: [{ id: 'sn14', string: 2, fret: 1, midi: 65, originalMidi: 65, velocity: 88, techniques: {} }] },
        { id: 'sb15', duration: 0 as NoteDurationValue, isRest: false, notes: [{ id: 'sn15', string: 1, fret: 0, midi: 69, originalMidi: 69, velocity: 96, techniques: {} }] },
      ],
    },
  ];

  return normalizeProject({
    id: 'starter-uku-fingerstyle',
    title: 'Fingerstyle Ukulélé (C - G - Am - F)',
    artist: '',
    album: '',
    tabAuthor: 'MicroTab',
    tempo: 92,
    timeSignature: { numerator: 4, denominator: 4 },
    soundPresetId: 'grand_piano',
    targetInstrumentId: 'ukulele_std',
    updatedAt: Date.now(),
    measures: starterMeasures,
  });
}

function createEmptySong(targetId: TargetInstrumentId = 'ukulele_std'): SongProject {
  return normalizeProject({
    id: createId('song'),
    title: 'Nouvelle composition',
    artist: '',
    album: '',
    tabAuthor: 'MicroTab',
    tempo: 96,
    timeSignature: { numerator: 4, denominator: 4 },
    soundPresetId: 'grand_piano',
    targetInstrumentId: targetId,
    measures: [{ id: createId('m'), beats: [] }],
    updatedAt: Date.now(),
  });
}

function loadSavedProjects(): SongProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createStarterFingerstyleSong()];
    const parsed = JSON.parse(raw) as SongProject[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(normalizeProject);
    }
    return [createStarterFingerstyleSong()];
  } catch {
    return [createStarterFingerstyleSong()];
  }
}

function buildTrackStepMap(track: SongTrack) {
  const map = new Map<
    number,
    { beat: TabBeat; measureIndex: number; beatIndex: number; durationSteps: number }
  >();
  let step = 0;
  track.measures.forEach((m, mIdx) => {
    m.beats.forEach((b, bIdx) => {
      const durSteps = Math.max(1, Math.round(getDurationSixteenths(b.duration, b.dotted)));
      map.set(step, { beat: b, measureIndex: mIdx, beatIndex: bIdx, durationSteps: durSteps });
      step += durSteps;
    });
  });
  return { map, totalSteps: step };
}

export default function App() {
  const [savedSongs, setSavedSongs] = useState<SongProject[]>(() => loadSavedProjects());
  const [song, setSong] = useState<SongProject>(() => loadSavedProjects()[0]);
  const [undoStack, setUndoStack] = useState<SongProject[]>([]);

  // Modals
  const [soundsOpen, setSoundsOpen] = useState(false);
  const [soundTargetTrackId, setSoundTargetTrackId] = useState<string | null>(null);
  const [tracksOpen, setTracksOpen] = useState(false);
  const [drumsOpen, setDrumsOpen] = useState(false);
  const [micOpen, setMicOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Studio States
  const [isRecording, setIsRecording] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isOverdubbing, setIsOverdubbing] = useState(false);
  const [overdubCountIn, setOverdubCountIn] = useState<number | null>(null);
  const [playingPosition, setPlayingPosition] = useState<{
    measureIndex: number;
    beatIndex: number;
  } | null>(null);
  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [velocitySensitivity, setVelocitySensitivity] = useState<'height' | 'fixed'>('fixed');
  const [holdDurationAuto, setHoldDurationAuto] = useState(false);
  const [colorMode, setColorMode] = useState<ColorDisplayMode>('notes');
  const [baseOctave, setBaseOctave] = useState(() => {
    const initial = loadSavedProjects()[0];
    return getSoundPreset(initial.soundPresetId).defaultOctave;
  });
  const [selectedDuration, setSelectedDuration] = useState<NoteDurationValue>(0);
  const [playSurface, setPlaySurface] = useState<'piano' | 'guitar' | 'ukulele'>('piano');
  const [pressedKeys, setPressedKeys] = useState<Map<number, number>>(new Map());
  const [pressedFrets, setPressedFrets] = useState<Set<string>>(new Set());
  const [masterVolume, setMasterVolume] = useState(0.86);
  const [reverbMix, setReverbMix] = useState(0.22);
  const [isSoundLoading, setIsSoundLoading] = useState(false);

  // Low-latency refs
  const songRef = useRef(song);
  songRef.current = song;
  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;
  const isOverdubbingRef = useRef(isOverdubbing);
  isOverdubbingRef.current = isOverdubbing;
  const holdDurationAutoRef = useRef(holdDurationAuto);
  holdDurationAutoRef.current = holdDurationAuto;
  const overdubActiveStartMsRef = useRef<number | null>(null);
  const selectedDurationRef = useRef(selectedDuration);
  selectedDurationRef.current = selectedDuration;
  const metronomeEnabledRef = useRef(metronomeEnabled);
  metronomeEnabledRef.current = metronomeEnabled;

  // Multi-finger chord capture buffer, hold-duration tracker & real melody rhythm tracker
  const lastCapturedBeatRef = useRef<{
    beatId: string;
    startedAt: number;
    releasedAt: number | null;
    duration: NoteDurationValue;
  } | null>(null);
  const pendingCaptureRef = useRef<{
    midis: number[];
    velocities: number[];
    explicitFrets: { string: number; fret: number; midi: number }[];
    overdubStep: number | null;
    startedAt: number | null;
    releasedAt: number | null;
  }>({
    midis: [],
    velocities: [],
    explicitFrets: [],
    overdubStep: null,
    startedAt: null,
    releasedAt: null,
  });

  // Tracks active held notes -> the committed beatId so releasing stretches/updates duration!
  const activeHeldBeatsRef = useRef<
    Map<number, { beatId: string; startedAt: number; overdubStep: number | null }>
  >(new Map());

  const captureTimerRef = useRef<number | null>(null);
  const transportIntervalRef = useRef<number | null>(null);
  const countInTimersRef = useRef<number[]>([]);
  const metronomeTimerRef = useRef<number | null>(null);

  const tracks = useMemo(() => song.tracks ?? [], [song.tracks]);
  const audioClips = useMemo(() => song.audioClips ?? [], [song.audioClips]);
  const customSamplers = useMemo(() => song.customSamplers ?? [], [song.customSamplers]);
  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === song.activeTrackId) ?? tracks[0],
    [tracks, song.activeTrackId]
  );
  const drums = useMemo(
    () => song.drums ?? createDefaultDrumSettings(),
    [song.drums]
  );

  // Resolve either a built-in SoundFont preset OR a user's custom microphone sampler!
  const resolveSoundPreset = useCallback(
    (presetId: string, samplersList: CustomSamplerInstrument[] = customSamplers): SoundPreset => {
      if (presetId.startsWith('custom:')) {
        const found = samplersList.find((s) => `custom:${s.id}` === presetId);
        if (found) return buildCustomSamplerPreset(found);
      }
      return getSoundPreset(presetId);
    },
    [customSamplers]
  );

  const soundPreset = useMemo(
    () => resolveSoundPreset(song.soundPresetId, customSamplers),
    [song.soundPresetId, customSamplers, resolveSoundPreset]
  );
  const targetInstrument = useMemo(
    () => getTargetInstrument(song.targetInstrumentId),
    [song.targetInstrumentId]
  );

  // Register any stored custom microphone samplers into audioEngine
  useEffect(() => {
    for (const smp of customSamplers) {
      void audioEngine.registerCustomSampler(smp);
    }
  }, [customSamplers]);

  useEffect(() => {
    return audioEngine.subscribeLoading((loading) => setIsSoundLoading(loading));
  }, []);

  useEffect(() => {
    audioEngine.setPreset(soundPreset);
  }, [soundPreset]);

  useEffect(() => {
    audioEngine.setDrumVolume(drums.volume);
  }, [drums.volume]);

  // Warm up active studio SoundFont + core Piano & Guitar HD samples on first gesture
  useEffect(() => {
    const warmUp = () => {
      const current = songRef.current;
      void audioEngine.preloadPreset(current.soundPresetId);
      // Pre-warm core favorites gently in the background so switching is instant
      window.setTimeout(() => {
        void audioEngine.preloadPreset('grand_piano');
        void audioEngine.preloadPreset('steel_guitar');
        void audioEngine.preloadPreset('nylon_guitar');
      }, 900);
      if (current.drums?.enabled) {
        void audioEngine.preloadDrumKit(current.drums.kitId);
      }
      for (const smp of current.customSamplers ?? []) {
        void audioEngine.registerCustomSampler(smp);
      }
    };
    window.addEventListener('pointerdown', warmUp, { once: true, passive: true });
    window.addEventListener('keydown', warmUp, { once: true });
    return () => {
      window.removeEventListener('pointerdown', warmUp);
      window.removeEventListener('keydown', warmUp);
    };
  }, []);

  // Attempt automatic landscape lock when supported
  useEffect(() => {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (type: string) => Promise<void>;
    };
    if (orientation && typeof orientation.lock === 'function') {
      void orientation.lock('landscape').catch(() => {});
    }
  }, []);

  // Auto-save to localStorage
  useEffect(() => {
    setSavedSongs((prev) => {
      const idx = prev.findIndex((s) => s.id === song.id);
      const updated = { ...song, updatedAt: Date.now() };
      const next =
        idx >= 0 ? prev.map((s, i) => (i === idx ? updated : s)) : [updated, ...prev];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 60)));
      } catch {
        // Ignore quota errors if very large voice clips exist
      }
      return next;
    });
  }, [song]);

  const commitSongMutation = useCallback((updater: (prev: SongProject) => SongProject) => {
    setSong((prev) => {
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return normalizeProject(updater(prev));
    });
  }, []);

  const updateActiveTrack = useCallback(
    (trackUpdater: (tr: SongTrack) => SongTrack, recordUndo = true) => {
      const apply = (prev: SongProject): SongProject => {
        const list = prev.tracks ?? [];
        const actId = prev.activeTrackId ?? list[0]?.id;
        const nextTracks = list.map((tr) => (tr.id === actId ? trackUpdater(tr) : tr));
        return normalizeProject({ ...prev, tracks: nextTracks, activeTrackId: actId });
      };
      if (recordUndo) {
        commitSongMutation(apply);
      } else {
        setSong(apply);
      }
    },
    [commitSongMutation]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setSong(normalizeProject(previous));
      return stack.slice(0, -1);
    });
  }, []);

  const stopPlayback = useCallback(() => {
    if (transportIntervalRef.current !== null) {
      window.clearInterval(transportIntervalRef.current);
      transportIntervalRef.current = null;
    }
    countInTimersRef.current.forEach((id) => window.clearTimeout(id));
    countInTimersRef.current = [];
    overdubActiveStartMsRef.current = null;
    audioEngine.stopAll();
    setIsPlaying(false);
    setIsOverdubbing(false);
    setOverdubCountIn(null);
    setPlayingPosition(null);
    setPressedKeys(new Map());
    setPressedFrets(new Set());
  }, []);

  // Flush captured keys or exact fretboard touches (with immediate initial beat creation + hold-duration tracking!)
  const flushCapturedNotes = useCallback(() => {
    const { midis, velocities, explicitFrets, overdubStep, startedAt, releasedAt } =
      pendingCaptureRef.current;
    pendingCaptureRef.current = {
      midis: [],
      velocities: [],
      explicitFrets: [],
      overdubStep: null,
      startedAt: null,
      releasedAt: null,
    };
    captureTimerRef.current = null;

    if (midis.length === 0) return;

    const currentSong = songRef.current;
    const inst = getTargetInstrument(currentSong.targetInstrumentId);
    const avgVelocity = Math.round(
      velocities.reduce((sum, v) => sum + v, 0) / Math.max(1, velocities.length)
    );

    // If user tapped directly on the Interactive Guitar / Ukulele Fretboard, preserve EXACT string & fret!
    const notes =
      explicitFrets.length > 0
        ? Array.from(
            explicitFrets
              .reduce((acc, item) => {
                acc.set(item.string, item);
                return acc;
              }, new Map<number, { string: number; fret: number; midi: number }>())
              .values()
          )
            .sort((a, b) => a.string - b.string)
            .map((item) => ({
              id: createId('n'),
              string: item.string,
              fret: item.fret,
              midi: item.midi,
              originalMidi: item.midi,
              velocity: avgVelocity,
              techniques: {},
            }))
        : buildTabNotesFromMidi(midis, avgVelocity, inst, 0, true);

    if (notes.length === 0) return;

    const chord = detectChordName(midis);
    const beatId = createId('b');
    const nowTime = startedAt ?? performance.now();
    const quarterMs = 60000 / currentSong.tempo;

    // Determine initial duration (default to a natural 1/4 beat for melodies, or exact hold length!)
    let initialDuration: NoteDurationValue = selectedDurationRef.current;
    if (holdDurationAutoRef.current && startedAt !== null) {
      if (releasedAt !== null) {
        const heldMs = Math.max(90, releasedAt - startedAt);
        // A normal short finger tap starts as a clean 1/8 or 1/4 — never frantic 1/16!
        const quantized = quantizeDurationFromMs(heldMs, currentSong.tempo);
        initialDuration = quantized === 2 ? 1 : quantized;
      } else {
        // Still holding -> start at 1/4 and refine dynamically on release or next note!
        initialDuration = 0;
        for (const m of midis) {
          activeHeldBeatsRef.current.set(m, {
            beatId,
            startedAt,
            overdubStep,
          });
        }
      }
    }

    if (overdubStep !== null) {
      lastCapturedBeatRef.current = null;
      updateActiveTrack((tr) => ({
        ...tr,
        measures: insertBeatAtSixteenthStep(
          tr.measures,
          overdubStep,
          notes,
          initialDuration,
          chord,
          currentSong.timeSignature
        ),
      }));
      return;
    }

    // Preserve authentic piano melody rhythm!
    // Look at the real time elapsed since the previous played note in this phrase.
    const prevBeat = lastCapturedBeatRef.current;
    let prevBeatUpdatedDur: NoteDurationValue | null = null;
    let insertedRestDur: NoteDurationValue | null = null;

    if (holdDurationAutoRef.current && prevBeat) {
      const onsetMs = Math.max(60, nowTime - prevBeat.startedAt);
      // Only link rhythm if user is continuing a phrase within ~2.6 seconds
      if (onsetMs < 2600) {
        const gapMs =
          prevBeat.releasedAt !== null ? Math.max(0, nowTime - prevBeat.releasedAt) : 0;

        if (gapMs >= quarterMs * 0.92) {
          // User paused intentionally between phrases -> keep previous note & add a clean rest!
          insertedRestDur = quantizeRestFromMs(gapMs, currentSong.tempo);
        } else {
          // User played continuously -> adjust previous note to match their real note-to-note rhythm!
          const stepDur = quantizeDurationFromMs(onsetMs, currentSong.tempo);
          if (stepDur !== prevBeat.duration) {
            prevBeatUpdatedDur = stepDur;
          }
        }
      }
    }

    lastCapturedBeatRef.current = {
      beatId,
      startedAt: nowTime,
      releasedAt,
      duration: initialDuration,
    };

    const newBeat: TabBeat = {
      id: beatId,
      duration: initialDuration,
      isRest: false,
      notes,
      chordLabel: chord,
    };

    updateActiveTrack((tr) => {
      let nextMeasures = tr.measures;

      if (prevBeat && prevBeatUpdatedDur !== null) {
        nextMeasures = updateBeatDurationInMeasures(
          nextMeasures,
          prevBeat.beatId,
          prevBeatUpdatedDur,
          currentSong.timeSignature
        );
      }

      if (insertedRestDur !== null) {
        const restBeat: TabBeat = {
          id: createId('rest'),
          duration: insertedRestDur,
          isRest: true,
          notes: [],
        };
        const restRes = appendBeatToMeasures(
          nextMeasures,
          restBeat,
          currentSong.timeSignature,
          Math.max(0, nextMeasures.length - 1),
          null
        );
        nextMeasures = restRes.measures;
      }

      const lastMeasureIdx = Math.max(0, nextMeasures.length - 1);
      const res = appendBeatToMeasures(
        nextMeasures,
        newBeat,
        currentSong.timeSignature,
        lastMeasureIdx,
        null
      );
      return { ...tr, measures: res.measures };
    });
  }, [updateActiveTrack]);

  const handleKeyDown = useCallback(
    (midi: number, velocity = 86) => {
      // Play the true authentic pitch of the pressed piano key for the chosen instrument!
      const now = performance.now();
      audioEngine.noteOn(midi, velocity);
      setPressedKeys((prev) => {
        const next = new Map(prev);
        next.set(midi, velocity);
        return next;
      });

      const canWriteOverdub =
        isOverdubbingRef.current && overdubActiveStartMsRef.current !== null;

      if (canWriteOverdub || isRecordingRef.current) {
        if (pendingCaptureRef.current.startedAt === null) {
          pendingCaptureRef.current.startedAt = now;
          pendingCaptureRef.current.releasedAt = null;
        }

        if (canWriteOverdub && pendingCaptureRef.current.overdubStep === null) {
          const sixteenthMs = (60000 / songRef.current.tempo) / 4;
          const elapsed = Math.max(0, now - overdubActiveStartMsRef.current!);
          const quantGrid = selectedDurationRef.current === 2 ? 1 : 2;
          const rawStep = Math.round(elapsed / sixteenthMs / quantGrid) * quantGrid;
          pendingCaptureRef.current.overdubStep = Math.max(0, rawStep);
        }

        pendingCaptureRef.current.midis.push(midi);
        pendingCaptureRef.current.velocities.push(velocity);
        if (captureTimerRef.current !== null) {
          window.clearTimeout(captureTimerRef.current);
        }
        // Tight 26ms chord window so quick sequential melody notes stay cleanly separated!
        captureTimerRef.current = window.setTimeout(
          flushCapturedNotes,
          canWriteOverdub ? 28 : 26
        );
      }
    },
    [flushCapturedNotes]
  );

  const handleKeyUp = useCallback(
    (midi: number) => {
      const now = performance.now();
      audioEngine.noteOff(midi);
      setPressedKeys((prev) => {
        const next = new Map(prev);
        next.delete(midi);
        return next;
      });

      // Record release timestamp if chord buffer hasn't flushed yet
      if (pendingCaptureRef.current.midis.includes(midi)) {
        pendingCaptureRef.current.releasedAt = now;
      }

      // Hold-duration auto update: stretch/update the beat duration based on how long the key was held!
      const heldInfo = activeHeldBeatsRef.current.get(midi);
      if (heldInfo) {
        for (const [k, v] of activeHeldBeatsRef.current.entries()) {
          if (v.beatId === heldInfo.beatId) {
            activeHeldBeatsRef.current.delete(k);
          }
        }

        if (lastCapturedBeatRef.current?.beatId === heldInfo.beatId) {
          lastCapturedBeatRef.current.releasedAt = now;
        }

        if (holdDurationAutoRef.current && heldInfo.overdubStep === null) {
          const heldMs = Math.max(90, now - heldInfo.startedAt);
          const rawDur = quantizeDurationFromMs(heldMs, songRef.current.tempo);
          const finalDur: NoteDurationValue = rawDur === 2 ? 1 : rawDur;
          if (lastCapturedBeatRef.current?.beatId === heldInfo.beatId) {
            lastCapturedBeatRef.current.duration = finalDur;
          }
          if (finalDur !== 0) {
            updateActiveTrack(
              (tr) => ({
                ...tr,
                measures: updateBeatDurationInMeasures(
                  tr.measures,
                  heldInfo.beatId,
                  finalDur,
                  songRef.current.timeSignature
                ),
              }),
              false
            );
          }
        }
      }
    },
    [updateActiveTrack]
  );

  // Direct Interactive Guitar / Ukulele Fretboard handlers — exact string & fret!
  const handleFretDown = useCallback(
    (stringNum: number, fret: number, midi: number, velocity = 96) => {
      const now = performance.now();
      audioEngine.noteOn(midi, velocity);
      const fretKey = `${stringNum}-${fret}`;
      setPressedFrets((prev) => {
        const next = new Set(prev);
        next.add(fretKey);
        return next;
      });
      setPressedKeys((prev) => {
        const next = new Map(prev);
        next.set(midi, velocity);
        return next;
      });

      const canWriteOverdub =
        isOverdubbingRef.current && overdubActiveStartMsRef.current !== null;

      if (canWriteOverdub || isRecordingRef.current) {
        if (pendingCaptureRef.current.startedAt === null) {
          pendingCaptureRef.current.startedAt = now;
          pendingCaptureRef.current.releasedAt = null;
        }

        if (canWriteOverdub && pendingCaptureRef.current.overdubStep === null) {
          const sixteenthMs = (60000 / songRef.current.tempo) / 4;
          const elapsed = Math.max(0, now - overdubActiveStartMsRef.current!);
          const quantGrid = selectedDurationRef.current === 2 ? 1 : 2;
          const rawStep = Math.round(elapsed / sixteenthMs / quantGrid) * quantGrid;
          pendingCaptureRef.current.overdubStep = Math.max(0, rawStep);
        }

        pendingCaptureRef.current.midis.push(midi);
        pendingCaptureRef.current.velocities.push(velocity);
        pendingCaptureRef.current.explicitFrets.push({ string: stringNum, fret, midi });
        if (captureTimerRef.current !== null) {
          window.clearTimeout(captureTimerRef.current);
        }
        captureTimerRef.current = window.setTimeout(
          flushCapturedNotes,
          canWriteOverdub ? 34 : 32
        );
      }
    },
    [flushCapturedNotes]
  );

  const handleFretUp = useCallback(
    (stringNum: number, fret: number, midi: number) => {
      const fretKey = `${stringNum}-${fret}`;
      setPressedFrets((prev) => {
        const next = new Set(prev);
        next.delete(fretKey);
        return next;
      });
      handleKeyUp(midi);
    },
    [handleKeyUp]
  );

  const handleSelectPlaySurface = useCallback(
    (surface: 'piano' | 'guitar' | 'ukulele') => {
      lastCapturedBeatRef.current = null;
      setPlaySurface(surface);

      if (surface === 'guitar') {
        const curSong = songRef.current;
        const curInst = getTargetInstrument(curSong.targetInstrumentId);
        const curPreset = resolveSoundPreset(curSong.soundPresetId, curSong.customSamplers ?? []);
        const nextSoundId =
          curPreset.category === 'guitars' ? curSong.soundPresetId : 'steel_guitar';
        const nextTabId: TargetInstrumentId =
          curInst.family === 'guitar' ? curSong.targetInstrumentId : 'guitar_std';
        const nextInst = getTargetInstrument(nextTabId);
        void audioEngine.preloadPreset(nextSoundId);
        setBaseOctave(3);
        updateActiveTrack(
          (tr) => ({
            ...tr,
            soundPresetId: nextSoundId,
            targetInstrumentId: nextTabId,
            measures:
              tr.targetInstrumentId !== nextTabId
                ? remapMeasuresToInstrument(tr.measures, nextInst, true, tr.targetInstrumentId)
                : tr.measures,
          }),
          false
        );
      } else if (surface === 'ukulele') {
        const curSong = songRef.current;
        const curInst = getTargetInstrument(curSong.targetInstrumentId);
        const nextSoundId = 'ukulele_soprano';
        const nextTabId: TargetInstrumentId =
          curInst.family === 'ukulele' ? curSong.targetInstrumentId : 'ukulele_std';
        const nextInst = getTargetInstrument(nextTabId);
        void audioEngine.preloadPreset(nextSoundId);
        setBaseOctave(4);
        updateActiveTrack(
          (tr) => ({
            ...tr,
            soundPresetId: nextSoundId,
            targetInstrumentId: nextTabId,
            measures:
              tr.targetInstrumentId !== nextTabId
                ? remapMeasuresToInstrument(tr.measures, nextInst, true, tr.targetInstrumentId)
                : tr.measures,
          }),
          false
        );
      }
    },
    [resolveSoundPreset, updateActiveTrack]
  );

  /**
   * Synchronized Multi-Track + Studio Drums + Microphone Audio Clips Transport!
   */
  const startTransport = useCallback(
    (mode: 'play' | 'overdub' | 'backing_only') => {
      stopPlayback();

      const currentSong = songRef.current;
      const allTracks = currentSong.tracks ?? [];
      const currentClips = currentSong.audioClips ?? [];
      const currentSamplers = currentSong.customSamplers ?? [];
      const currentDrums = currentSong.drums ?? createDefaultDrumSettings();
      const activeId = currentSong.activeTrackId ?? allTracks[0]?.id;

      for (const tr of allTracks) {
        if (!tr.muted) {
          void audioEngine.preloadPreset(tr.soundPresetId);
        }
      }
      if (currentDrums.enabled) {
        void audioEngine.preloadDrumKit(currentDrums.kitId);
      }

      const maxTrackSteps = allTracks.reduce(
        (max, tr) => Math.max(max, getMeasuresTotalSixteenths(tr.measures)),
        0
      );

      const sixteenthMs = (60000 / currentSong.tempo) / 4;
      const maxClipSteps = currentClips
        .filter((c) => !c.muted)
        .reduce((max, c) => Math.max(max, Math.ceil((c.durationSec * 1000) / sixteenthMs)), 0);

      const maxContentSteps = Math.max(maxTrackSteps, maxClipSteps);

      if (mode === 'play' && maxContentSteps === 0 && !currentDrums.enabled) {
        return;
      }

      const barSteps = Math.max(
        1,
        Math.round((currentSong.timeSignature.numerator * 16) / currentSong.timeSignature.denominator)
      );

      const totalPlaySteps =
        maxContentSteps > 0
          ? Math.ceil(maxContentSteps / barSteps) * barSteps
          : barSteps * 2;

      const launchClock = () => {
        let step = 0;
        if (mode === 'overdub') {
          overdubActiveStartMsRef.current = performance.now();
        }

        // Launch all unmuted microphone audio clips at t = 0 right in sync!
        for (const clip of currentClips) {
          if (!clip.muted) {
            void audioEngine.playAudioClip(clip.id, clip.dataUrl, clip.volume, 0);
          }
        }

        const tick = () => {
          const liveSong = songRef.current;
          const liveDrums = liveSong.drums ?? createDefaultDrumSettings();

          if (mode === 'play' && step >= totalPlaySteps) {
            stopPlayback();
            return;
          }

          // 1. Studio Drum Machine
          if (liveDrums.enabled) {
            const drumStep = step % 16;
            for (const lane of DRUM_LANES) {
              if (liveDrums.steps[lane.id]?.[drumStep]) {
                const vel = drumStep % 4 === 0 ? 110 : 90;
                audioEngine.playDrumHit(lane.id, liveDrums.kitId, vel);
              }
            }
          }

          // 2. Metronome when enabled
          if (metronomeEnabledRef.current && step % 4 === 0) {
            audioEngine.playMetronomeClick(step % barSteps === 0);
          }

          // 3. Play all unmuted instrument tracks in sync
          const liveTracks = liveSong.tracks ?? [];
          for (const tr of liveTracks) {
            if (tr.muted) continue;
            if (mode === 'overdub' && tr.id === activeId) continue;

            const trInfo = buildTrackStepMap(tr);
            if (trInfo.totalSteps === 0) continue;

            const lookupStep =
              mode !== 'play' && totalPlaySteps > 0 ? step % totalPlaySteps : step;
            const entry = trInfo.map.get(lookupStep);
            if (!entry) continue;

            if (tr.id === activeId && mode === 'play') {
              setPlayingPosition({
                measureIndex: entry.measureIndex,
                beatIndex: entry.beatIndex,
              });
            }

            if (!entry.beat.isRest && entry.beat.notes.length > 0) {
              const preset = resolveSoundPreset(tr.soundPresetId, currentSamplers);
              const trInst = getTargetInstrument(tr.targetInstrumentId);
              const beatMs = entry.durationSteps * sixteenthMs;
              const activeMap = new Map<number, number>();
              const activeFretSet = new Set<string>();
              entry.beat.notes.forEach((n, nIdx) => {
                const openPitch = trInst.tuning[n.string - 1];
                const playMidi = openPitch !== undefined ? openPitch + n.fret : n.midi;
                if (tr.id === activeId && mode === 'play') {
                  activeMap.set(playMidi, n.velocity);
                  activeFretSet.add(`${n.string}-${n.fret}`);
                }
                const isPluckedOrPiano =
                  preset.engine === 'piano' ||
                  preset.engine === 'epiano' ||
                  preset.engine === 'nylon_guitar' ||
                  preset.engine === 'steel_guitar' ||
                  preset.engine === 'electric_clean' ||
                  preset.engine === 'ukulele' ||
                  preset.engine === 'harp';
                const durSec = Math.max(
                  0.24,
                  (beatMs / 1000) *
                    (n.techniques.letRing ? 1.65 : isPluckedOrPiano ? 1.15 : 0.95)
                );
                audioEngine.playScheduledNote(
                  playMidi,
                  durSec,
                  n.techniques.deadNote ? 42 : n.velocity,
                  preset,
                  nIdx * 0.01,
                  tr.volume
                );
              });
              if (tr.id === activeId && mode === 'play') {
                setPressedKeys(activeMap);
                setPressedFrets(activeFretSet);
              }
            } else if (tr.id === activeId && mode === 'play') {
              setPressedKeys(new Map());
              setPressedFrets(new Set());
            }
          }

          step++;
        };

        tick();
        transportIntervalRef.current = window.setInterval(tick, sixteenthMs);
      };

      setIsPlaying(true);

      if (mode === 'overdub') {
        setIsRecording(true);
        setIsOverdubbing(true);
        const quarterMs = 60000 / currentSong.tempo;
        const timers: number[] = [];
        for (let beatNum = 1; beatNum <= 4; beatNum++) {
          const tId = window.setTimeout(() => {
            setOverdubCountIn(beatNum);
            audioEngine.playMetronomeClick(beatNum === 1);
          }, (beatNum - 1) * quarterMs);
          timers.push(tId);
        }
        const startId = window.setTimeout(() => {
          setOverdubCountIn(null);
          launchClock();
        }, 4 * quarterMs);
        timers.push(startId);
        countInTimersRef.current = timers;
      } else {
        setIsOverdubbing(false);
        launchClock();
      }
    },
    [resolveSoundPreset, stopPlayback]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startTransport('play');
    }
  }, [isPlaying, startTransport, stopPlayback]);

  const handleToggleOverdub = useCallback(() => {
    if (isOverdubbing) {
      stopPlayback();
    } else {
      startTransport('overdub');
    }
  }, [isOverdubbing, startTransport, stopPlayback]);

  // Standalone Metronome
  useEffect(() => {
    if (metronomeTimerRef.current !== null) {
      window.clearInterval(metronomeTimerRef.current);
      metronomeTimerRef.current = null;
    }
    if (!metronomeEnabled || isPlaying) return;

    let count = 0;
    const intervalMs = 60000 / song.tempo;
    audioEngine.playMetronomeClick(true);
    count = 1;

    metronomeTimerRef.current = window.setInterval(() => {
      audioEngine.playMetronomeClick(count % song.timeSignature.numerator === 0);
      count++;
    }, intervalMs);

    return () => {
      if (metronomeTimerRef.current !== null) {
        window.clearInterval(metronomeTimerRef.current);
        metronomeTimerRef.current = null;
      }
    };
  }, [metronomeEnabled, isPlaying, song.tempo, song.timeSignature.numerator]);

  // Physical keyboard + Web MIDI
  useEffect(() => {
    const held = new Set<string>();
    const onDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.repeat
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === ' ') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }
      const offset = AZERTY_KEY_MAP[key];
      if (offset !== undefined && !held.has(key)) {
        held.add(key);
        handleKeyDown((baseOctave + 1) * 12 + offset, 86);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!held.has(key)) return;
      held.delete(key);
      const offset = AZERTY_KEY_MAP[key];
      if (offset !== undefined) {
        handleKeyUp((baseOctave + 1) * 12 + offset);
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [baseOctave, handleKeyDown, handleKeyUp, handleTogglePlay]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      requestMIDIAccess?: () => Promise<{
        inputs: Map<
          string,
          { onmidimessage: ((event: { data: Uint8Array | null }) => void) | null }
        >;
      }>;
    };
    if (!nav.requestMIDIAccess) return;
    void nav
      .requestMIDIAccess()
      .then((access) => {
        access.inputs.forEach((input) => {
          input.onmidimessage = (event) => {
            if (!event.data || event.data.length < 3) return;
            const status = event.data[0];
            const note = event.data[1];
            const vel = event.data[2];
            const cmd = status & 0xf0;
            if (cmd === 0x90 && vel > 0) {
              handleKeyDown(note, vel);
            } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
              handleKeyUp(note);
            }
          };
        });
      })
      .catch(() => {});
  }, [handleKeyDown, handleKeyUp]);

  const handleSelectTrack = useCallback(
    (trackId: string) => {
      lastCapturedBeatRef.current = null;
      setSong((prev) => {
        const found = (prev.tracks ?? []).find((t) => t.id === trackId);
        if (!found) return prev;
        void audioEngine.preloadPreset(found.soundPresetId);
        const preset = resolveSoundPreset(found.soundPresetId, prev.customSamplers ?? []);
        setBaseOctave(preset.defaultOctave);
        return normalizeProject({ ...prev, activeTrackId: found.id });
      });
    },
    [resolveSoundPreset]
  );

  const handleAddTrack = useCallback(
    (presetId: string, name: string, targetInstId?: TargetInstrumentId) => {
      lastCapturedBeatRef.current = null;
      void audioEngine.preloadPreset(presetId);
      const preset = resolveSoundPreset(presetId, songRef.current.customSamplers ?? []);
      setBaseOctave(preset.defaultOctave);
      commitSongMutation((prev) => {
        const list = prev.tracks ?? [];
        const chosenTarget =
          targetInstId ?? preset.defaultTabInstrumentId ?? prev.targetInstrumentId;
        const newTrack: SongTrack = {
          id: createId('tr'),
          name,
          soundPresetId: presetId,
          targetInstrumentId: chosenTarget,
          measures: [{ id: createId('m'), beats: [] }],
          muted: false,
          volume: 0.9,
          color: TRACK_COLORS[list.length % TRACK_COLORS.length],
        };
        return {
          ...prev,
          tracks: [...list, newTrack],
          activeTrackId: newTrack.id,
        };
      });
    },
    [commitSongMutation, resolveSoundPreset]
  );

  const handleSelectTargetInstrument = useCallback(
    (newId: TargetInstrumentId) => {
      const nextInst = getTargetInstrument(newId);
      if (nextInst.family === 'ukulele') setBaseOctave(4);
      else if (nextInst.family === 'bass') setBaseOctave(2);
      else setBaseOctave(3);

      updateActiveTrack((tr) => ({
        ...tr,
        targetInstrumentId: newId,
        measures: remapMeasuresToInstrument(tr.measures, nextInst, true, tr.targetInstrumentId),
      }));
    },
    [updateActiveTrack]
  );

  const handleClear = useCallback(() => {
    lastCapturedBeatRef.current = null;
    stopPlayback();
    updateActiveTrack((tr) => ({
      ...tr,
      measures: [{ id: createId('m'), beats: [] }],
    }));
  }, [stopPlayback, updateActiveTrack]);

  const handleInsertRest = useCallback(() => {
    lastCapturedBeatRef.current = null;
    const restBeat: TabBeat = {
      id: createId('b'),
      duration: selectedDuration,
      isRest: true,
      notes: [],
    };
    updateActiveTrack((tr) => {
      const lastIdx = Math.max(0, tr.measures.length - 1);
      const res = appendBeatToMeasures(
        tr.measures,
        restBeat,
        songRef.current.timeSignature,
        lastIdx,
        null
      );
      return { ...tr, measures: res.measures };
    });
  }, [selectedDuration, updateActiveTrack]);

  const handleInsertRestRelative = useCallback(
    (targetBeatId: string, position: 'before' | 'after'): string => {
      lastCapturedBeatRef.current = null;
      const newId = createId('rest');
      const restDuration: NoteDurationValue = holdDurationAutoRef.current ? 0 : selectedDuration;
      const restBeat: TabBeat = {
        id: newId,
        duration: restDuration,
        isRest: true,
        notes: [],
      };
      updateActiveTrack((tr) => ({
        ...tr,
        measures: insertBeatRelativeInMeasures(
          tr.measures,
          targetBeatId,
          position,
          restBeat,
          songRef.current.timeSignature
        ),
      }));
      return newId;
    },
    [selectedDuration, updateActiveTrack]
  );

  const handleDeleteBeat = useCallback(
    (beatId: string) => {
      lastCapturedBeatRef.current = null;
      updateActiveTrack((tr) => ({
        ...tr,
        measures: deleteBeatByIdInMeasures(
          tr.measures,
          beatId,
          songRef.current.timeSignature
        ),
      }));
    },
    [updateActiveTrack]
  );

  const handleChangeTimeSignature = useCallback(
    (nextTs: TimeSignature) => {
      lastCapturedBeatRef.current = null;
      commitSongMutation((prev) => ({
        ...prev,
        timeSignature: nextTs,
        tracks: (prev.tracks ?? []).map((tr) => ({
          ...tr,
          measures: repackMeasuresToTimeSignature(tr.measures, nextTs),
        })),
      }));
    },
    [commitSongMutation]
  );

  const handleUpdateBeatDuration = useCallback(
    (beatId: string, newDuration: NoteDurationValue) => {
      updateActiveTrack((tr) => ({
        ...tr,
        measures: updateBeatDurationInMeasures(
          tr.measures,
          beatId,
          newDuration,
          songRef.current.timeSignature
        ),
      }));
    },
    [updateActiveTrack]
  );

  const handleAuditionMidi = useCallback(
    (midi: number) => {
      audioEngine.playScheduledNote(midi, 0.55, 94, soundPreset, 0);
    },
    [soundPreset]
  );

  const handleAuditionBeat = useCallback(
    (beat: TabBeat) => {
      if (beat.isRest || beat.notes.length === 0) return;
      const durSec = Math.max(
        0.25,
        (getDurationSixteenths(beat.duration, beat.dotted) * (60000 / song.tempo)) / 4000
      );
      beat.notes.forEach((n, idx) => {
        const openPitch = targetInstrument.tuning[n.string - 1];
        const playMidi = openPitch !== undefined ? openPitch + n.fret : n.midi;
        audioEngine.playScheduledNote(
          playMidi,
          durSec,
          n.velocity,
          soundPreset,
          idx * 0.015
        );
      });
    },
    [soundPreset, song.tempo, targetInstrument]
  );

  const handleAuditionPreset = useCallback((preset: SoundPreset) => {
    const root = (preset.defaultOctave + 1) * 12;
    [root, root + 4, root + 7, root + 12].forEach((m, idx) => {
      audioEngine.playScheduledNote(m, 0.85, 88, preset, idx * 0.085);
    });
  }, []);

  const soundPickerSelectedId = useMemo(() => {
    if (soundTargetTrackId) {
      const tr = tracks.find((t) => t.id === soundTargetTrackId);
      if (tr) return tr.soundPresetId;
    }
    return song.soundPresetId;
  }, [soundTargetTrackId, tracks, song.soundPresetId]);

  const hasOtherTracks = useMemo(
    () =>
      tracks.some(
        (t) =>
          t.id !== activeTrack?.id &&
          !t.muted &&
          getMeasuresTotalSixteenths(t.measures) > 0
      ) || audioClips.some((c) => !c.muted),
    [tracks, activeTrack?.id, audioClips]
  );

  return (
    <div className="h-dvh w-full flex flex-col bg-[#F4F6FB] text-slate-900 overflow-hidden">
      {/* 1. Bright, Simplified, Color-Coded Top Bar */}
      <StudioTopBar
        isRecording={isRecording}
        onToggleRecord={() => setIsRecording((r) => !r)}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        isOverdubbing={isOverdubbing}
        overdubCountIn={overdubCountIn}
        onToggleOverdub={handleToggleOverdub}
        onClear={handleClear}
        soundPreset={soundPreset}
        isSoundLoading={isSoundLoading}
        onOpenSounds={() => {
          setSoundTargetTrackId(null);
          setSoundsOpen(true);
        }}
        playSurface={playSurface}
        onChangePlaySurface={handleSelectPlaySurface}
        trackCount={tracks.length}
        audioClipCount={audioClips.length}
        activeTrackName={activeTrack?.name ?? 'Piste 1'}
        activeTrackColor={activeTrack?.color ?? TRACK_COLORS[0]}
        onOpenTracks={() => setTracksOpen(true)}
        drumsEnabled={drums.enabled}
        onOpenDrums={() => setDrumsOpen(true)}
        onOpenMic={() => {
          stopPlayback();
          setMicOpen(true);
        }}
        targetInstrument={targetInstrument}
        onSelectTargetInstrument={handleSelectTargetInstrument}
        baseOctave={baseOctave}
        onChangeOctave={setBaseOctave}
        onInsertRest={handleInsertRest}
        tempo={song.tempo}
        onChangeTempo={(bpm) => setSong((prev) => ({ ...prev, tempo: bpm }))}
        metronomeEnabled={metronomeEnabled}
        onToggleMetronome={() => setMetronomeEnabled((m) => !m)}
        velocitySensitivity={velocitySensitivity}
        onToggleVelocitySensitivity={() =>
          setVelocitySensitivity((v) => (v === 'height' ? 'fixed' : 'height'))
        }
        holdDurationAuto={holdDurationAuto}
        onToggleHoldDurationAuto={() => setHoldDurationAuto((v) => !v)}
        colorMode={colorMode}
        onToggleColorMode={() => setColorMode((m) => (m === 'notes' ? 'dynamics' : 'notes'))}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenExport={() => {
          stopPlayback();
          setExportOpen(true);
        }}
      />

      {/* 2. Clear Bright Color-Coded Tablature Panel with Visual Note Lengths & Track Pills */}
      <LiveTabCanvas
        measures={song.measures}
        instrument={targetInstrument}
        soundName={soundPreset.name}
        tracks={tracks}
        audioClips={audioClips}
        activeTrackId={activeTrack?.id ?? ''}
        activeTrackColor={activeTrack?.color ?? TRACK_COLORS[0]}
        colorMode={colorMode}
        holdDurationAuto={holdDurationAuto}
        onToggleHoldDurationAuto={() => {
          lastCapturedBeatRef.current = null;
          setHoldDurationAuto((v) => !v);
        }}
        selectedDuration={selectedDuration}
        onChangeDuration={setSelectedDuration}
        onInsertRest={handleInsertRest}
        onInsertRestRelative={handleInsertRestRelative}
        timeSignature={song.timeSignature}
        onChangeTimeSignature={handleChangeTimeSignature}
        onSelectTrack={handleSelectTrack}
        onQuickAddTrack={() => setTracksOpen(true)}
        onOpenMic={() => {
          stopPlayback();
          setMicOpen(true);
        }}
        isOverdubbing={isOverdubbing}
        overdubCountIn={overdubCountIn}
        playingPosition={playingPosition}
        onUndo={handleUndo}
        canUndo={undoStack.length > 0}
        onClearTrack={handleClear}
        onAuditionBeat={handleAuditionBeat}
        onAuditionMidi={handleAuditionMidi}
        onUpdateBeatDuration={handleUpdateBeatDuration}
        onUpdateNote={(mIdx, bIdx, noteId, updater) => {
          updateActiveTrack((tr) => ({
            ...tr,
            measures: tr.measures.map((m, mi) =>
              mi !== mIdx
                ? m
                : {
                    ...m,
                    beats: m.beats.map((b, bi) => {
                      if (bi !== bIdx) return b;
                      let pitchChanged = false;
                      const nextNotes = b.notes.map((n) => {
                        if (n.id !== noteId) return n;
                        const updated = updater(n);
                        if (updated.midi !== n.midi) pitchChanged = true;
                        return updated;
                      });
                      // If the musical pitch itself was corrected, clear cached other-instrument layouts
                      // so the fix propagates cleanly; if only string/fret changed for the same pitch, keep them!
                      const nextSaved = pitchChanged
                        ? undefined
                        : b.savedNotesByInstrument
                          ? {
                              ...b.savedNotesByInstrument,
                              [tr.targetInstrumentId]: nextNotes.map((n) => ({
                                ...n,
                                techniques: { ...n.techniques },
                              })),
                            }
                          : undefined;
                      return {
                        ...b,
                        notes: nextNotes,
                        savedNotesByInstrument: nextSaved,
                      };
                    }),
                  }
            ),
          }));
        }}
        onDeleteBeat={handleDeleteBeat}
      />

      {/* 3. Full-Width Interactive Play Surface: Piano 25-Key Keyboard OR Guitar 6-String Neck OR Ukulele 4-String Neck */}
      {playSurface === 'piano' ? (
        <TabletPianoKeyboard
          baseOctave={baseOctave}
          pressedKeys={pressedKeys}
          velocitySensitivity={velocitySensitivity}
          colorMode={colorMode}
          holdDurationAuto={holdDurationAuto}
          tempo={song.tempo}
          targetInstrument={targetInstrument}
          tabGuideMode={
            soundPreset.category === 'guitars'
              ? 'guitar'
              : soundPreset.engine === 'ukulele'
                ? 'ukulele'
                : 'none'
          }
          autoOctaveFold={true}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
        />
      ) : (
        <InteractiveFretboard
          instrument={
            playSurface === 'guitar' && targetInstrument.family !== 'guitar'
              ? getTargetInstrument('guitar_std')
              : playSurface === 'ukulele' && targetInstrument.family !== 'ukulele'
                ? getTargetInstrument('ukulele_std')
                : targetInstrument
          }
          mode={playSurface}
          colorMode={colorMode}
          pressedFrets={pressedFrets}
          onFretDown={handleFretDown}
          onFretUp={handleFretUp}
        />
      )}

      {/* Instrument Picker Modal */}
      {soundsOpen && (
        <SoundPickerModal
          selectedSoundId={soundPickerSelectedId}
          customSamplers={customSamplers}
          onSelectSound={(id) => {
            void audioEngine.preloadPreset(id);
            const targetId = soundTargetTrackId ?? activeTrack?.id;
            const chosenPreset = resolveSoundPreset(id, customSamplers);
            // Automatically switch keyboard to the authentic octave for this instrument!
            if (targetId === activeTrack?.id) {
              setBaseOctave(chosenPreset.defaultOctave);
            }
            setSong((prev) => {
              const nextTracks = (prev.tracks ?? []).map((tr) => {
                if (tr.id !== targetId) return tr;
                const nextTabId = chosenPreset.defaultTabInstrumentId ?? tr.targetInstrumentId;
                const nextTabInst = getTargetInstrument(nextTabId);
                return {
                  ...tr,
                  soundPresetId: id,
                  targetInstrumentId: nextTabId,
                  measures:
                    nextTabId !== tr.targetInstrumentId
                      ? remapMeasuresToInstrument(tr.measures, nextTabInst, true, tr.targetInstrumentId)
                      : tr.measures,
                };
              });
              return normalizeProject({ ...prev, tracks: nextTracks });
            });
          }}
          onAuditionSound={handleAuditionPreset}
          onOpenMic={() => setMicOpen(true)}
          masterVolume={masterVolume}
          onChangeVolume={(val) => {
            setMasterVolume(val);
            audioEngine.setVolume(val);
          }}
          reverbMix={reverbMix}
          onChangeReverb={(val) => {
            setReverbMix(val);
            audioEngine.setReverb(val);
          }}
          onClose={() => {
            setSoundsOpen(false);
            setSoundTargetTrackId(null);
          }}
        />
      )}

      {/* Multi-Track Studio Mixer Modal */}
      {tracksOpen && (
        <TracksModal
          tracks={tracks}
          audioClips={audioClips}
          customSamplers={customSamplers}
          activeTrackId={activeTrack?.id ?? ''}
          onSelectTrack={handleSelectTrack}
          onAddTrack={handleAddTrack}
          onRenameTrack={(trackId, name) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                tracks: (prev.tracks ?? []).map((t) =>
                  t.id === trackId ? { ...t, name } : t
                ),
              })
            );
          }}
          onToggleMute={(trackId) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                tracks: (prev.tracks ?? []).map((t) =>
                  t.id === trackId ? { ...t, muted: !t.muted } : t
                ),
              })
            );
          }}
          onChangeTrackVolume={(trackId, volume) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                tracks: (prev.tracks ?? []).map((t) =>
                  t.id === trackId ? { ...t, volume } : t
                ),
              })
            );
          }}
          onClearTrack={(trackId) => {
            commitSongMutation((prev) => ({
              ...prev,
              tracks: (prev.tracks ?? []).map((t) =>
                t.id === trackId
                  ? { ...t, measures: [{ id: createId('m'), beats: [] }] }
                  : t
              ),
            }));
          }}
          onDeleteTrack={(trackId) => {
            commitSongMutation((prev) => {
              const remaining = (prev.tracks ?? []).filter((t) => t.id !== trackId);
              if (remaining.length === 0) return prev;
              const nextActive =
                prev.activeTrackId === trackId ? remaining[0].id : prev.activeTrackId;
              return { ...prev, tracks: remaining, activeTrackId: nextActive };
            });
          }}
          onOpenSoundPickerForTrack={(trackId) => {
            setSoundTargetTrackId(trackId);
            setTracksOpen(false);
            setSoundsOpen(true);
          }}
          onOpenMic={() => setMicOpen(true)}
          onToggleClipMute={(clipId) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                audioClips: (prev.audioClips ?? []).map((c) =>
                  c.id === clipId ? { ...c, muted: !c.muted } : c
                ),
              })
            );
          }}
          onChangeClipVolume={(clipId, volume) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                audioClips: (prev.audioClips ?? []).map((c) =>
                  c.id === clipId ? { ...c, volume } : c
                ),
              })
            );
          }}
          onDeleteClip={(clipId) => {
            commitSongMutation((prev) => ({
              ...prev,
              audioClips: (prev.audioClips ?? []).filter((c) => c.id !== clipId),
            }));
          }}
          onStartOverdub={() => {
            if (!hasOtherTracks && !drums.enabled) {
              setMetronomeEnabled(true);
            }
            startTransport('overdub');
          }}
          onClose={() => setTracksOpen(false)}
        />
      )}

      {/* Microphone Voice, Instrument & Custom Sound Sampler Modal */}
      {micOpen && (
        <MicrophoneModal
          audioClips={audioClips}
          customSamplers={customSamplers}
          activeSoundPresetId={song.soundPresetId}
          onAddAudioClip={(clip) => {
            commitSongMutation((prev) => ({
              ...prev,
              audioClips: [...(prev.audioClips ?? []), clip],
            }));
          }}
          onToggleClipMute={(clipId) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                audioClips: (prev.audioClips ?? []).map((c) =>
                  c.id === clipId ? { ...c, muted: !c.muted } : c
                ),
              })
            );
          }}
          onChangeClipVolume={(clipId, volume) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                audioClips: (prev.audioClips ?? []).map((c) =>
                  c.id === clipId ? { ...c, volume } : c
                ),
              })
            );
          }}
          onDeleteClip={(clipId) => {
            commitSongMutation((prev) => ({
              ...prev,
              audioClips: (prev.audioClips ?? []).filter((c) => c.id !== clipId),
            }));
          }}
          onAddAndUseSampler={(sampler) => {
            void audioEngine.registerCustomSampler(sampler);
            const customId = `custom:${sampler.id}`;
            commitSongMutation((prev) => {
              const nextSamplers = [...(prev.customSamplers ?? []), sampler];
              const actId = prev.activeTrackId ?? prev.tracks?.[0]?.id;
              const nextTracks = (prev.tracks ?? []).map((tr) =>
                tr.id === actId ? { ...tr, soundPresetId: customId } : tr
              );
              return {
                ...prev,
                customSamplers: nextSamplers,
                tracks: nextTracks,
              };
            });
            setBaseOctave(3);
          }}
          onUseExistingSampler={(samplerId) => {
            const customId = `custom:${samplerId}`;
            updateActiveTrack((tr) => ({ ...tr, soundPresetId: customId }), false);
            setBaseOctave(3);
          }}
          onDeleteSampler={(samplerId) => {
            const customId = `custom:${samplerId}`;
            commitSongMutation((prev) => ({
              ...prev,
              customSamplers: (prev.customSamplers ?? []).filter((s) => s.id !== samplerId),
              tracks: (prev.tracks ?? []).map((tr) =>
                tr.soundPresetId === customId ? { ...tr, soundPresetId: 'grand_piano' } : tr
              ),
            }));
          }}
          onStartBackingPlayback={() => startTransport('backing_only')}
          onStopBackingPlayback={stopPlayback}
          onClose={() => setMicOpen(false)}
        />
      )}

      {/* Studio Drum Machine Modal */}
      {drumsOpen && (
        <DrumMachineModal
          drums={drums}
          tempo={song.tempo}
          onChangeDrums={(updater) => {
            setSong((prev) =>
              normalizeProject({
                ...prev,
                drums: updater(prev.drums ?? createDefaultDrumSettings()),
              })
            );
          }}
          onClose={() => setDrumsOpen(false)}
        />
      )}

      {/* Saved Projects Modal */}
      {projectsOpen && (
        <ProjectsModal
          currentSong={song}
          savedSongs={savedSongs}
          onRenameSong={(songId, newTitle) => {
            const cleanTitle = newTitle.trim() || 'Mon morceau';
            if (songId === song.id) {
              setSong((prev) => ({ ...prev, title: cleanTitle, updatedAt: Date.now() }));
            }
            setSavedSongs((prev) => {
              const next = prev.map((s) =>
                s.id === songId ? { ...s, title: cleanTitle, updatedAt: Date.now() } : s
              );
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 60)));
              } catch {
                // Ignore
              }
              return next;
            });
          }}
          onLoadSong={(loaded) => {
            stopPlayback();
            const normalized = normalizeProject(loaded);
            setSong(normalized);
            setUndoStack([]);
            const loadedPreset = resolveSoundPreset(
              normalized.soundPresetId,
              normalized.customSamplers ?? []
            );
            setBaseOctave(loadedPreset.defaultOctave);
            setProjectsOpen(false);
          }}
          onCreateNewSong={(initialTitle) => {
            stopPlayback();
            const fresh = createEmptySong(song.targetInstrumentId);
            if (initialTitle && initialTitle.trim()) {
              fresh.title = initialTitle.trim();
            }
            setSong(fresh);
            setUndoStack([]);
            const freshPreset = resolveSoundPreset(
              fresh.soundPresetId,
              fresh.customSamplers ?? []
            );
            setBaseOctave(freshPreset.defaultOctave);
          }}
          onDeleteSavedSong={(id) => {
            setSavedSongs((prev) => {
              const remaining = prev.filter((s) => s.id !== id);
              if (remaining.length === 0) {
                const fresh = createEmptySong(song.targetInstrumentId);
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify([fresh]));
                } catch {
                  // Ignore
                }
                setSong(fresh);
                setUndoStack([]);
                return [fresh];
              }
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining.slice(0, 60)));
              } catch {
                // Ignore
              }
              if (song.id === id) {
                setSong(normalizeProject(remaining[0]));
                setUndoStack([]);
              }
              return remaining;
            });
          }}
          onImportSongs={(imported) => {
            const normalizedList = imported.map(normalizeProject);
            setSavedSongs((prev) => {
              const byId = new Map<string, SongProject>();
              for (const s of prev) byId.set(s.id, s);
              for (const s of normalizedList) byId.set(s.id, s);
              const merged = Array.from(byId.values()).slice(0, 60);
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
              } catch {
                // Ignore
              }
              return merged;
            });
            return normalizedList.length;
          }}
          onClose={() => setProjectsOpen(false)}
        />
      )}

      {/* Export .gp5 Modal */}
      {exportOpen && (
        <ExportGP5Modal
          song={song}
          onUpdateMeta={(patch) => setSong((prev) => ({ ...prev, ...patch }))}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
