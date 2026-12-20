import React, { useMemo, useRef, useState } from 'react';
import type { TargetInstrument } from '../types/music';
import { mapMidiNotesToFrets, midiToNoteName } from '../engine/tabMapper';
import { velocityToDynamicTier, type DynamicTier } from './LiveTabCanvas';

interface TabletPianoKeyboardProps {
  baseOctave: number; // default 3 -> C3..C5 (25 keys, 2 full octaves)
  pressedKeys: Map<number, number>; // midi -> velocity
  velocitySensitivity: 'height' | 'fixed';
  targetInstrument: TargetInstrument;
  autoOctaveFold: boolean;
  onKeyDown: (midi: number, velocity: number) => void;
  onKeyUp: (midi: number) => void;
}

interface KeySpec {
  offset: number;
  midi: number;
  isBlack: boolean;
  letter: string;
  fullName: string;
  whiteIndex: number;
  mappedStringLabel: string;
  mappedFret: number;
  mappedStringNum: number;
}

const WHITE_OFFSETS = new Set([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24]);

function dynamicBadgeLabel(tier: DynamicTier): string {
  if (tier === 'p') return 'DOUX (p)';
  if (tier === 'mf') return 'NORMAL (mf)';
  return 'FORT (f)';
}

export function TabletPianoKeyboard({
  baseOctave,
  pressedKeys,
  velocitySensitivity,
  targetInstrument,
  autoOctaveFold,
  onKeyDown,
  onKeyUp,
}: TabletPianoKeyboardProps) {
  const pointerToMidiRef = useRef<Map<number, number>>(new Map());
  const [lastActiveBadge, setLastActiveBadge] = useState<{
    midi: number;
    tier: DynamicTier;
    stringLabel: string;
    fret: number;
    relY: number;
  } | null>(null);

  const baseMidi = (baseOctave + 1) * 12;

  // Every single key pre-computes which string & fret it targets on the Guitar / Ukulele!
  const keys = useMemo<KeySpec[]>(() => {
    const list: KeySpec[] = [];
    let whiteCounter = 0;
    for (let offset = 0; offset <= 24; offset++) {
      const isBlack = !WHITE_OFFSETS.has(offset);
      const midi = baseMidi + offset;
      const whiteIndex = isBlack ? whiteCounter - 1 : whiteCounter;
      const fullName = midiToNoteName(midi);
      const letter = fullName.replace(/\d+$/, '');

      const mapped = mapMidiNotesToFrets([midi], targetInstrument, 2, autoOctaveFold)[0];
      const mappedStringNum = mapped?.string ?? 1;
      const mappedStringLabel = targetInstrument.stringLabels[mappedStringNum - 1] ?? '?';
      const mappedFret = mapped?.fret ?? 0;

      list.push({
        offset,
        midi,
        isBlack,
        letter,
        fullName,
        whiteIndex,
        mappedStringLabel,
        mappedFret,
        mappedStringNum,
      });
      if (!isBlack) whiteCounter++;
    }
    return list;
  }, [baseMidi, targetInstrument, autoOctaveFold]);

  const whiteKeys = useMemo(() => keys.filter((k) => !k.isBlack), [keys]);
  const blackKeys = useMemo(() => keys.filter((k) => k.isBlack), [keys]);

  const computeVelocity = (e: React.PointerEvent<HTMLButtonElement>): { velocity: number; relY: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    if (velocitySensitivity === 'fixed') {
      return { velocity: 86, relY };
    }
    // Top third = DOUX (p: ~48), Middle third = NORMAL (mf: ~86), Bottom third = FORT (f: ~118)
    if (relY < 0.34) return { velocity: 48, relY };
    if (relY < 0.67) return { velocity: 86, relY };
    return { velocity: 118, relY };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, keySpec: KeySpec) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const prev = pointerToMidiRef.current.get(e.pointerId);
    if (prev !== undefined && prev !== keySpec.midi) {
      onKeyUp(prev);
    }
    pointerToMidiRef.current.set(e.pointerId, keySpec.midi);
    const { velocity, relY } = computeVelocity(e);
    setLastActiveBadge({
      midi: keySpec.midi,
      tier: velocityToDynamicTier(velocity),
      stringLabel: keySpec.mappedStringLabel,
      fret: keySpec.mappedFret,
      relY,
    });
    onKeyDown(keySpec.midi, velocity);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const midi = pointerToMidiRef.current.get(e.pointerId);
    if (midi !== undefined) {
      onKeyUp(midi);
      pointerToMidiRef.current.delete(e.pointerId);
      setLastActiveBadge((curr) => (curr?.midi === midi ? null : curr));
    }
  };

  return (
    <section
      aria-label="Clavier tactile 25 touches pleine largeur avec zones de sensibilité et correspondance des cordes"
      className="flex-1 min-h-[58%] w-full px-0 pb-0 pt-1 flex flex-col select-none relative z-20"
    >
      {/* 100% Full-Width Edge-to-Edge Piano Bed */}
      <div className="relative flex-1 w-full bg-[#090A0D] pt-[2px] border-t border-[#2A2E3A] touch-none overflow-hidden">
        {/* Subtle Horizontal Sensitivity Zone Guide Lines across the keys */}
        {velocitySensitivity === 'height' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-0 z-[5]">
            <div className="absolute inset-x-0 top-[34%] border-t border-dashed border-slate-500/20" />
            <div className="absolute inset-x-0 top-[67%] border-t border-dashed border-slate-500/20" />
          </div>
        )}

        {/* 15 Full-Width Edge-to-Edge White Keys */}
        <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-[2px] h-full w-full">
          {whiteKeys.map((k, idx) => {
            const pressedVel = pressedKeys.get(k.midi);
            const isPressed = pressedVel !== undefined;
            const tier = isPressed ? velocityToDynamicTier(pressedVel) : null;
            const isOuterEdge = idx === 0 || idx === whiteKeys.length - 1;
            const showFloatingBadge = isPressed && lastActiveBadge?.midi === k.midi;

            const pressedClass =
              tier === 'f'
                ? 'is-pressed-f'
                : tier === 'mf'
                  ? 'is-pressed-mf'
                  : tier === 'p'
                    ? 'is-pressed-p'
                    : '';

            return (
              <button
                key={k.midi}
                type="button"
                onPointerDown={(e) => handlePointerDown(e, k)}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                aria-label={`Touche ${k.fullName}, corde ${k.mappedStringLabel}, case ${k.mappedFret}`}
                className={`tablet-key-white relative h-full rounded-b-xl rounded-t-[4px] flex flex-col items-center justify-end pb-3 touch-none cursor-pointer focus:outline-none ${pressedClass}`}
              >
                {/* DOUX (p) / NORMAL (mf) / FORT (f) Printed on Left & Right Outer Keys just like the photo! */}
                {isOuterEdge && velocitySensitivity === 'height' && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 bottom-14 flex flex-col justify-between py-4 text-center z-[6]">
                    <div className="text-[9px] sm:text-[10px] font-bold leading-tight text-slate-600/90">
                      <div>DOUX</div>
                      <div className="font-mono-tab font-semibold">(p)</div>
                    </div>
                    <div className="text-[9px] sm:text-[10px] font-bold leading-tight text-slate-600/90">
                      <div>NORMAL</div>
                      <div className="font-mono-tab font-semibold">(mf)</div>
                    </div>
                    <div className="text-[9px] sm:text-[10px] font-bold leading-tight text-slate-700/95">
                      <div>FORT</div>
                      <div className="font-mono-tab font-semibold">(f)</div>
                    </div>
                  </div>
                )}

                {/* Floating Dark Amber Dynamic + String/Fret Tooltip directly above the pressed key (exact photo detail!) */}
                {showFloatingBadge && lastActiveBadge && (
                  <div
                    style={{
                      top: `${Math.max(12, Math.min(64, lastActiveBadge.relY * 100 - 18))}%`,
                    }}
                    className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded-lg bg-[#231B14]/95 border border-[#F5A642] shadow-[0_6px_20px_rgba(0,0,0,0.65)] whitespace-nowrap text-center"
                  >
                    <div className="text-[11px] sm:text-xs font-bold text-[#FBE0A8] leading-tight">
                      {dynamicBadgeLabel(lastActiveBadge.tier)}
                    </div>
                    <div className="font-mono-tab text-[10px] text-[#F5A642] leading-tight mt-0.5">
                      Corde {lastActiveBadge.stringLabel} · Case {lastActiveBadge.fret}
                    </div>
                  </div>
                )}

                {/* String & Fret Mapping Indicator right above the Note Letter so every key knows its string! */}
                <span
                  className={`font-mono-tab text-[10px] sm:text-[11px] font-bold leading-none mb-1.5 px-1 py-0.5 rounded pointer-events-none ${
                    isPressed
                      ? 'bg-[#231B14]/85 text-[#F8D08B]'
                      : 'text-slate-500/90'
                  }`}
                >
                  {k.mappedStringLabel}·{k.mappedFret}
                </span>

                {/* Crisp Note Letter (C D E F G A B...) matching the photo */}
                <span
                  className={`text-sm sm:text-base md:text-lg font-semibold leading-none pointer-events-none ${
                    isPressed ? 'text-[#2A1A0A] font-bold' : 'text-[#23262E]'
                  }`}
                >
                  {k.letter}
                </span>
              </button>
            );
          })}
        </div>

        {/* 10 Sculpted Black Keys */}
        <div className="pointer-events-none absolute inset-x-0 top-[2px] bottom-0">
          {blackKeys.map((k) => {
            const pressedVel = pressedKeys.get(k.midi);
            const isPressed = pressedVel !== undefined;
            const showFloatingBadge = isPressed && lastActiveBadge?.midi === k.midi;
            const leftPercent = ((k.whiteIndex + 1) / 15) * 100;

            return (
              <button
                key={k.midi}
                type="button"
                onPointerDown={(e) => handlePointerDown(e, k)}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                aria-label={`Touche ${k.fullName}, corde ${k.mappedStringLabel}, case ${k.mappedFret}`}
                style={{
                  left: `calc(${leftPercent}% - 2.35%)`,
                  width: '4.7%',
                }}
                className={`tablet-key-black pointer-events-auto absolute top-0 h-[56%] rounded-b-lg rounded-t-[2px] z-20 flex flex-col items-center justify-end pb-2 touch-none cursor-pointer focus:outline-none ${
                  isPressed ? 'is-pressed' : ''
                }`}
              >
                {showFloatingBadge && lastActiveBadge && (
                  <div className="pointer-events-none absolute -bottom-11 left-1/2 -translate-x-1/2 z-30 px-2 py-1 rounded-lg bg-[#231B14]/95 border border-[#F5A642] shadow-xl whitespace-nowrap text-center">
                    <div className="text-[10px] font-bold text-[#FBE0A8] leading-tight">
                      {dynamicBadgeLabel(lastActiveBadge.tier)}
                    </div>
                    <div className="font-mono-tab text-[9px] text-[#F5A642] leading-tight">
                      {lastActiveBadge.stringLabel}·{lastActiveBadge.fret}
                    </div>
                  </div>
                )}

                <span
                  className={`font-mono-tab text-[9px] sm:text-[10px] font-semibold leading-none pointer-events-none ${
                    isPressed ? 'text-amber-100' : 'text-slate-400/80'
                  }`}
                >
                  {k.mappedStringLabel}·{k.mappedFret}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
