import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Mic,
  Minus,
  Plus,
  Trash2,
  Undo2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AudioClipTrack,
  ColorDisplayMode,
  NoteDurationValue,
  SongTrack,
  TabBeat,
  TabMeasure,
  TabNote,
  TargetInstrument,
  TimeSignature,
} from '../types/music';
import {
  getDurationSixteenths,
  getNoteColorInfo,
} from '../data/instruments';
import { midiToNoteName } from '../engine/tabMapper';

interface LiveTabCanvasProps {
  measures: TabMeasure[];
  instrument: TargetInstrument;
  soundName: string;
  tracks: SongTrack[];
  audioClips: AudioClipTrack[];
  activeTrackId: string;
  activeTrackColor: string;
  colorMode: ColorDisplayMode;
  holdDurationAuto: boolean;
  onToggleHoldDurationAuto: () => void;
  selectedDuration: NoteDurationValue;
  onChangeDuration: (dur: NoteDurationValue) => void;
  onInsertRest: () => void;
  onInsertRestRelative: (targetBeatId: string, position: 'before' | 'after') => string;
  timeSignature: TimeSignature;
  onChangeTimeSignature: (ts: TimeSignature) => void;
  onSelectTrack: (trackId: string) => void;
  onQuickAddTrack: () => void;
  onOpenMic: () => void;
  isOverdubbing: boolean;
  overdubCountIn: number | null;
  playingPosition: { measureIndex: number; beatIndex: number } | null;
  onUndo: () => void;
  canUndo: boolean;
  onClearTrack: () => void;
  onAuditionBeat: (beat: TabBeat) => void;
  onAuditionMidi: (midi: number) => void;
  onUpdateBeatDuration: (beatId: string, newDuration: NoteDurationValue) => void;
  onUpdateNote: (
    measureIndex: number,
    beatIndex: number,
    noteId: string,
    updater: (n: TabNote) => TabNote
  ) => void;
  onDeleteBeat: (beatId: string) => void;
}

export type DynamicTier = 'p' | 'mf' | 'f';

export function velocityToDynamicTier(velocity: number): DynamicTier {
  if (velocity < 66) return 'p';
  if (velocity < 102) return 'mf';
  return 'f';
}

function beatWidthPx(duration: NoteDurationValue, dotted?: boolean): number {
  const sixteenths = getDurationSixteenths(duration, dotted);
  if (sixteenths >= 16) return 116; // Ronde
  if (sixteenths >= 8) return 88; // Blanche
  if (sixteenths >= 4) return 68; // Noire
  if (sixteenths >= 2) return 54; // Croche
  return 44; // Double
}

function durationBeatsLabel(duration: NoteDurationValue): string {
  if (duration === -2) return '4t';
  if (duration === -1) return '2t';
  if (duration === 0) return '1t';
  if (duration === 1) return '½t';
  return '¼t';
}

const TIME_SIGNATURES: TimeSignature[] = [
  { numerator: 4, denominator: 4 },
  { numerator: 3, denominator: 4 },
  { numerator: 2, denominator: 4 },
  { numerator: 6, denominator: 8 },
];

const BEAT_DURATION_BUTTONS: { value: NoteDurationValue; label: string; title: string }[] = [
  { value: 2, label: '¼t', title: 'Très rapide (¼ temps)' },
  { value: 1, label: '½t', title: 'Rapide (½ temps)' },
  { value: 0, label: '1t', title: 'Normal (1 temps)' },
  { value: -1, label: '2t', title: 'Long (2 temps)' },
  { value: -2, label: '4t', title: 'Très long (4 temps)' },
];

export function LiveTabCanvas({
  measures,
  instrument,
  soundName,
  tracks,
  audioClips,
  activeTrackId,
  activeTrackColor,
  colorMode,
  holdDurationAuto,
  onToggleHoldDurationAuto,
  selectedDuration,
  onChangeDuration,
  onInsertRest,
  onInsertRestRelative,
  timeSignature,
  onChangeTimeSignature,
  onSelectTrack,
  onQuickAddTrack,
  onOpenMic,
  isOverdubbing,
  overdubCountIn,
  playingPosition,
  onUndo,
  canUndo,
  onClearTrack,
  onAuditionBeat,
  onAuditionMidi,
  onUpdateBeatDuration,
  onUpdateNote,
  onDeleteBeat,
}: LiveTabCanvasProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [selectedRef, setSelectedRef] = useState<{
    beatId: string;
    noteId: string | null;
  } | null>(null);
  const prevBeatCountRef = useRef(0);

  const timelineBeats: {
    measureIndex: number;
    beatIndex: number;
    beat: TabBeat;
    isMeasureStart: boolean;
    widthPx: number;
  }[] = [];

  measures.forEach((m, mIdx) => {
    m.beats.forEach((b, bIdx) => {
      timelineBeats.push({
        measureIndex: mIdx,
        beatIndex: bIdx,
        beat: b,
        isMeasureStart: bIdx === 0,
        widthPx: beatWidthPx(b.duration, b.dotted),
      });
    });
  });

  const totalCanvasWidth = Math.max(
    760,
    timelineBeats.reduce((sum, item) => sum + item.widthPx, 0) + 140
  );

  // Auto-scroll to rightmost newest note only when appending new notes (not when editing in the middle)
  useEffect(() => {
    const prevCount = prevBeatCountRef.current;
    prevBeatCountRef.current = timelineBeats.length;
    if (
      !playingPosition &&
      !selectedRef &&
      timelineBeats.length > prevCount &&
      scrollContainerRef.current
    ) {
      scrollContainerRef.current.scrollTo({
        left: scrollContainerRef.current.scrollWidth,
        behavior: 'smooth',
      });
    }
  }, [timelineBeats.length, playingPosition, selectedRef]);

  // Auto-scroll to playing beat during PLAY
  useEffect(() => {
    if (!playingPosition || !scrollContainerRef.current) return;
    const activeEl = scrollContainerRef.current.querySelector(
      `[data-beat="${playingPosition.measureIndex}-${playingPosition.beatIndex}"]`
    ) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [playingPosition]);

  const selectedTimelineIdx = selectedRef
    ? timelineBeats.findIndex((item) => item.beat.id === selectedRef.beatId)
    : -1;

  const selectedData = (() => {
    if (!selectedRef || selectedTimelineIdx < 0) return null;
    const entry = timelineBeats[selectedTimelineIdx];
    const b = entry.beat;
    const n = selectedRef.noteId
      ? b.notes.find((item) => item.id === selectedRef.noteId) ?? b.notes[0] ?? null
      : null;
    return {
      beat: b,
      note: n,
      measureIndex: entry.measureIndex,
      beatIndex: entry.beatIndex,
      timelineIdx: selectedTimelineIdx,
    };
  })();

  const selectTimelineIndex = (idx: number) => {
    const entry = timelineBeats[idx];
    if (!entry) return;
    const firstNote = entry.beat.isRest ? null : entry.beat.notes[0]?.id ?? null;
    setSelectedRef({ beatId: entry.beat.id, noteId: firstNote });
    onAuditionBeat(entry.beat);
    if (scrollContainerRef.current) {
      const el = scrollContainerRef.current.querySelector(
        `[data-beat="${entry.measureIndex}-${entry.beatIndex}"]`
      ) as HTMLElement | null;
      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const stringCount = instrument.stringCount;
  const rowHeight = stringCount <= 4 ? 19 : stringCount <= 6 ? 14 : 12;
  const staffHeight = rowHeight * (stringCount - 1);

  return (
    <section
      aria-label="Tablature Live Colorée"
      className="px-2 sm:px-3 pt-1 pb-0.5 shrink-0 flex flex-col"
    >
      <div
        className={`bg-white border-2 rounded-2xl px-2.5 sm:px-3.5 py-1 flex flex-col gap-0.5 shadow-xs transition-colors ${
          isOverdubbing ? 'border-red-400 bg-red-50/20' : 'border-slate-200'
        }`}
        style={!isOverdubbing ? { borderLeftWidth: '5px', borderLeftColor: activeTrackColor } : undefined}
      >
        {/* Clean Color-Coded Track Switcher & Simple Quick Tools */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto tab-scroll-light">
            {/* Multi-Track Pills */}
            {tracks.map((tr, idx) => {
              const isAct = tr.id === activeTrackId;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => onSelectTrack(tr.id)}
                  className={`h-7 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isAct
                      ? 'text-white shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  } ${tr.muted ? 'opacity-50' : ''}`}
                  style={
                    isAct
                      ? { backgroundColor: tr.color, borderColor: tr.color }
                      : undefined
                  }
                >
                  {!isAct && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tr.color }}
                    />
                  )}
                  <span>
                    {idx + 1}. {tr.name}
                  </span>
                  {tr.muted && <VolumeX className="w-3 h-3" />}
                </button>
              );
            })}

            {/* Recorded Microphone Audio Track Indicators */}
            {audioClips.map((clip) => (
              <button
                key={clip.id}
                type="button"
                onClick={onOpenMic}
                className={`h-7 px-2.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  clip.muted ? 'opacity-50' : ''
                }`}
                title="Piste audio enregistrée au micro"
              >
                <Mic className="w-3 h-3" />
                <span>{clip.name}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={onQuickAddTrack}
              className="h-7 px-2.5 rounded-xl border border-dashed border-slate-300 hover:border-sky-400 hover:text-sky-700 text-xs font-bold text-slate-600 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>

            {isOverdubbing && (
              <span className="ml-1 text-xs font-extrabold text-red-600 whitespace-nowrap animate-pulse">
                {overdubCountIn !== null
                  ? `Prêt… ${overdubCountIn} !`
                  : `● Enregistrement (${soundName})`}
              </span>
            )}
          </div>

          {/* Ultra-Simple Mode Switch (En direct vs Pas à pas pour recopier) + Undo & Clear */}
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {/* Simple 2-Mode Switch: Pas à pas (default easy copy mode) vs Direct (live rhythm) */}
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => {
                  if (holdDurationAuto) onToggleHoldDurationAuto();
                }}
                className={`h-6 px-2 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                  !holdDurationAuto
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Mode par défaut pour écrire et recopier facilement sans stress : choisis 1t, 2t, ½t..."
              >
                Pas à pas
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!holdDurationAuto) onToggleHoldDurationAuto();
                }}
                className={`h-6 px-2 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                  holdDurationAuto
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Joue en direct : l'appli suit automatiquement ton rythme et tes pauses"
              >
                Direct
              </button>
            </div>

            {/* Step-by-Step Copy Controls: Time Signature (3/4, 4/4...) + Beat Counts + Pause + Adaptive Measure Dots */}
            {!holdDurationAuto && (() => {
              const lastMeasure = measures[measures.length - 1];
              const usedSixteenths = lastMeasure
                ? lastMeasure.beats.reduce(
                    (sum, b) => sum + getDurationSixteenths(b.duration, b.dotted),
                    0
                  )
                : 0;
              const unitSixteenths = 16 / timeSignature.denominator; // 4 for x/4, 2 for 6/8
              const filledUnits = usedSixteenths / unitSixteenths;
              const totalUnits = timeSignature.numerator;

              const cycleTimeSignature = () => {
                const idx = TIME_SIGNATURES.findIndex(
                  (t) =>
                    t.numerator === timeSignature.numerator &&
                    t.denominator === timeSignature.denominator
                );
                const next = TIME_SIGNATURES[(idx + 1) % TIME_SIGNATURES.length];
                onChangeTimeSignature(next);
              };

              return (
                <>
                  {/* 1-Tap Time Signature Switcher (4/4, 3/4, 2/4, 6/8) */}
                  <button
                    type="button"
                    onClick={cycleTimeSignature}
                    title="Clique pour changer la mesure (4/4, 3/4, 2/4 ou 6/8)"
                    className="h-7 px-2 rounded-xl bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 font-mono-tab text-[11px] font-extrabold text-indigo-800 cursor-pointer whitespace-nowrap"
                  >
                    {timeSignature.numerator}/{timeSignature.denominator}
                  </button>

                  {/* Beat Duration Buttons: ½t, 1t, 2t, 4t */}
                  <div className="flex items-center bg-sky-50 border border-sky-200 rounded-xl p-0.5">
                    {BEAT_DURATION_BUTTONS.filter((b) => b.value <= 1).map((bc) => (
                      <button
                        key={bc.value}
                        type="button"
                        onClick={() => onChangeDuration(bc.value)}
                        title={bc.title}
                        className={`h-6 px-2 rounded-lg font-mono-tab text-[11px] font-extrabold transition-colors cursor-pointer ${
                          selectedDuration === bc.value
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'text-sky-800 hover:bg-sky-100'
                        }`}
                      >
                        {bc.label}
                      </button>
                    ))}
                  </div>

                  {/* Clear Silence Button Showing Exact Duration (+ Pause 1t, ½t, 2t...) */}
                  <button
                    type="button"
                    onClick={onInsertRest}
                    title={`Ajouter un silence de ${durationBeatsLabel(selectedDuration)}`}
                    className="h-7 px-2 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-[11px] font-extrabold text-amber-800 cursor-pointer whitespace-nowrap"
                  >
                    + Pause {durationBeatsLabel(selectedDuration)}
                  </button>

                  {/* Adaptive Visual Measure Beat Counter (e.g. 3 dots in 3/4, 4 dots in 4/4!) */}
                  <div
                    className="hidden md:flex items-center gap-1 h-7 px-2 rounded-xl bg-slate-50 border border-slate-200"
                    title={`Mesure ${measures.length} : ${filledUnits} sur ${totalUnits} temps`}
                  >
                    <span className="font-mono-tab text-[10px] font-extrabold text-slate-500">
                      M{measures.length}
                    </span>
                    {Array.from({ length: totalUnits }, (_, idx) => idx + 1).map((dotIdx) => {
                      const isFull = filledUnits >= dotIdx - 0.01;
                      const isHalf = !isFull && filledUnits >= dotIdx - 0.55;
                      return (
                        <span
                          key={dotIdx}
                          className={`w-2.5 h-2.5 rounded-full border transition-colors ${
                            isFull
                              ? 'bg-sky-500 border-sky-600'
                              : isHalf
                                ? 'bg-sky-200 border-sky-400'
                                : 'bg-white border-slate-300'
                          }`}
                        />
                      );
                    })}
                  </div>
                </>
              );
            })()}

            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Annuler la dernière note"
              className="h-7 px-2.5 rounded-xl bg-slate-100 border border-slate-200 hover:bg-slate-200 disabled:opacity-35 text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Annuler</span>
            </button>

            {timelineBeats.length > 0 && (
              <button
                type="button"
                onClick={onClearTrack}
                aria-label="Vider la piste"
                title="Vider"
                className="h-7 w-7 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Bright, Crisp Horizontal Staff with Color-Coded Notes & Length Bars */}
        <div className="relative flex items-stretch select-none pt-2 pb-0.5">
          {/* Fixed Left String Names Column */}
          <div
            className="w-8 shrink-0 flex flex-col justify-between pr-2.5 border-r-2 border-slate-300 z-10"
            style={{ height: `${staffHeight + 16}px`, paddingTop: '6px', paddingBottom: '10px' }}
          >
            {instrument.stringLabels.map((lbl, idx) => (
              <span
                key={`${instrument.id}-${idx}`}
                className="font-mono-tab text-xs sm:text-sm font-extrabold text-slate-700 leading-none text-right"
              >
                {lbl}
              </span>
            ))}
          </div>

          {/* Horizontally Scrollable Staff Lines + Color-Coded Fret Circles */}
          <div
            ref={scrollContainerRef}
            className="relative flex-1 overflow-x-auto tab-scroll-light pl-3 pr-6"
          >
            <div
              className="relative min-w-full"
              style={{
                width: `${totalCanvasWidth}px`,
                height: `${staffHeight + 38}px`,
              }}
            >
              {/* Horizontal String Lines */}
              <div
                className="absolute left-0 right-0 top-[14px] pointer-events-none"
                style={{ height: `${staffHeight}px` }}
              >
                {instrument.tuning.map((_, sIdx) => (
                  <div
                    key={sIdx}
                    className="absolute left-0 right-0 bg-slate-300"
                    style={{
                      top: `${sIdx * rowHeight}px`,
                      height: sIdx === stringCount - 1 ? '2px' : '1.5px',
                    }}
                  />
                ))}
              </div>

              {/* Friendly Child-Proof Empty State */}
              {timelineBeats.length === 0 && (
                <div
                  className="absolute left-4 text-xs sm:text-sm font-bold text-slate-400"
                  style={{ top: `${Math.max(10, staffHeight / 2 + 2)}px` }}
                >
                  Appuie sur les touches de couleur en bas pour jouer ta musique !
                </div>
              )}

              {/* Beat Columns with Color-Coded Notes, Measure Numbers, & Visual Duration Tails */}
              <div className="relative z-10 flex items-start h-full">
                {timelineBeats.map(({ measureIndex, beatIndex, beat, isMeasureStart, widthPx }) => {
                  const isPlaying =
                    playingPosition?.measureIndex === measureIndex &&
                    playingPosition?.beatIndex === beatIndex;

                  const avgVelocity =
                    beat.notes.length > 0
                      ? beat.notes.reduce((s, n) => s + n.velocity, 0) / beat.notes.length
                      : 80;
                  const beatTier = velocityToDynamicTier(avgVelocity);
                  const sixteenths = getDurationSixteenths(beat.duration, beat.dotted);

                  return (
                    <div
                      key={beat.id}
                      data-beat={`${measureIndex}-${beatIndex}`}
                      onClick={() => onAuditionBeat(beat)}
                      style={{ width: `${widthPx}px` }}
                      className={`relative shrink-0 h-full cursor-pointer transition-colors rounded-xl ${
                        isPlaying
                          ? 'bg-emerald-100/90 ring-2 ring-emerald-500'
                          : 'hover:bg-slate-100/70'
                      }`}
                    >
                      {/* Clear Measure Divider & Measure Number ("M1", "M2"...) */}
                      {isMeasureStart && (
                        <>
                          {measureIndex > 0 && (
                            <div
                              className="absolute left-0 top-[14px] w-[2px] bg-slate-400/80 pointer-events-none"
                              style={{ height: `${staffHeight}px` }}
                            />
                          )}
                          <span className="absolute -top-2.5 left-1 font-mono-tab text-[10px] font-extrabold text-slate-400">
                            M{measureIndex + 1}
                          </span>
                        </>
                      )}

                      {/* Chord Name Above Staff */}
                      {beat.chordLabel && (
                        <div className="absolute -top-3 inset-x-0 text-center font-mono-tab text-[11px] font-extrabold text-amber-600 truncate">
                          {beat.chordLabel}
                        </div>
                      )}

                      {/* Rest or Notes */}
                      {beat.isRest || beat.notes.length === 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRef({ beatId: beat.id, noteId: null });
                          }}
                          className={`absolute inset-x-1 flex items-center justify-center rounded-lg py-0.5 font-mono-tab text-xs font-extrabold transition-all cursor-pointer ${
                            selectedRef?.beatId === beat.id
                              ? 'bg-amber-100 text-amber-900 ring-2 ring-amber-500'
                              : 'bg-slate-100/80 text-slate-500 hover:bg-amber-50 hover:text-amber-800'
                          }`}
                          style={{ top: `${Math.max(8, staffHeight / 2)}px` }}
                          title={`Silence (${durationBeatsLabel(beat.duration)}) — clique pour changer la durée`}
                        >
                          —
                        </button>
                      ) : (
                        beat.notes.map((note) => {
                          const tier = velocityToDynamicTier(note.velocity);
                          const colorInfo = getNoteColorInfo(note.midi);
                          const topPx = 14 + (note.string - 1) * rowHeight - 12;
                          const isSelected =
                            selectedRef?.beatId === beat.id &&
                            selectedRef?.noteId === note.id;

                          const bubbleColor =
                            colorMode === 'notes'
                              ? colorInfo.hex
                              : tier === 'f'
                                ? '#EA580C'
                                : tier === 'mf'
                                  ? '#D97706'
                                  : '#64748B';

                          // Visual sustain bar length for longer held notes (>= 1/4)
                          const tailWidth =
                            sixteenths >= 16
                              ? widthPx - 36
                              : sixteenths >= 8
                                ? widthPx - 34
                                : sixteenths >= 4
                                  ? widthPx - 32
                                  : 0;

                          return (
                            <div
                              key={note.id}
                              style={{ top: `${topPx}px` }}
                              className="absolute left-2 flex items-center"
                            >
                              {/* Proportional Sustain Tail Bar showing note length visually */}
                              {tailWidth > 6 && (
                                <div
                                  style={{
                                    width: `${tailWidth}px`,
                                    backgroundColor: bubbleColor,
                                  }}
                                  className="absolute left-[14px] h-[9px] rounded-r-full opacity-35 pointer-events-none"
                                />
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedRef({ beatId: beat.id, noteId: note.id });
                                  onAuditionBeat(beat);
                                }}
                                style={{ backgroundColor: bubbleColor }}
                                className={`relative z-10 min-w-[26px] h-[25px] px-1.5 rounded-full text-white font-mono-tab text-[14px] sm:text-[15px] font-extrabold flex items-center justify-center leading-none shadow-xs transition-transform cursor-pointer ${
                                  isSelected ? 'ring-3 ring-slate-900 scale-115 z-20' : 'hover:scale-110'
                                }`}
                                title={`${colorInfo.frName} (${midiToNoteName(note.midi)}) · Corde ${instrument.stringLabels[note.string - 1]} · Case ${note.fret} · ${durationBeatsLabel(beat.duration)}`}
                              >
                                {note.techniques.deadNote ? 'X' : note.fret}
                              </button>
                            </div>
                          );
                        })
                      )}

                      {/* Clear Bottom Label: French Note Name + Plain Beat Count OR Silence Beat Count */}
                      {beat.isRest || beat.notes.length === 0 ? (
                        <div
                          className="absolute inset-x-0 text-center text-[10px] font-bold leading-none text-amber-700 truncate"
                          style={{ top: `${staffHeight + 26}px` }}
                        >
                          Pause · {durationBeatsLabel(beat.duration)}
                        </div>
                      ) : (
                        <div
                          className="absolute inset-x-0 text-left pl-2.5 text-[10px] font-bold leading-none truncate"
                          style={{
                            top: `${staffHeight + 26}px`,
                            color:
                              colorMode === 'notes'
                                ? getNoteColorInfo(beat.notes[0].midi).darkText
                                : beatTier === 'f'
                                  ? '#EA580C'
                                  : beatTier === 'mf'
                                    ? '#B45309'
                                    : '#64748B',
                          }}
                        >
                          {colorMode === 'notes'
                            ? `${getNoteColorInfo(beat.notes[0].midi).frName} · ${durationBeatsLabel(beat.duration)}`
                            : beatTier}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Bright Note & Silence Editor (Duration, String/Fret Fix, Insert Pause Before/After, Prev/Next!) */}
        {selectedData && (
          <div className="pt-1.5 mt-1 border-t border-slate-200 flex flex-wrap items-center justify-between gap-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {/* Quick Prev / Next Note Stepper so user can set durations one by one smoothly */}
              <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5">
                <button
                  type="button"
                  disabled={selectedData.timelineIdx <= 0}
                  onClick={() => selectTimelineIndex(selectedData.timelineIdx - 1)}
                  title="Note précédente"
                  aria-label="Note précédente"
                  className="w-6 h-6 rounded-md hover:bg-white text-slate-700 disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1 font-mono-tab text-[10px] font-extrabold text-slate-500">
                  {selectedData.timelineIdx + 1}/{timelineBeats.length}
                </span>
                <button
                  type="button"
                  disabled={selectedData.timelineIdx >= timelineBeats.length - 1}
                  onClick={() => selectTimelineIndex(selectedData.timelineIdx + 1)}
                  title="Note suivante"
                  aria-label="Note suivante"
                  className="w-6 h-6 rounded-md hover:bg-white text-slate-700 disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {selectedData.note ? (
                <span
                  className="px-2 py-0.5 rounded-md font-bold text-white"
                  style={{ backgroundColor: getNoteColorInfo(selectedData.note.midi).hex }}
                >
                  {getNoteColorInfo(selectedData.note.midi).frName} ·{' '}
                  {instrument.stringLabels[selectedData.note.string - 1]}·{selectedData.note.fret}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md font-bold bg-amber-100 text-amber-900">
                  Pause
                </span>
              )}

              {/* 1-Tap Duration Editor for BOTH Notes & Silences! */}
              <div className="flex items-center gap-0.5 bg-sky-50/70 border border-sky-200 rounded-lg p-0.5">
                <span className="px-1 text-[10px] text-sky-800 font-bold">Durée</span>
                {BEAT_DURATION_BUTTONS.map((bc) => (
                  <button
                    key={bc.value}
                    type="button"
                    onClick={() => onUpdateBeatDuration(selectedData.beat.id, bc.value)}
                    title={bc.title}
                    className={`h-6 px-1.5 rounded-md font-mono-tab text-[11px] font-extrabold transition-colors cursor-pointer ${
                      selectedData.beat.duration === bc.value
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-sky-900 hover:bg-sky-100'
                    }`}
                  >
                    {bc.label}
                  </button>
                ))}
              </div>

              {/* Direct String & Fret Correction (fix a wrong string or wrong fret number in 1 tap!) */}
              {selectedData.note && (
                <>
                  {/* String Picker: every string on the instrument */}
                  <div className="flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-lg p-0.5">
                    <span className="px-1 text-[10px] text-slate-600 font-bold">Corde</span>
                    {instrument.stringLabels.map((lbl, sIdx) => {
                      const strNum = sIdx + 1;
                      const isCurr = selectedData.note!.string === strNum;
                      const occupied = selectedData.beat.notes.some(
                        (o) => o.id !== selectedData.note!.id && o.string === strNum
                      );
                      return (
                        <button
                          key={`${lbl}-${strNum}`}
                          type="button"
                          disabled={occupied}
                          onClick={() => {
                            const fret = Math.min(
                              instrument.fretCount,
                              Math.max(0, selectedData.note!.fret)
                            );
                            const newMidi = instrument.tuning[sIdx] + fret;
                            onUpdateNote(
                              selectedData.measureIndex,
                              selectedData.beatIndex,
                              selectedData.note!.id,
                              (n) => ({
                                ...n,
                                string: strNum,
                                fret,
                                midi: newMidi,
                                originalMidi: newMidi,
                              })
                            );
                            onAuditionMidi(newMidi);
                          }}
                          className={`h-6 min-w-[24px] px-1.5 rounded-md font-mono-tab text-[11px] font-extrabold transition-colors cursor-pointer disabled:opacity-30 ${
                            isCurr
                              ? 'bg-slate-900 text-white shadow-xs'
                              : 'text-slate-700 hover:bg-white'
                          }`}
                          title={`Déplacer sur la corde ${lbl}`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>

                  {/* Fret Number Correction: - [number] + */}
                  <div className="flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-lg p-0.5">
                    <span className="px-1 text-[10px] text-slate-600 font-bold">Case</span>
                    <button
                      type="button"
                      disabled={selectedData.note.fret <= 0}
                      onClick={() => {
                        const nextFret = Math.max(0, selectedData.note!.fret - 1);
                        const newMidi =
                          instrument.tuning[selectedData.note!.string - 1] + nextFret;
                        onUpdateNote(
                          selectedData.measureIndex,
                          selectedData.beatIndex,
                          selectedData.note!.id,
                          (n) => ({
                            ...n,
                            fret: nextFret,
                            midi: newMidi,
                            originalMidi: newMidi,
                          })
                        );
                        onAuditionMidi(newMidi);
                      }}
                      aria-label="Case précédente"
                      className="w-6 h-6 rounded-md bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 text-slate-800 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={instrument.fretCount}
                      value={selectedData.note.fret}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        if (Number.isNaN(raw)) return;
                        const nextFret = Math.min(instrument.fretCount, Math.max(0, raw));
                        const newMidi =
                          instrument.tuning[selectedData.note!.string - 1] + nextFret;
                        onUpdateNote(
                          selectedData.measureIndex,
                          selectedData.beatIndex,
                          selectedData.note!.id,
                          (n) => ({
                            ...n,
                            fret: nextFret,
                            midi: newMidi,
                            originalMidi: newMidi,
                          })
                        );
                        onAuditionMidi(newMidi);
                      }}
                      aria-label="Numéro de case"
                      className="w-9 h-6 text-center font-mono-tab text-xs font-extrabold text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      disabled={selectedData.note.fret >= instrument.fretCount}
                      onClick={() => {
                        const nextFret = Math.min(
                          instrument.fretCount,
                          selectedData.note!.fret + 1
                        );
                        const newMidi =
                          instrument.tuning[selectedData.note!.string - 1] + nextFret;
                        onUpdateNote(
                          selectedData.measureIndex,
                          selectedData.beatIndex,
                          selectedData.note!.id,
                          (n) => ({
                            ...n,
                            fret: nextFret,
                            midi: newMidi,
                            originalMidi: newMidi,
                          })
                        );
                        onAuditionMidi(newMidi);
                      }}
                      aria-label="Case suivante"
                      className="w-6 h-6 rounded-md bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 text-slate-800 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </>
              )}

              {/* Insert Silence BEFORE or AFTER this beat (so you can add a pause between two notes!) */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const newRestId = onInsertRestRelative(selectedData.beat.id, 'before');
                    setSelectedRef({ beatId: newRestId, noteId: null });
                  }}
                  title="Insérer un silence juste AVANT cette note"
                  className="h-7 px-2 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                >
                  + Pause avant
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const newRestId = onInsertRestRelative(selectedData.beat.id, 'after');
                    setSelectedRef({ beatId: newRestId, noteId: null });
                  }}
                  title="Insérer un silence juste APRÈS cette note"
                  className="h-7 px-2 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                >
                  + Pause après
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onDeleteBeat(selectedData.beat.id);
                  setSelectedRef(null);
                }}
                className="h-7 px-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold cursor-pointer hover:bg-red-100"
              >
                Supprimer
              </button>
              <button
                type="button"
                onClick={() => setSelectedRef(null)}
                aria-label="Fermer"
                className="h-7 w-7 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
