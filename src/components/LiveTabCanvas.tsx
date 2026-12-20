import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Undo2, X } from 'lucide-react';
import type {
  NoteDurationValue,
  NoteTechniques,
  TabBeat,
  TabMeasure,
  TabNote,
  TargetInstrument,
} from '../types/music';
import { DURATION_OPTIONS } from '../data/instruments';
import { getAlternatePositions, midiToNoteName } from '../engine/tabMapper';

interface LiveTabCanvasProps {
  measures: TabMeasure[];
  instrument: TargetInstrument;
  soundName: string;
  playingPosition: { measureIndex: number; beatIndex: number } | null;
  baseOctave: number;
  onChangeOctave: (oct: number) => void;
  selectedDuration: NoteDurationValue;
  onChangeDuration: (dur: NoteDurationValue) => void;
  onInsertRest: () => void;
  onUndo: () => void;
  canUndo: boolean;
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

export function LiveTabCanvas({
  measures,
  instrument,
  soundName,
  playingPosition,
  baseOctave,
  onChangeOctave,
  selectedDuration,
  onChangeDuration,
  onInsertRest,
  onUndo,
  canUndo,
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

  // Flatten beats for clean continuous horizontal fingerstyle timeline (just like the photo!)
  const timelineBeats: {
    measureIndex: number;
    beatIndex: number;
    beat: TabBeat;
    isMeasureStart: boolean;
  }[] = [];

  measures.forEach((m, mIdx) => {
    m.beats.forEach((b, bIdx) => {
      timelineBeats.push({
        measureIndex: mIdx,
        beatIndex: bIdx,
        beat: b,
        isMeasureStart: bIdx === 0 && mIdx > 0,
      });
    });
  });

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
  const rowHeight = stringCount <= 4 ? 22 : stringCount <= 6 ? 16 : 14;
  const staffHeight = rowHeight * (stringCount - 1);

  return (
    <section
      aria-label="Tablature Live Fingerstyle"
      className="px-2 sm:px-3 pt-1.5 pb-1 shrink-0 flex flex-col"
    >
      <div className="bg-[#1A1C23] border border-[#2C303C] rounded-xl px-3 sm:px-4 py-1.5 flex flex-col gap-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        {/* Subtle Top Header inside the Live Tab Box */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[11px] sm:text-xs font-semibold tracking-[0.08em] text-slate-300 uppercase whitespace-nowrap">
              TABLATURE LIVE (FINGERSTYLE)
            </h1>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
            <span className="text-[11px] text-slate-400 hidden sm:inline truncate">
              Clavier {soundName} → {instrument.shortName} ({instrument.tuningLabel})
            </span>
          </div>

          {/* Subtle Inline Quick Controls (Octave, Rhythm Value, Rest, Undo) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Octave Shift */}
            <div className="flex items-center bg-[#13151B] border border-[#292D38] rounded-lg px-1">
              <button
                type="button"
                onClick={() => onChangeOctave(Math.max(1, baseOctave - 1))}
                aria-label="Octave inférieure"
                className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-mono-tab text-[11px] text-slate-300 px-1 whitespace-nowrap">
                Oct C{baseOctave}–C{baseOctave + 2}
              </span>
              <button
                type="button"
                onClick={() => onChangeOctave(Math.min(5, baseOctave + 1))}
                aria-label="Octave supérieure"
                className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {/* Duration Quick Switch */}
            <div className="flex items-center bg-[#13151B] border border-[#292D38] rounded-lg p-0.5">
              {DURATION_OPTIONS.filter((d) => d.value >= -1).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeDuration(opt.value)}
                  className={`h-6 px-2 rounded font-mono-tab text-[11px] font-medium transition-colors cursor-pointer ${
                    selectedDuration === opt.value
                      ? 'bg-[#2C313F] text-[#F8D08B] font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onInsertRest}
              className="h-7 px-2.5 rounded-lg bg-[#13151B] border border-[#292D38] hover:border-slate-500 text-[11px] text-slate-300 cursor-pointer whitespace-nowrap"
            >
              Silence
            </button>

            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Annuler la dernière note"
              title="Annuler"
              className="h-7 w-7 rounded-lg bg-[#13151B] border border-[#292D38] hover:border-slate-500 disabled:opacity-35 text-slate-300 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Continuous Horizontal Fingerstyle Staff */}
        <div className="relative flex items-stretch select-none pt-2 pb-1">
          {/* Fixed Left String Names Column (A / E / C / g or e / B / G / D / A / E) */}
          <div
            className="w-8 shrink-0 flex flex-col justify-between pr-2.5 border-r border-[#555B6E] z-10"
            style={{ height: `${staffHeight + 16}px`, paddingTop: '6px', paddingBottom: '10px' }}
          >
            {instrument.stringLabels.map((lbl, idx) => (
              <span
                key={`${instrument.id}-${idx}`}
                className="font-mono-tab text-sm sm:text-[15px] font-semibold text-slate-200 leading-none text-right"
              >
                {lbl}
              </span>
            ))}
          </div>

          {/* Horizontally Scrollable Staff Lines + Glowing Fret Numbers */}
          <div
            ref={scrollContainerRef}
            className="relative flex-1 overflow-x-auto tab-scroll-dark pl-3 pr-6"
          >
            <div
              className="relative min-w-full"
              style={{
                width: `${Math.max(760, timelineBeats.length * 56 + 120)}px`,
                height: `${staffHeight + 44}px`,
              }}
            >
              {/* Horizontal String Lines */}
              <div
                className="absolute left-0 right-0 top-[13px] pointer-events-none"
                style={{ height: `${staffHeight}px` }}
              >
                {instrument.tuning.map((_, sIdx) => (
                  <div
                    key={sIdx}
                    className="absolute left-0 right-0 bg-[#4A5060]/85"
                    style={{
                      top: `${sIdx * rowHeight}px`,
                      height: sIdx === stringCount - 1 ? '1.5px' : '1px',
                    }}
                  />
                ))}
              </div>

              {/* Empty state hint */}
              {timelineBeats.length === 0 && (
                <div
                  className="absolute left-4 text-xs text-slate-400"
                  style={{ top: `${staffHeight / 2 + 4}px` }}
                >
                  Touchez les touches du clavier ci-dessous : chaque touche écrit automatiquement sa case sur la bonne corde.
                </div>
              )}

              {/* Beat Columns with Glowing Fret Numbers + Dynamic Labels (p / mf / f) */}
              <div className="relative z-10 flex items-start h-full">
                {timelineBeats.map(({ measureIndex, beatIndex, beat, isMeasureStart }) => {
                  const isPlaying =
                    playingPosition?.measureIndex === measureIndex &&
                    playingPosition?.beatIndex === beatIndex;

                  const avgVelocity =
                    beat.notes.length > 0
                      ? beat.notes.reduce((s, n) => s + n.velocity, 0) / beat.notes.length
                      : 80;
                  const beatTier = velocityToDynamicTier(avgVelocity);

                  return (
                    <div
                      key={beat.id}
                      data-beat={`${measureIndex}-${beatIndex}`}
                      onClick={() => onAuditionBeat(beat)}
                      className={`relative w-[54px] shrink-0 h-full cursor-pointer transition-colors rounded-lg ${
                        isPlaying ? 'bg-[#F5A642]/12 ring-1 ring-[#F5A642]/60' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      {/* Subtle Measure Bar Line */}
                      {isMeasureStart && (
                        <div
                          className="absolute left-0 top-[13px] w-[1px] bg-[#52586A]/70 pointer-events-none"
                          style={{ height: `${staffHeight}px` }}
                        />
                      )}

                      {/* Chord label subtly above staff when multi-note chord */}
                      {beat.chordLabel && (
                        <div className="absolute -top-2 inset-x-0 text-center font-mono-tab text-[10px] font-semibold text-[#F8D08B] truncate">
                          {beat.chordLabel}
                        </div>
                      )}

                      {/* Notes on Strings */}
                      {beat.isRest || beat.notes.length === 0 ? (
                        <div
                          className="absolute inset-x-0 flex items-center justify-center font-mono-tab text-sm text-slate-500"
                          style={{ top: `${staffHeight / 2 + 2}px` }}
                        >
                          —
                        </div>
                      ) : (
                        beat.notes.map((note) => {
                          const tier = velocityToDynamicTier(note.velocity);
                          const topPx = 13 + (note.string - 1) * rowHeight - 12;
                          const isSelected =
                            selectedRef?.measureIndex === measureIndex &&
                            selectedRef?.beatIndex === beatIndex &&
                            selectedRef?.noteId === note.id;

                          const glowClass =
                            tier === 'f'
                              ? 'fret-glow-f'
                              : tier === 'mf'
                                ? 'fret-glow-mf'
                                : 'fret-glow-p';

                          return (
                            <button
                              key={note.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRef({ measureIndex, beatIndex, noteId: note.id });
                                onAuditionBeat(beat);
                              }}
                              style={{ top: `${topPx}px` }}
                              className={`absolute left-1/2 -translate-x-1/2 min-w-[26px] h-[24px] px-1 rounded-full bg-[#1A1C23] font-mono-tab text-[16px] sm:text-[18px] font-bold flex items-center justify-center leading-none transition-transform cursor-pointer ${glowClass} ${
                                isSelected ? 'ring-2 ring-[#F5A642] scale-110 z-20' : 'hover:scale-110'
                              }`}
                              title={`${midiToNoteName(note.midi)} · Corde ${instrument.stringLabels[note.string - 1]} · Case ${note.fret}`}
                            >
                              {note.techniques.deadNote ? 'X' : note.fret}
                            </button>
                          );
                        })
                      )}

                      {/* Dynamic Symbol Underneath Staff (p / mf / f) — Exact Match to Photo! */}
                      {!beat.isRest && beat.notes.length > 0 && (
                        <div
                          className={`absolute inset-x-0 text-center font-mono-tab text-[12px] font-semibold leading-none ${
                            beatTier === 'f'
                              ? 'text-[#FB784C]'
                              : beatTier === 'mf'
                                ? 'text-[#F6BA4F]'
                                : 'text-slate-300'
                          }`}
                          style={{ top: `${staffHeight + 25}px` }}
                        >
                          {beatTier}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Inline Dark Note Inspector (appears only when tapping a fret number) */}
        {selectedData && (
          <div className="pt-2 mt-1 border-t border-[#2C303C] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-tab font-semibold text-[#F8D08B]">
                {midiToNoteName(selectedData.note.midi)} · Corde{' '}
                {instrument.stringLabels[selectedData.note.string - 1]} · Case{' '}
                {selectedData.note.fret}
              </span>

              {/* Switch String/Fret for the exact same pitch */}
              <div className="flex items-center gap-1">
                <span className="text-slate-400">Corde :</span>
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
                      className={`h-7 px-2 rounded font-mono-tab text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-30 ${
                        isCurr
                          ? 'bg-[#F5A642] border-[#F5A642] text-[#14161C]'
                          : 'bg-[#222631] border-[#343946] text-slate-200 hover:border-[#F5A642]/60'
                      }`}
                    >
                      {instrument.stringLabels[pos.string - 1]}·{pos.fret}
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Quick Override (p / mf / f) */}
              <div className="flex items-center gap-1">
                {(
                  [
                    { label: 'p', vel: 48 },
                    { label: 'mf', vel: 86 },
                    { label: 'f', vel: 118 },
                  ] as const
                ).map((d) => {
                  const active = velocityToDynamicTier(selectedData.note.velocity) === d.label;
                  return (
                    <button
                      key={d.label}
                      type="button"
                      onClick={() =>
                        onUpdateNote(
                          selectedData.measureIndex,
                          selectedData.beatIndex,
                          selectedData.note.id,
                          (n) => ({ ...n, velocity: d.vel })
                        )
                      }
                      className={`h-7 px-2 rounded font-mono-tab text-[11px] font-bold border cursor-pointer ${
                        active
                          ? 'bg-slate-200 border-slate-200 text-[#14161C]'
                          : 'bg-[#222631] border-[#343946] text-slate-300'
                      }`}
                    >
                      {d.label}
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
                      className={`h-7 px-2 rounded text-[11px] font-medium border cursor-pointer ${
                        active
                          ? 'bg-[#F5A642]/20 border-[#F5A642] text-[#F8D08B]'
                          : 'bg-[#222631] border-[#343946] text-slate-300'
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
                className="h-7 px-2.5 rounded bg-[#3A1E22] border border-[#7F2D33] text-[#FCA5A5] text-[11px] font-semibold cursor-pointer"
              >
                Supprimer
              </button>
              <button
                type="button"
                onClick={() => setSelectedRef(null)}
                aria-label="Fermer"
                className="h-7 w-7 rounded hover:bg-[#2A2E39] text-slate-400 flex items-center justify-center cursor-pointer"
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
