import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ColorDisplayMode, TargetInstrument } from '../types/music';
import { getNoteColorInfo } from '../data/instruments';
import { mapMidiNotesToFrets, midiToNoteName, quantizeDurationFromMs } from '../engine/tabMapper';
import { velocityToDynamicTier, type DynamicTier } from './LiveTabCanvas';

interface TabletPianoKeyboardProps {
  baseOctave: number; // default 4 -> C4..C6 (25 keys, 2 full octaves)
  pressedKeys: Map<number, number>; // midi -> velocity
  velocitySensitivity: 'height' | 'fixed';
  colorMode: ColorDisplayMode;
  holdDurationAuto: boolean;
  tempo: number;
  targetInstrument: TargetInstrument;
  tabGuideMode: 'none' | 'guitar' | 'ukulele';
  autoOctaveFold: boolean;
  onKeyDown: (midi: number, velocity: number) => void;
  onKeyUp: (midi: number) => void;
}

interface KeySpec {
  offset: number;
  midi: number;
  isBlack: boolean;
  keyNumberLabel: string;
  frName: string;
  letter: string;
  fullName: string;
  whiteIndex: number;
  mappedStringLabel: string;
  mappedFret: number;
  mappedStringNum: number;
  colorHex: string;
  colorSoftBg: string;
  colorDarkText: string;
}

const WHITE_OFFSETS = new Set([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24]);

function holdLengthLabel(heldMs: number, tempo: number): { label: string; pct: number } {
  const dur = quantizeDurationFromMs(heldMs, tempo);
  const wholeMs = (60000 / tempo) * 4;
  const pct = Math.min(100, Math.max(18, Math.round((heldMs / wholeMs) * 100)));
  if (dur === -2) return { label: 'Très long (1/1)', pct: 100 };
  if (dur === -1) return { label: 'Long (1/2)', pct };
  if (dur === 0) return { label: 'Moyen (1/4)', pct };
  if (dur === 1) return { label: 'Court (1/8)', pct };
  return { label: 'Rapide (1/16)', pct };
}

export function TabletPianoKeyboard({
  baseOctave,
  pressedKeys,
  velocitySensitivity,
  colorMode,
  holdDurationAuto,
  tempo,
  targetInstrument,
  tabGuideMode,
  autoOctaveFold,
  onKeyDown,
  onKeyUp,
}: TabletPianoKeyboardProps) {
  const pointerToMidiRef = useRef<Map<number, number>>(new Map());
  const [lastActiveBadge, setLastActiveBadge] = useState<{
    midi: number;
    tier: DynamicTier;
    frName: string;
    stringLabel: string;
    fret: number;
    colorHex: string;
    startedAt: number;
  } | null>(null);
  const [nowTick, setNowTick] = useState(() => performance.now());

  // Live animation tick while holding a key so the user SEES the note duration growing!
  useEffect(() => {
    if (!lastActiveBadge || !holdDurationAuto) return;
    const id = window.setInterval(() => setNowTick(performance.now()), 55);
    return () => window.clearInterval(id);
  }, [lastActiveBadge, holdDurationAuto]);

  const baseMidi = (baseOctave + 1) * 12;

  const keys = useMemo<KeySpec[]>(() => {
    const list: KeySpec[] = [];
    let whiteCounter = 0;
    for (let offset = 0; offset <= 24; offset++) {
      const isBlack = !WHITE_OFFSETS.has(offset);
      const midi = baseMidi + offset;
      const whiteIndex = isBlack ? whiteCounter - 1 : whiteCounter;
      const fullName = midiToNoteName(midi);
      const letter = fullName.replace(/\d+$/, '');
      const colorInfo = getNoteColorInfo(midi);

      const mapped = mapMidiNotesToFrets([midi], targetInstrument, 0, autoOctaveFold)[0];
      const mappedStringNum = mapped?.string ?? 1;
      const mappedStringLabel = targetInstrument.stringLabels[mappedStringNum - 1] ?? '?';
      const mappedFret = mapped?.fret ?? 0;

      list.push({
        offset,
        midi,
        isBlack,
        keyNumberLabel: isBlack ? `${whiteIndex + 1}#` : `${whiteIndex + 1}`,
        frName: colorInfo.frName,
        letter,
        fullName,
        whiteIndex,
        mappedStringLabel,
        mappedFret,
        mappedStringNum,
        colorHex: colorInfo.hex,
        colorSoftBg: colorInfo.softBg,
        colorDarkText: colorInfo.darkText,
      });
      if (!isBlack) whiteCounter++;
    }
    return list;
  }, [baseMidi, targetInstrument, autoOctaveFold]);

  const whiteKeys = useMemo(() => keys.filter((k) => !k.isBlack), [keys]);
  const blackKeys = useMemo(() => keys.filter((k) => k.isBlack), [keys]);

  const computeVelocity = (e: React.PointerEvent<HTMLButtonElement>): number => {
    if (velocitySensitivity === 'fixed') return 86;
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    if (relY < 0.34) return 48;
    if (relY < 0.67) return 86;
    return 118;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, keySpec: KeySpec) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const prev = pointerToMidiRef.current.get(e.pointerId);
    if (prev !== undefined && prev !== keySpec.midi) {
      onKeyUp(prev);
    }
    pointerToMidiRef.current.set(e.pointerId, keySpec.midi);
    const velocity = computeVelocity(e);
    const now = performance.now();
    setNowTick(now);
    setLastActiveBadge({
      midi: keySpec.midi,
      tier: velocityToDynamicTier(velocity),
      frName: keySpec.frName,
      stringLabel: keySpec.mappedStringLabel,
      fret: keySpec.mappedFret,
      colorHex: keySpec.colorHex,
      startedAt: now,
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
      aria-label="Clavier tactile 25 touches pleine largeur avec couleurs Do-Ré-Mi et durée d'appui"
      className="flex-1 min-h-0 w-full px-0 pb-[env(safe-area-inset-bottom)] pt-0.5 flex flex-col select-none relative z-20"
    >
      {/* 100% Full-Width Edge-to-Edge Piano Bed */}
      <div className="relative flex-1 min-h-0 w-full bg-slate-200 pt-[2px] border-t-2 border-slate-300 touch-none overflow-hidden">
        {/* Subtle Sensitivity Zone Lines when height sensitivity is active */}
        {velocitySensitivity === 'height' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-0 z-[5]">
            <div className="absolute inset-x-0 top-[34%] border-t border-dashed border-slate-400/35" />
            <div className="absolute inset-x-0 top-[67%] border-t border-dashed border-slate-400/35" />
          </div>
        )}

        {/* 15 Full-Width Edge-to-Edge White Keys */}
        <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-[2px] h-full w-full">
          {whiteKeys.map((k, idx) => {
            const pressedVel = pressedKeys.get(k.midi);
            const isPressed = pressedVel !== undefined;
            const isOuterEdge = idx === 0 || idx === whiteKeys.length - 1;
            const showFloatingBadge = isPressed && lastActiveBadge?.midi === k.midi;
            const holdInfo =
              showFloatingBadge && lastActiveBadge
                ? holdLengthLabel(Math.max(40, nowTick - lastActiveBadge.startedAt), tempo)
                : null;

            return (
              <button
                key={k.midi}
                type="button"
                onPointerDown={(e) => handlePointerDown(e, k)}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                aria-label={`Touche ${k.keyNumberLabel} ${k.frName} (${k.fullName})`}
                style={
                  isPressed
                    ? {
                        background:
                          colorMode === 'notes'
                            ? `linear-gradient(180deg, ${k.colorSoftBg} 0%, ${k.colorHex}55 100%)`
                            : 'linear-gradient(180deg, #FEF3C7 0%, #FCD34D 100%)',
                      }
                    : undefined
                }
                className={`tablet-key-white relative h-full rounded-b-xl rounded-t-[4px] flex flex-col items-center justify-end pb-3 sm:pb-3.5 touch-none cursor-pointer focus:outline-none overflow-hidden ${
                  isPressed ? 'is-pressed-color' : ''
                }`}
              >
                {/* DOUX / NORMAL / FORT hints on outer keys */}
                {isOuterEdge && velocitySensitivity === 'height' && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 bottom-14 flex flex-col justify-between py-2 text-center z-[6]">
                    <div className="text-[8px] sm:text-[9px] font-bold text-slate-400">DOUX</div>
                    <div className="text-[8px] sm:text-[9px] font-bold text-slate-400">MOYEN</div>
                    <div className="text-[8px] sm:text-[9px] font-bold text-slate-500">FORT</div>
                  </div>
                )}

                {/* Cheerful Simple Hold-Duration Bubble on Pressed Key */}
                {showFloatingBadge && lastActiveBadge && (
                  <div
                    className="pointer-events-none absolute top-[12%] left-1/2 -translate-x-1/2 z-30 px-2.5 py-1.5 rounded-2xl bg-white/95 border-2 shadow-lg whitespace-nowrap text-center min-w-[68px]"
                    style={{ borderColor: lastActiveBadge.colorHex }}
                  >
                    <div
                      className="text-sm font-extrabold leading-tight"
                      style={{ color: lastActiveBadge.colorHex }}
                    >
                      {lastActiveBadge.frName}
                      {tabGuideMode !== 'none' && (
                        <span className="ml-1 font-mono-tab text-[11px] text-slate-600">
                          {lastActiveBadge.stringLabel}·{lastActiveBadge.fret}
                        </span>
                      )}
                    </div>
                    {holdDurationAuto && holdInfo && (
                      <div className="mt-1 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-75"
                          style={{
                            width: `${holdInfo.pct}%`,
                            backgroundColor: lastActiveBadge.colorHex,
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Ultra-Visible White Key Tip Labels: Optional Guitar/Ukulele Corde·Case + Permanent Piano Number & Note */}
                <div className="relative z-10 flex flex-col items-center justify-end gap-0.5 pointer-events-none px-0.5">
                  {tabGuideMode !== 'none' && (
                    <span
                      className={`font-mono-tab text-[9px] sm:text-[10px] font-extrabold leading-none px-1 py-[2px] rounded border mb-0.5 whitespace-nowrap ${
                        tabGuideMode === 'guitar'
                          ? 'bg-amber-50/95 text-amber-800 border-amber-200/90'
                          : 'bg-teal-50/95 text-teal-800 border-teal-200/90'
                      }`}
                    >
                      {k.mappedStringLabel}·{k.mappedFret}
                    </span>
                  )}

                  <span
                    className={`font-mono-tab text-[10px] sm:text-xs font-extrabold leading-none ${
                      isPressed ? 'text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    {k.keyNumberLabel}
                  </span>

                  <span
                    className="text-xs sm:text-sm md:text-base font-extrabold leading-none flex items-baseline gap-[1px]"
                    style={{ color: colorMode === 'notes' ? k.colorDarkText : '#0F172A' }}
                  >
                    <span>{k.frName}</span>
                    {k.frName === 'Do' && (
                      <span className="text-[9px] sm:text-[10px] font-bold opacity-70">
                        {Math.floor(k.midi / 12) - 1}
                      </span>
                    )}
                  </span>
                </div>

                {/* Vivid Musical Color Stripe at the very tip of every white key */}
                {colorMode === 'notes' && (
                  <div
                    className="absolute inset-x-0 bottom-0 h-2.5 pointer-events-none"
                    style={{ backgroundColor: k.colorHex }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 10 Sculpted Black Keys — Ultra-Simple Note Name on Key Tip */}
        <div className="pointer-events-none absolute inset-x-0 top-[2px] bottom-0">
          {blackKeys.map((k) => {
            const pressedVel = pressedKeys.get(k.midi);
            const isPressed = pressedVel !== undefined;
            const showFloatingBadge = isPressed && lastActiveBadge?.midi === k.midi;
            const leftPercent = ((k.whiteIndex + 1) / 15) * 100;
            const holdInfo =
              showFloatingBadge && lastActiveBadge
                ? holdLengthLabel(Math.max(40, nowTick - lastActiveBadge.startedAt), tempo)
                : null;

            return (
              <button
                key={k.midi}
                type="button"
                onPointerDown={(e) => handlePointerDown(e, k)}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                aria-label={`Touche ${k.frName}`}
                style={{
                  left: `calc(${leftPercent}% - 2.35%)`,
                  width: '4.7%',
                  ...(isPressed
                    ? {
                        background:
                          colorMode === 'notes'
                            ? `linear-gradient(180deg, ${k.colorHex} 0%, #1E293B 100%)`
                            : 'linear-gradient(180deg, #F59E0B 0%, #B45309 100%)',
                      }
                    : {}),
                }}
                className={`tablet-key-black pointer-events-auto absolute top-0 h-[52%] rounded-b-lg rounded-t-[2px] z-20 flex flex-col items-center justify-end pb-2.5 touch-none cursor-pointer focus:outline-none overflow-hidden ${
                  isPressed ? 'is-pressed' : ''
                }`}
              >
                {showFloatingBadge && lastActiveBadge && (
                  <div
                    className="pointer-events-none absolute -bottom-11 left-1/2 -translate-x-1/2 z-30 px-2 py-1 rounded-xl bg-white border-2 shadow-lg whitespace-nowrap text-center min-w-[54px]"
                    style={{ borderColor: lastActiveBadge.colorHex }}
                  >
                    <div
                      className="text-xs font-extrabold leading-tight"
                      style={{ color: lastActiveBadge.colorHex }}
                    >
                      {lastActiveBadge.frName}
                    </div>
                    {holdDurationAuto && holdInfo && (
                      <div className="mt-0.5 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${holdInfo.pct}%`,
                            backgroundColor: lastActiveBadge.colorHex,
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {tabGuideMode !== 'none' && (
                  <span
                    className={`font-mono-tab text-[8px] sm:text-[9px] font-extrabold leading-none mb-0.5 pointer-events-none ${
                      tabGuideMode === 'guitar' ? 'text-amber-300' : 'text-teal-300'
                    }`}
                  >
                    {k.mappedStringLabel}·{k.mappedFret}
                  </span>
                )}

                <span className="text-[10px] sm:text-[11px] font-bold leading-none text-slate-100 pointer-events-none">
                  {k.frName}
                </span>

                {colorMode === 'notes' && (
                  <div
                    className="absolute inset-x-0 bottom-0 h-1.5 pointer-events-none opacity-85"
                    style={{ backgroundColor: k.colorHex }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
