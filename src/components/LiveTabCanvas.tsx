import { useEffect, useRef, useState } from 'react';
import { Mic, Plus, Trash2, Undo2, VolumeX, X } from 'lucide-react';
import type {
  AudioClipTrack,
  ColorDisplayMode,
  NoteDurationValue,
  NoteTechniques,
  SongTrack,
  TabBeat,
  TabMeasure,
  TabNote,
  TargetInstrument,
} from '../types/music';
import {
  DURATION_OPTIONS,
  getDurationSixteenths,
  getNoteColorInfo,
} from '../data/instruments';
import { getAlternatePositions, midiToNoteName } from '../engine/tabMapper';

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
  onUpdateNote: (
    measureIndex: number,
    beatIndex: number,
    noteId: string,
    updater: (n: TabNote) => TabNote
  ) => void;
  onDeleteBeat: (measureIndex: number, beatIndex: number) => void;
}

export type DynamicTier = 'p' | 'mf' | 'f';

export function velocityToDynamicTier(velocity: number): DynamicTier {
  if (velocity < 66) return 'p';
  if (velocity < 102) return 'mf';
  return 'f';
}

const TECHNIQUE_CHIPS: { key: keyof NoteTechniques; label: string }[] = [
  { key: 'hammerPull', label: 'H/P' },
  { key: 'slide', label: 'Slide' },
  { key: 'palmMute', label: 'PM' },
  { key: 'letRing', label: 'Let Ring' },
  { key: 'vibrato', label: 'Vibrato' },
];

function beatWidthPx(duration: NoteDurationValue, dotted?: boolean): number {
  const sixteenths = getDurationSixteenths(duration, dotted);
  if (sixteenths >= 16) return 116; // Ronde
  if (sixteenths >= 8) return 88; // Blanche
  if (sixteenths >= 4) return 68; // Noire
  if (sixteenths >= 2) return 54; // Croche
  return 44; // Double
}

function durationShortFr(duration: NoteDurationValue): string {
  if (duration === -2) return 'Très long';
  if (duration === -1) return 'Long';
  if (duration === 0) return 'Moyen';
  if (duration === 1) return 'Court';
  return 'Rapide';
}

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
  onUpdateNote,
  onDeleteBeat,
}: LiveTabCanvasProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [selectedRef, setSelectedRef] = useState<{
    measureIndex: number;
    beatIndex: number;
    noteId: string;
  } | null>(null);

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

  // Auto-scroll to rightmost newest note when recording/adding notes
  useEffect(() => {
    if (!playingPosition && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        left: scrollContainerRef.current.scrollWidth,
        behavior: 'smooth',
      });
    }
  }, [timelineBeats.length, playingPosition]);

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

  const selectedData = (() => {
    if (!selectedRef) return null;
    const m = measures[selectedRef.measureIndex];
    const b = m?.beats[selectedRef.beatIndex];
    const n = b?.notes.find((item) => item.id === selectedRef.noteId);
    if (!m || !b || !n) return null;
    return { beat: b, note: n, ...selectedRef };
  })();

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
            {/* Simple 2-Mode Pill: En direct (rhythm live) vs Pas à pas (easy copy mode!) */}
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => {
                  if (!holdDurationAuto) onToggleHoldDurationAuto();
                }}
                className={`h-6 px-2 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                  holdDurationAuto
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Joue en direct : l'appli suit ton rythme et tes pauses"
              >
                En direct
              </button>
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
                title="Mode facile pour recopier une musique sans stress : choisis 1 temps, 2 temps..."
              >
                Pas à pas
              </button>
            </div>

            {/* Step-by-Step Copy Controls: Simple Beat Counts (½t, 1t, 2t, 4t) + Pause + 4-Beat Dots */}
            {!holdDurationAuto && (() => {
              const lastMeasure = measures[measures.length - 1];
              const usedSixteenths = lastMeasure
                ? lastMeasure.beats.reduce(
                    (sum, b) => sum + getDurationSixteenths(b.duration, b.dotted),
                    0
                  )
                : 0;
              const filledBeats = usedSixteenths / 4; // out of 4 beats
              const beatChoices: { value: NoteDurationValue; label: string; title: string }[] = [
                { value: 1, label: '½t', title: 'Note rapide (½ temps)' },
                { value: 0, label: '1t', title: 'Note normale (1 temps)' },
                { value: -1, label: '2t', title: 'Note longue (2 temps)' },
                { value: -2, label: '4t', title: 'Note très longue (4 temps)' },
              ];

              return (
                <>
                  <div className="flex items-center bg-sky-50 border border-sky-200 rounded-xl p-0.5">
                    {beatChoices.map((bc) => (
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

                  <button
                    type="button"
                    onClick={onInsertRest}
                    title="Ajouter une pause de la durée choisie"
                    className="h-7 px-2 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-[11px] font-extrabold text-amber-800 cursor-pointer whitespace-nowrap"
                  >
                    + Pause
                  </button>

                  {/* Visual 4-Beat Measure Counter (M1: ● ● ○ ○) */}
                  <div
                    className="hidden md:flex items-center gap-1 h-7 px-2 rounded-xl bg-slate-50 border border-slate-200"
                    title={`Mesure ${measures.length} : ${filledBeats} sur 4 temps`}
                  >
                    <span className="font-mono-tab text-[10px] font-extrabold text-slate-500">
                      M{measures.length}
                    </span>
                    {[1, 2, 3, 4].map((dotIdx) => {
                      const isFull = filledBeats >= dotIdx - 0.01;
                      const isHalf = !isFull && filledBeats >= dotIdx - 0.55;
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
                        <div
                          className="absolute inset-x-0 flex items-center justify-center font-mono-tab text-sm font-bold text-slate-400"
                          style={{ top: `${staffHeight / 2 + 2}px` }}
                        >
                          —
                        </div>
                      ) : (
                        beat.notes.map((note) => {
                          const tier = velocityToDynamicTier(note.velocity);
                          const colorInfo = getNoteColorInfo(note.midi);
                          const topPx = 14 + (note.string - 1) * rowHeight - 12;
                          const isSelected =
                            selectedRef?.measureIndex === measureIndex &&
                            selectedRef?.beatIndex === beatIndex &&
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
                                  setSelectedRef({ measureIndex, beatIndex, noteId: note.id });
                                  onAuditionBeat(beat);
                                }}
                                style={{ backgroundColor: bubbleColor }}
                                className={`relative z-10 min-w-[26px] h-[25px] px-1.5 rounded-full text-white font-mono-tab text-[14px] sm:text-[15px] font-extrabold flex items-center justify-center leading-none shadow-xs transition-transform cursor-pointer ${
                                  isSelected ? 'ring-3 ring-slate-900 scale-115 z-20' : 'hover:scale-110'
                                }`}
                                title={`${colorInfo.frName} (${midiToNoteName(note.midi)}) · Corde ${instrument.stringLabels[note.string - 1]} · Case ${note.fret} · ${durationShortFr(beat.duration)}`}
                              >
                                {note.techniques.deadNote ? 'X' : note.fret}
                              </button>
                            </div>
                          );
                        })
                      )}

                      {/* Clear Bottom Label: French Note Name (Do, Ré, Mi...) or Dynamic (p/mf/f) */}
                      {!beat.isRest && beat.notes.length > 0 && (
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
                            ? `${getNoteColorInfo(beat.notes[0].midi).frName}${
                                sixteenths >= 4 ? ` · ${DURATION_OPTIONS.find((d) => d.value === beat.duration)?.shortLabel ?? ''}` : ''
                              }`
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

        {/* Clean Bright Note Inspector (when user taps any fret circle) */}
        {selectedData && (
          <div className="pt-2 mt-1 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2 py-0.5 rounded-md font-bold text-white"
                style={{ backgroundColor: getNoteColorInfo(selectedData.note.midi).hex }}
              >
                {getNoteColorInfo(selectedData.note.midi).frName} · Corde{' '}
                {instrument.stringLabels[selectedData.note.string - 1]} · Case{' '}
                {selectedData.note.fret}
              </span>

              {/* Alternate String/Fret Positions */}
              <div className="flex items-center gap-1">
                <span className="text-slate-500 font-medium">Manche :</span>
                {getAlternatePositions(selectedData.note.midi, instrument).map((pos) => {
                  const isCurr =
                    pos.string === selectedData.note.string &&
                    pos.fret === selectedData.note.fret;
                  const occupied = selectedData.beat.notes.some(
                    (o) => o.id !== selectedData.note.id && o.string === pos.string
                  );
                  return (
                    <button
                      key={`${pos.string}-${pos.fret}`}
                      type="button"
                      disabled={occupied}
                      onClick={() =>
                        onUpdateNote(
                          selectedData.measureIndex,
                          selectedData.beatIndex,
                          selectedData.note.id,
                          (n) => ({ ...n, string: pos.string, fret: pos.fret })
                        )
                      }
                      className={`h-7 px-2 rounded-lg font-mono-tab text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-30 ${
                        isCurr
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {instrument.stringLabels[pos.string - 1]}·{pos.fret}
                    </button>
                  );
                })}
              </div>

              {/* Techniques */}
              <div className="flex items-center gap-1">
                {TECHNIQUE_CHIPS.map((tc) => {
                  const active = Boolean(selectedData.note.techniques[tc.key]);
                  return (
                    <button
                      key={tc.key}
                      type="button"
                      onClick={() =>
                        onUpdateNote(
                          selectedData.measureIndex,
                          selectedData.beatIndex,
                          selectedData.note.id,
                          (n) => ({
                            ...n,
                            techniques: { ...n.techniques, [tc.key]: !n.techniques[tc.key] },
                          })
                        )
                      }
                      className={`h-7 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        active
                          ? 'bg-amber-100 border-amber-400 text-amber-900'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {tc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onDeleteBeat(selectedData.measureIndex, selectedData.beatIndex);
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
