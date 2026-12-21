import React, { useMemo, useRef, useState } from 'react';
import type { ColorDisplayMode, TargetInstrument } from '../types/music';
import { getNoteColorInfo } from '../data/instruments';

interface InteractiveFretboardProps {
  instrument: TargetInstrument;
  mode: 'guitar' | 'ukulele';
  colorMode: ColorDisplayMode;
  pressedFrets: Set<string>; // key format: `${stringNum}-${fret}` (1-based stringNum)
  onFretDown: (stringNum: number, fret: number, midi: number, velocity: number) => void;
  onFretUp: (stringNum: number, fret: number, midi: number) => void;
}

const SINGLE_INLAY_FRETS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_INLAY_FRETS = new Set([12]);

export function InteractiveFretboard({
  instrument,
  mode,
  colorMode,
  pressedFrets,
  onFretDown,
  onFretUp,
}: InteractiveFretboardProps) {
  const [highFrets, setHighFrets] = useState(false);
  const pointerMapRef = useRef<Map<number, { stringNum: number; fret: number; midi: number }>>(
    new Map()
  );

  // Show frets 1..12 by default (huge, effortless touch targets!), or high frets (11..22 for Guitar / 7..18 for Ukulele)
  // Fret 0 (Open String) is ALWAYS pinned on the left edge!
  const frettedNumbers = useMemo(() => {
    const start = highFrets ? (mode === 'guitar' ? 11 : 7) : 1;
    const count = 12;
    const maxFret = instrument.fretCount;
    const list: number[] = [];
    for (let i = 0; i < count; i++) {
      const f = start + i;
      if (f <= maxFret) list.push(f);
    }
    return list;
  }, [highFrets, mode, instrument.fretCount]);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    stringNum: number,
    fret: number,
    midi: number
  ) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const prev = pointerMapRef.current.get(e.pointerId);
    if (prev && (prev.stringNum !== stringNum || prev.fret !== fret)) {
      onFretUp(prev.stringNum, prev.fret, prev.midi);
    }
    pointerMapRef.current.set(e.pointerId, { stringNum, fret, midi });
    onFretDown(stringNum, fret, midi, 96);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const active = pointerMapRef.current.get(e.pointerId);
    if (active) {
      onFretUp(active.stringNum, active.fret, active.midi);
      pointerMapRef.current.delete(e.pointerId);
    }
  };

  const isUkulele = mode === 'ukulele';

  return (
    <section
      aria-label={
        isUkulele
          ? 'Manche de ukulélé interactif 4 cordes'
          : 'Manche de guitare interactif 6 cordes'
      }
      className="flex-1 min-h-0 w-full px-0 pb-[env(safe-area-inset-bottom)] pt-0.5 flex flex-col select-none relative z-20"
    >
      {/* Compact Fret Number Ruler + Easy Low/High Neck Switcher */}
      <div
        className={`w-full flex items-center border-t-2 shrink-0 ${
          isUkulele
            ? 'bg-[#3D2314] border-teal-500/40 text-amber-100'
            : 'bg-[#26180F] border-amber-500/40 text-amber-100'
        }`}
      >
        {/* Left Nut Column Header + Range Toggle */}
        <div className="w-[72px] sm:w-[88px] shrink-0 px-1.5 py-1 flex items-center justify-center border-r-4 border-amber-100/90">
          <button
            type="button"
            onClick={() => setHighFrets((v) => !v)}
            className={`px-2 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              highFrets
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'bg-white/15 hover:bg-white/25 text-amber-100'
            }`}
            title="Voir les cases aiguës du manche"
          >
            {highFrets
              ? isUkulele
                ? 'Cases 7–18'
                : 'Cases 11–22'
              : 'Cases 0–12'}
          </button>
        </div>

        {/* Fret Numbers Row */}
        <div
          className="flex-1 grid"
          style={{ gridTemplateColumns: `repeat(${frettedNumbers.length}, minmax(0, 1fr))` }}
        >
          {frettedNumbers.map((fret) => {
            const isMarker = SINGLE_INLAY_FRETS.has(fret) || DOUBLE_INLAY_FRETS.has(fret);
            return (
              <div
                key={fret}
                className={`py-1 text-center font-mono-tab text-[11px] sm:text-xs font-extrabold leading-none ${
                  isMarker ? 'text-amber-300' : 'text-amber-100/60'
                }`}
              >
                {fret}
              </div>
            );
          })}
        </div>
      </div>

      {/* 100% Full-Width Crafted Wooden Fretboard Body */}
      <div
        className="relative flex-1 min-h-0 w-full flex overflow-hidden touch-none"
        style={{
          background: isUkulele
            ? 'linear-gradient(180deg, #6E4226 0%, #59331B 50%, #4A2915 100%)'
            : 'linear-gradient(180deg, #472D1C 0%, #382215 50%, #2C1A0F 100%)',
        }}
      >
        {/* Background Mother-of-Pearl Inlay Dots */}
        <div className="pointer-events-none absolute inset-y-0 left-[72px] sm:left-[88px] right-0 grid z-[1]"
          style={{ gridTemplateColumns: `repeat(${frettedNumbers.length}, minmax(0, 1fr))` }}
        >
          {frettedNumbers.map((fret) => (
            <div
              key={`inlay-${fret}`}
              className="relative h-full border-r-2 border-amber-100/30 flex flex-col items-center justify-center"
            >
              {SINGLE_INLAY_FRETS.has(fret) && (
                <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-amber-100/25 shadow-inner" />
              )}
              {DOUBLE_INLAY_FRETS.has(fret) && (
                <div className="flex flex-col items-center justify-around h-[68%]">
                  <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-amber-100/30 shadow-inner" />
                  <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-amber-100/30 shadow-inner" />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Strings Rows (Top = Thinnest/Highest String e/A, Bottom = Thickest/Lowest String E/g — exact Tablature order!) */}
        <div className="relative z-10 flex-1 flex flex-col h-full w-full">
          {instrument.tuning.map((openMidi, sIdx) => {
            const stringNum = sIdx + 1;
            const stringLabel = instrument.stringLabels[sIdx] ?? `${stringNum}`;
            // Visual string thickness (thinner on top, thicker wound strings toward bottom)
            const thicknessPx = isUkulele
              ? sIdx === 0
                ? 2
                : sIdx === 1
                  ? 2.5
                  : sIdx === 2
                    ? 3.5
                    : 2.5
              : 1.5 + sIdx * 0.65;

            const openColor = getNoteColorInfo(openMidi);
            const openPressed = pressedFrets.has(`${stringNum}-0`);

            return (
              <div
                key={`string-row-${instrument.id}-${stringNum}`}
                className="relative flex-1 min-h-0 w-full flex items-stretch border-b border-black/15 last:border-b-0"
              >
                {/* Continuous Metallic / Nylon String Line spanning across the whole neck */}
                <div
                  className="pointer-events-none absolute left-[72px] sm:left-[88px] right-0 top-1/2 -translate-y-1/2 z-[2] shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
                  style={{
                    height: `${thicknessPx}px`,
                    background: isUkulele
                      ? 'linear-gradient(180deg, #F8FAFC 0%, #CBD5E1 60%, #94A3B8 100%)'
                      : sIdx >= 3
                        ? 'linear-gradient(180deg, #FDE68A 0%, #D97706 60%, #92400E 100%)'
                        : 'linear-gradient(180deg, #F8FAFC 0%, #CBD5E1 60%, #64748B 100%)',
                  }}
                />

                {/* PINNED LEFT COLUMN: Case 0 (Open String — e.g. A·0, E·0, C·0, g·0) */}
                <button
                  type="button"
                  onPointerDown={(e) => handlePointerDown(e, stringNum, 0, openMidi)}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  aria-label={`Corde ${stringLabel} à vide (case 0), note ${openColor.frName}`}
                  className={`relative z-10 w-[72px] sm:w-[88px] shrink-0 border-r-4 border-amber-100/90 flex items-center justify-center gap-1.5 px-1.5 transition-all touch-none cursor-pointer focus:outline-none ${
                    openPressed
                      ? 'scale-[0.96]'
                      : 'bg-[#F8F3E8] hover:bg-amber-50'
                  }`}
                  style={
                    openPressed
                      ? { backgroundColor: openColor.hex, color: '#FFFFFF' }
                      : undefined
                  }
                >
                  <span
                    className={`font-mono-tab text-sm sm:text-base font-extrabold leading-none ${
                      openPressed ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {stringLabel}
                  </span>
                  <span
                    className={`font-mono-tab text-xs sm:text-sm font-extrabold px-1.5 py-0.5 rounded-md leading-none ${
                      openPressed
                        ? 'bg-white/25 text-white'
                        : 'text-white shadow-xs'
                    }`}
                    style={
                      !openPressed
                        ? {
                            backgroundColor:
                              colorMode === 'notes' ? openColor.hex : '#334155',
                          }
                        : undefined
                    }
                  >
                    0
                  </span>
                  <span
                    className={`hidden sm:inline text-[10px] font-bold leading-none ${
                      openPressed ? 'text-white/95' : 'text-slate-500'
                    }`}
                  >
                    {openColor.frName}
                  </span>
                </button>

                {/* FRETTED CELLS (Cases 1..12 or High Frets) */}
                <div
                  className="flex-1 grid h-full"
                  style={{
                    gridTemplateColumns: `repeat(${frettedNumbers.length}, minmax(0, 1fr))`,
                  }}
                >
                  {frettedNumbers.map((fret) => {
                    const midi = openMidi + fret;
                    const noteColor = getNoteColorInfo(midi);
                    const isPressed = pressedFrets.has(`${stringNum}-${fret}`);

                    return (
                      <button
                        key={`cell-${stringNum}-${fret}`}
                        type="button"
                        onPointerDown={(e) => handlePointerDown(e, stringNum, fret, midi)}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        aria-label={`Corde ${stringLabel}, case ${fret}, note ${noteColor.frName}`}
                        className="relative z-10 h-full w-full flex items-center justify-center touch-none cursor-pointer focus:outline-none group"
                      >
                        {/* Pressed Vivid Musical Dot OR Clean Subtle Fret Guide Pill */}
                        {isPressed ? (
                          <div
                            className="w-[82%] max-w-[54px] h-[78%] max-h-[40px] rounded-full flex items-center justify-center gap-1 shadow-lg ring-3 ring-white scale-105 transition-transform"
                            style={{ backgroundColor: noteColor.hex }}
                          >
                            <span className="font-mono-tab text-xs sm:text-sm font-extrabold text-white leading-none">
                              {stringLabel}·{fret}
                            </span>
                          </div>
                        ) : (
                          <div
                            className="px-1.5 py-0.5 rounded-full flex items-center gap-0.5 transition-all group-hover:scale-110 bg-black/35 group-hover:bg-black/60 border border-white/15"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{
                                backgroundColor:
                                  colorMode === 'notes' ? noteColor.hex : '#FBBF24',
                              }}
                            />
                            <span className="font-mono-tab text-[10px] sm:text-[11px] font-extrabold text-amber-50/90 leading-none">
                              {fret}
                            </span>
                            <span className="hidden lg:inline text-[9px] font-semibold text-amber-100/70 leading-none">
                              {noteColor.frName}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
