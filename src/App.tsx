import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  NoteDurationValue,
  SongProject,
  SoundPreset,
  TabBeat,
  TabNote,
  TargetInstrumentId,
} from './types/music';
import {
  getDurationSixteenths,
  getSoundPreset,
  getTargetInstrument,
} from './data/instruments';
import { audioEngine } from './engine/audioEngine';
import {
  appendBeatToMeasures,
  buildTabNotesFromMidi,
  createId,
  detectChordName,
  fitMidiToInstrument,
  remapMeasuresToInstrument,
} from './engine/tabMapper';
import { StudioTopBar } from './components/StudioTopBar';
import { LiveTabCanvas } from './components/LiveTabCanvas';
import { TabletPianoKeyboard } from './components/TabletPianoKeyboard';
import { SoundPickerModal } from './components/SoundPickerModal';
import { ProjectsModal } from './components/ProjectsModal';
import { ExportGP5Modal } from './components/ExportGP5Modal';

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

function createStarterFingerstyleSong(): SongProject {
  return {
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
    measures: [
      {
        id: 'sm1',
        beats: [
          // C major arpeggio: C4(60) - E4(64) - G4(67) - C5(72)
          { id: 'sb1', duration: 1, isRest: false, chordLabel: 'C', notes: [{ id: 'sn1', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 52, techniques: {} }] },
          { id: 'sb2', duration: 1, isRest: false, notes: [{ id: 'sn2', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 84, techniques: {} }] },
          { id: 'sb3', duration: 1, isRest: false, notes: [{ id: 'sn3', string: 4, fret: 0, midi: 67, originalMidi: 67, velocity: 88, techniques: {} }] },
          { id: 'sb4', duration: 1, isRest: false, notes: [{ id: 'sn4', string: 1, fret: 3, midi: 72, originalMidi: 72, velocity: 118, techniques: {} }] },
          // G major arpeggio: D4(62) - G4(67) - B4(71) - G4(67)
          { id: 'sb5', duration: 1, isRest: false, chordLabel: 'G', notes: [{ id: 'sn5', string: 3, fret: 2, midi: 62, originalMidi: 62, velocity: 54, techniques: {} }] },
          { id: 'sb6', duration: 1, isRest: false, notes: [{ id: 'sn6', string: 2, fret: 3, midi: 67, originalMidi: 67, velocity: 86, techniques: {} }] },
          { id: 'sb7', duration: 1, isRest: false, notes: [{ id: 'sn7', string: 1, fret: 2, midi: 71, originalMidi: 71, velocity: 116, techniques: {} }] },
          { id: 'sb8', duration: 1, isRest: false, notes: [{ id: 'sn8', string: 4, fret: 0, midi: 67, originalMidi: 67, velocity: 82, techniques: {} }] },
        ],
      },
      {
        id: 'sm2',
        beats: [
          // Am arpeggio: C4(60) - E4(64) - A4(69) - C5(72)
          { id: 'sb9', duration: 1, isRest: false, chordLabel: 'Am', notes: [{ id: 'sn9', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 52, techniques: {} }] },
          { id: 'sb10', duration: 1, isRest: false, notes: [{ id: 'sn10', string: 2, fret: 0, midi: 64, originalMidi: 64, velocity: 86, techniques: {} }] },
          { id: 'sb11', duration: 1, isRest: false, notes: [{ id: 'sn11', string: 1, fret: 0, midi: 69, originalMidi: 69, velocity: 90, techniques: {} }] },
          { id: 'sb12', duration: 1, isRest: false, notes: [{ id: 'sn12', string: 1, fret: 3, midi: 72, originalMidi: 72, velocity: 118, techniques: {} }] },
          // F major arpeggio: C4(60) - F4(65) - A4(69) - C5(72)
          { id: 'sb13', duration: 1, isRest: false, chordLabel: 'F', notes: [{ id: 'sn13', string: 3, fret: 0, midi: 60, originalMidi: 60, velocity: 54, techniques: {} }] },
          { id: 'sb14', duration: 1, isRest: false, notes: [{ id: 'sn14', string: 2, fret: 1, midi: 65, originalMidi: 65, velocity: 88, techniques: {} }] },
          { id: 'sb15', duration: 1, isRest: false, notes: [{ id: 'sn15', string: 1, fret: 0, midi: 69, originalMidi: 69, velocity: 86, techniques: {} }] },
          { id: 'sb16', duration: 1, isRest: false, notes: [{ id: 'sn16', string: 1, fret: 3, midi: 72, originalMidi: 72, velocity: 118, techniques: {} }] },
        ],
      },
    ],
  };
}

function createEmptySong(targetId: TargetInstrumentId = 'ukulele_std'): SongProject {
  return {
    id: createId('song'),
    title: 'Nouvelle tablature',
    artist: '',
    album: '',
    tabAuthor: 'MicroTab',
    tempo: 92,
    timeSignature: { numerator: 4, denominator: 4 },
    soundPresetId: 'grand_piano',
    targetInstrumentId: targetId,
    measures: [{ id: createId('m'), beats: [] }],
    updatedAt: Date.now(),
  };
}

function loadSavedProjects(): SongProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createStarterFingerstyleSong()];
    const parsed = JSON.parse(raw) as SongProject[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return [createStarterFingerstyleSong()];
  } catch {
    return [createStarterFingerstyleSong()];
  }
}

export default function App() {
  const [savedSongs, setSavedSongs] = useState<SongProject[]>(() => loadSavedProjects());
  const [song, setSong] = useState<SongProject>(() => loadSavedProjects()[0]);
  const [undoStack, setUndoStack] = useState<SongProject[]>([]);

  // Modals
  const [soundsOpen, setSoundsOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Studio States
  const [isRecording, setIsRecording] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingPosition, setPlayingPosition] = useState<{
    measureIndex: number;
    beatIndex: number;
  } | null>(null);
  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [velocitySensitivity, setVelocitySensitivity] = useState<'height' | 'fixed'>('height');
  const [baseOctave, setBaseOctave] = useState(4); // C4..C6 fits ukulele & guitar treble right away
  const [selectedDuration, setSelectedDuration] = useState<NoteDurationValue>(1); // 1/8 fingerstyle default
  const [pressedKeys, setPressedKeys] = useState<Map<number, number>>(new Map());
  const [masterVolume, setMasterVolume] = useState(0.86);
  const [reverbMix, setReverbMix] = useState(0.22);
  const [isSoundLoading, setIsSoundLoading] = useState(false);

  // Low-latency refs
  const songRef = useRef(song);
  songRef.current = song;
  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;
  const selectedDurationRef = useRef(selectedDuration);
  selectedDurationRef.current = selectedDuration;
  const lastAnchorFretRef = useRef(2);

  // 65ms chord-grouping buffer so simultaneous multi-finger touches write cleanly as 1 chord beat
  const pendingCaptureRef = useRef<{ midis: number[]; velocities: number[] }>({
    midis: [],
    velocities: [],
  });
  const captureTimerRef = useRef<number | null>(null);
  const playbackTimersRef = useRef<number[]>([]);
  const metronomeTimerRef = useRef<number | null>(null);

  const soundPreset = useMemo(() => getSoundPreset(song.soundPresetId), [song.soundPresetId]);
  const targetInstrument = useMemo(
    () => getTargetInstrument(song.targetInstrumentId),
    [song.targetInstrumentId]
  );

  // Subscribe to real SoundFont sample loading status
  useEffect(() => {
    return audioEngine.subscribeLoading((loading) => setIsSoundLoading(loading));
  }, []);

  // Keep Web Audio sampler preset synced
  useEffect(() => {
    audioEngine.setPreset(song.soundPresetId);
  }, [song.soundPresetId]);

  // Warm up the active studio SoundFont immediately on the first tap or key anywhere
  useEffect(() => {
    const warmUp = () => {
      void audioEngine.preloadPreset(songRef.current.soundPresetId);
    };
    window.addEventListener('pointerdown', warmUp, { once: true, passive: true });
    window.addEventListener('keydown', warmUp, { once: true });
    return () => {
      window.removeEventListener('pointerdown', warmUp);
      window.removeEventListener('keydown', warmUp);
    };
  }, []);

  // Attempt automatic landscape lock when supported by the browser / Android WebView
  useEffect(() => {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (type: string) => Promise<void>;
    };
    if (orientation && typeof orientation.lock === 'function') {
      void orientation.lock('landscape').catch(() => {
        // Ignored on browsers that require fullscreen or native manifest lock
      });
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
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 24)));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  }, [song]);

  const commitSongMutation = useCallback((updater: (prev: SongProject) => SongProject) => {
    setSong((prev) => {
      setUndoStack((stack) => [...stack.slice(-24), prev]);
      return updater(prev);
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setSong(previous);
      return stack.slice(0, -1);
    });
  }, []);

  // Flush played keys to the Guitar / Ukulele tablature
  const flushCapturedNotes = useCallback(() => {
    const { midis, velocities } = pendingCaptureRef.current;
    pendingCaptureRef.current = { midis: [], velocities: [] };
    captureTimerRef.current = null;

    if (midis.length === 0) return;

    const currentSong = songRef.current;
    const inst = getTargetInstrument(currentSong.targetInstrumentId);
    const avgVelocity = Math.round(
      velocities.reduce((sum, v) => sum + v, 0) / Math.max(1, velocities.length)
    );

    const notes = buildTabNotesFromMidi(
      midis,
      avgVelocity,
      inst,
      lastAnchorFretRef.current,
      true
    );

    if (notes.length === 0) return;

    const fretted = notes.filter((n) => n.fret > 0);
    if (fretted.length > 0) {
      lastAnchorFretRef.current = Math.round(
        fretted.reduce((s, n) => s + n.fret, 0) / fretted.length
      );
    }

    const newBeat: TabBeat = {
      id: createId('b'),
      duration: selectedDurationRef.current,
      isRest: false,
      notes,
      chordLabel: detectChordName(midis),
    };

    commitSongMutation((prev) => {
      const lastMeasureIdx = Math.max(0, prev.measures.length - 1);
      const res = appendBeatToMeasures(
        prev.measures,
        newBeat,
        prev.timeSignature,
        lastMeasureIdx,
        null
      );
      return { ...prev, measures: res.measures };
    });
  }, [commitSongMutation]);

  const handleKeyDown = useCallback(
    (midi: number, velocity = 86) => {
      // Play the exact pitch that corresponds to the target instrument's mapped string & fret
      const inst = getTargetInstrument(songRef.current.targetInstrumentId);
      const fittedMidi = fitMidiToInstrument(midi, inst, true).midi;
      audioEngine.noteOn(fittedMidi, velocity);
      setPressedKeys((prev) => {
        const next = new Map(prev);
        next.set(midi, velocity);
        return next;
      });

      if (isRecordingRef.current) {
        pendingCaptureRef.current.midis.push(fittedMidi);
        pendingCaptureRef.current.velocities.push(velocity);
        if (captureTimerRef.current !== null) {
          window.clearTimeout(captureTimerRef.current);
        }
        captureTimerRef.current = window.setTimeout(flushCapturedNotes, 65);
      }
    },
    [flushCapturedNotes]
  );

  const handleKeyUp = useCallback((midi: number) => {
    const inst = getTargetInstrument(songRef.current.targetInstrumentId);
    const fittedMidi = fitMidiToInstrument(midi, inst, true).midi;
    audioEngine.noteOff(fittedMidi);
    setPressedKeys((prev) => {
      const next = new Map(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  const stopPlayback = useCallback(() => {
    playbackTimersRef.current.forEach((id) => window.clearTimeout(id));
    playbackTimersRef.current = [];
    audioEngine.stopAll();
    setIsPlaying(false);
    setPlayingPosition(null);
    setPressedKeys(new Map());
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
      return;
    }

    const currentSong = songRef.current;
    const preset = getSoundPreset(currentSong.soundPresetId);
    const sixteenthMs = (60000 / currentSong.tempo) / 4;

    let elapsedMs = 0;
    const timers: number[] = [];
    let hasBeat = false;

    currentSong.measures.forEach((measure, mIdx) => {
      measure.beats.forEach((beat, bIdx) => {
        hasBeat = true;
        const beatMs = getDurationSixteenths(beat.duration, beat.dotted) * sixteenthMs;
        const startAt = elapsedMs;

        const tId = window.setTimeout(() => {
          setPlayingPosition({ measureIndex: mIdx, beatIndex: bIdx });
          if (!beat.isRest && beat.notes.length > 0) {
            const activeMap = new Map<number, number>();
            beat.notes.forEach((n, nIdx) => {
              activeMap.set(n.midi, n.velocity);
              const durSec = Math.max(0.15, (beatMs / 1000) * (n.techniques.letRing ? 1.6 : 0.92));
              audioEngine.playScheduledNote(
                n.midi,
                durSec,
                n.techniques.deadNote ? 42 : n.velocity,
                preset,
                nIdx * 0.012
              );
            });
            setPressedKeys(activeMap);
          } else {
            setPressedKeys(new Map());
          }
        }, startAt);

        timers.push(tId);
        elapsedMs += beatMs;
      });
    });

    if (!hasBeat) return;

    const endId = window.setTimeout(() => {
      setIsPlaying(false);
      setPlayingPosition(null);
      setPressedKeys(new Map());
    }, elapsedMs + 160);
    timers.push(endId);

    playbackTimersRef.current = timers;
    setIsPlaying(true);
  }, [isPlaying, stopPlayback]);

  // Metronome
  useEffect(() => {
    if (metronomeTimerRef.current !== null) {
      window.clearInterval(metronomeTimerRef.current);
      metronomeTimerRef.current = null;
    }
    if (!metronomeEnabled) return;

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
  }, [metronomeEnabled, song.tempo, song.timeSignature.numerator]);

  // Physical keyboard + Web MIDI support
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

  // Auto-connect any USB MIDI keyboard plugged into the tablet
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
      .catch(() => {
        // Ignore if MIDI permissions declined
      });
  }, [handleKeyDown, handleKeyUp]);

  const handleSelectTargetInstrument = useCallback(
    (newId: TargetInstrumentId) => {
      const nextInst = getTargetInstrument(newId);
      // Adjust default keyboard octave comfortably for Guitar (C3) vs Ukulele (C4) vs Bass (C2)
      if (nextInst.family === 'ukulele') setBaseOctave(4);
      else if (nextInst.family === 'bass') setBaseOctave(2);
      else setBaseOctave(3);

      commitSongMutation((prev) => ({
        ...prev,
        targetInstrumentId: newId,
        measures: remapMeasuresToInstrument(prev.measures, nextInst, true),
      }));
    },
    [commitSongMutation]
  );

  const handleClear = useCallback(() => {
    stopPlayback();
    commitSongMutation((prev) => ({
      ...prev,
      measures: [{ id: createId('m'), beats: [] }],
    }));
  }, [commitSongMutation, stopPlayback]);

  const handleInsertRest = useCallback(() => {
    const restBeat: TabBeat = {
      id: createId('b'),
      duration: selectedDuration,
      isRest: true,
      notes: [],
    };
    commitSongMutation((prev) => {
      const lastIdx = Math.max(0, prev.measures.length - 1);
      const res = appendBeatToMeasures(prev.measures, restBeat, prev.timeSignature, lastIdx, null);
      return { ...prev, measures: res.measures };
    });
  }, [commitSongMutation, selectedDuration]);

  const handleAuditionBeat = useCallback(
    (beat: TabBeat) => {
      if (beat.isRest || beat.notes.length === 0) return;
      beat.notes.forEach((n, idx) => {
        audioEngine.playScheduledNote(n.midi, 0.7, n.velocity, soundPreset, idx * 0.015);
      });
    },
    [soundPreset]
  );

  const handleAuditionPreset = useCallback((preset: SoundPreset) => {
    [60, 64, 67, 72].forEach((m, idx) => {
      audioEngine.playScheduledNote(m, 0.85, 88, preset, idx * 0.085);
    });
  }, []);

  return (
    <div className="h-dvh w-full flex flex-col bg-[#121318] text-slate-100 overflow-hidden">
      {/* 1. Sleek Dark Top Control Bar (Exact layout from user's photo) */}
      <StudioTopBar
        isRecording={isRecording}
        onToggleRecord={() => setIsRecording((r) => !r)}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onClear={handleClear}
        soundPreset={soundPreset}
        isSoundLoading={isSoundLoading}
        onOpenSounds={() => setSoundsOpen(true)}
        targetInstrument={targetInstrument}
        onSelectTargetInstrument={handleSelectTargetInstrument}
        tempo={song.tempo}
        onChangeTempo={(bpm) => setSong((prev) => ({ ...prev, tempo: bpm }))}
        metronomeEnabled={metronomeEnabled}
        onToggleMetronome={() => setMetronomeEnabled((m) => !m)}
        velocitySensitivity={velocitySensitivity}
        onToggleVelocitySensitivity={() =>
          setVelocitySensitivity((v) => (v === 'height' ? 'fixed' : 'height'))
        }
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenExport={() => {
          stopPlayback();
          setExportOpen(true);
        }}
      />

      {/* 2. Glowing Live Fingerstyle Tablature Panel */}
      <LiveTabCanvas
        measures={song.measures}
        instrument={targetInstrument}
        soundName={soundPreset.name}
        playingPosition={playingPosition}
        baseOctave={baseOctave}
        onChangeOctave={setBaseOctave}
        selectedDuration={selectedDuration}
        onChangeDuration={setSelectedDuration}
        onInsertRest={handleInsertRest}
        onUndo={handleUndo}
        canUndo={undoStack.length > 0}
        onAuditionBeat={handleAuditionBeat}
        onUpdateNote={(mIdx, bIdx, noteId, updater) => {
          commitSongMutation((prev) => ({
            ...prev,
            measures: prev.measures.map((m, mi) =>
              mi !== mIdx
                ? m
                : {
                    ...m,
                    beats: m.beats.map((b, bi) =>
                      bi !== bIdx
                        ? b
                        : {
                            ...b,
                            notes: b.notes.map((n) => (n.id === noteId ? updater(n) : n)),
                          }
                    ),
                  }
            ),
          }));
        }}
        onDeleteBeat={(mIdx, bIdx) => {
          commitSongMutation((prev) => ({
            ...prev,
            measures: prev.measures.map((m, mi) =>
              mi !== mIdx ? m : { ...m, beats: m.beats.filter((_, bi) => bi !== bIdx) }
            ),
          }));
        }}
      />

      {/* 3. Full-Width 2-Octave Velocity-Sensitive Piano Keyboard with String Mapping on Every Key */}
      <TabletPianoKeyboard
        baseOctave={baseOctave}
        pressedKeys={pressedKeys}
        velocitySensitivity={velocitySensitivity}
        targetInstrument={targetInstrument}
        autoOctaveFold={true}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
      />

      {/* Dark Sound Picker Modal */}
      {soundsOpen && (
        <SoundPickerModal
          selectedSoundId={song.soundPresetId}
          onSelectSound={(id) => {
            setSong((prev) => ({ ...prev, soundPresetId: id }));
            void audioEngine.preloadPreset(id);
          }}
          onAuditionSound={handleAuditionPreset}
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
          onClose={() => setSoundsOpen(false)}
        />
      )}

      {/* Dark Projects Modal */}
      {projectsOpen && (
        <ProjectsModal
          currentSongId={song.id}
          savedSongs={savedSongs}
          onLoadSong={(loaded) => {
            stopPlayback();
            setSong(loaded);
            setUndoStack([]);
            const inst = getTargetInstrument(loaded.targetInstrumentId);
            setBaseOctave(inst.family === 'ukulele' ? 4 : inst.family === 'bass' ? 2 : 3);
            setProjectsOpen(false);
          }}
          onCreateNewSong={() => {
            stopPlayback();
            setSong(createEmptySong(song.targetInstrumentId));
            setUndoStack([]);
            setProjectsOpen(false);
          }}
          onDeleteSavedSong={(id) => {
            setSavedSongs((prev) => {
              const filtered = prev.filter((s) => s.id !== id);
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
              } catch {
                // Ignore
              }
              if (song.id === id && filtered.length > 0) {
                setSong(filtered[0]);
              }
              return filtered;
            });
          }}
          onClose={() => setProjectsOpen(false)}
        />
      )}

      {/* Dark Guitar Pro 5 (.gp5) Export Modal */}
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
