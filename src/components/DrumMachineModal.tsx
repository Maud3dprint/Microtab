import { useEffect, useRef, useState } from 'react';
import { Drum, Play, RotateCcw, Square, Volume2, X } from 'lucide-react';
import type { DrumKitId, DrumLaneId, DrumSettings } from '../types/music';
import { DRUM_LANES, DRUM_PATTERNS, cloneDrumSteps } from '../data/instruments';
import { audioEngine } from '../engine/audioEngine';

interface DrumMachineModalProps {
  drums: DrumSettings;
  tempo: number;
  onChangeDrums: (updater: (prev: DrumSettings) => DrumSettings) => void;
  onClose: () => void;
}

export function DrumMachineModal({
  drums,
  tempo,
  onChangeDrums,
  onClose,
}: DrumMachineModalProps) {
  const [isAuditioning, setIsAuditioning] = useState(false);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const drumsRef = useRef(drums);
  drumsRef.current = drums;
  const tempoRef = useRef(tempo);
  tempoRef.current = tempo;

  useEffect(() => {
    void audioEngine.preloadDrumKit(drums.kitId);
  }, [drums.kitId]);

  const stopAudition = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsAuditioning(false);
    setActiveStep(null);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const toggleAudition = () => {
    if (isAuditioning) {
      stopAudition();
      return;
    }
    setIsAuditioning(true);
    let step = 0;
    const stepMs = (60000 / tempoRef.current) / 4;

    const trigger = () => {
      const current = drumsRef.current;
      setActiveStep(step);
      for (const lane of DRUM_LANES) {
        if (current.steps[lane.id]?.[step]) {
          const vel = step % 4 === 0 ? 110 : 90;
          audioEngine.playDrumHit(lane.id, current.kitId, vel);
        }
      }
      step = (step + 1) % 16;
    };

    trigger();
    timerRef.current = window.setInterval(trigger, stepMs);
  };

  const handleSelectPattern = (patternId: string) => {
    const pat = DRUM_PATTERNS.find((p) => p.id === patternId);
    if (!pat) return;
    onChangeDrums((prev) => ({
      ...prev,
      enabled: true,
      patternId: pat.id,
      kitId: pat.kitId,
      steps: cloneDrumSteps(pat.steps),
    }));
    void audioEngine.preloadDrumKit(pat.kitId);
  };

  const handleToggleStep = (lane: DrumLaneId, stepIdx: number) => {
    const willActivate = !drums.steps[lane][stepIdx];
    onChangeDrums((prev) => ({
      ...prev,
      enabled: true,
      patternId: 'custom',
      steps: {
        ...prev.steps,
        [lane]: prev.steps[lane].map((val, i) => (i === stepIdx ? !val : val)),
      },
    }));
    if (willActivate) {
      audioEngine.playDrumHit(lane, drums.kitId, 106);
    }
  };

  const handleClearGrid = () => {
    onChangeDrums((prev) => ({
      ...prev,
      patternId: 'custom',
      steps: {
        kick: Array<boolean>(16).fill(false),
        snare: Array<boolean>(16).fill(false),
        hihat: Array<boolean>(16).fill(false),
        openhat: Array<boolean>(16).fill(false),
        clap: Array<boolean>(16).fill(false),
        tom: Array<boolean>(16).fill(false),
      },
    }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drum-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-violet-50 via-white to-purple-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-xs">
              <Drum className="w-5 h-5" />
            </div>
            <div>
              <h2 id="drum-modal-title" className="text-base font-bold text-slate-900">
                Batterie &amp; Boîte à Rythmes
              </h2>
              <p className="text-xs text-slate-600">
                Choisissez un rythme en 1 clic ou dessinez votre propre batterie ({tempo} BPM).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onChangeDrums((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                drums.enabled
                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Batterie : {drums.enabled ? 'ACTIVÉE' : 'COUPÉE'}
            </button>

            <button
              type="button"
              onClick={toggleAudition}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isAuditioning
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-violet-100 border-violet-300 text-violet-900 hover:bg-violet-200'
              }`}
            >
              {isAuditioning ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>Arrêter</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Écouter</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                stopAudition();
                onClose();
              }}
              aria-label="Fermer"
              className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto tab-scroll-light space-y-4 bg-slate-50/50">
          {/* Kit & Volume */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">Kit :</span>
              {(
                [
                  { id: 'LM-2', label: 'Studio Acoustique' },
                  { id: 'TR-808', label: 'Électro 808' },
                ] as { id: DrumKitId; label: string }[]
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => {
                    onChangeDrums((prev) => ({ ...prev, kitId: k.id }));
                    void audioEngine.preloadDrumKit(k.id);
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    drums.kitId === k.id
                      ? 'bg-violet-600 border-violet-600 text-white shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Volume2 className="w-3.5 h-3.5 text-violet-600" />
                <span>Volume</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(drums.volume * 100)}
                  onChange={(e) => {
                    const vol = Number(e.target.value) / 100;
                    audioEngine.setDrumVolume(vol);
                    onChangeDrums((prev) => ({ ...prev, volume: vol }));
                  }}
                  className="w-24 accent-violet-600 cursor-pointer"
                />
              </label>

              <button
                type="button"
                onClick={handleClearGrid}
                className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Vider</span>
              </button>
            </div>
          </div>

          {/* Preset Grooves */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Rythmes prêts à jouer
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {DRUM_PATTERNS.map((pat) => {
                const isSelected = drums.patternId === pat.id;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => handleSelectPattern(pat.id)}
                    className={`rounded-xl border-2 px-2.5 py-2 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-violet-50 border-violet-500 text-violet-900 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-800 hover:border-violet-300'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{pat.name}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{pat.style}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 16-Step Color Sequencer Grid */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 overflow-x-auto tab-scroll-light">
            <div className="min-w-[600px] space-y-1.5">
              <div className="grid grid-cols-[112px_repeat(16,minmax(0,1fr))] gap-1 items-center text-center">
                <div className="text-left text-[10px] font-bold uppercase text-slate-400">
                  Séquenceur 16 pas
                </div>
                {Array.from({ length: 16 }, (_, idx) => (
                  <div
                    key={idx}
                    className={`font-mono-tab text-[10px] font-extrabold ${
                      activeStep === idx
                        ? 'text-violet-600'
                        : idx % 4 === 0
                          ? 'text-slate-700'
                          : 'text-slate-300'
                    }`}
                  >
                    {idx % 4 === 0 ? idx / 4 + 1 : '·'}
                  </div>
                ))}
              </div>

              {DRUM_LANES.map((lane) => (
                <div
                  key={lane.id}
                  className="grid grid-cols-[112px_repeat(16,minmax(0,1fr))] gap-1 items-center"
                >
                  <button
                    type="button"
                    onClick={() => audioEngine.playDrumHit(lane.id, drums.kitId, 112)}
                    className="text-left pr-2 py-1 text-xs font-bold text-slate-700 hover:text-violet-700 flex items-center gap-1.5 cursor-pointer truncate"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: lane.color }}
                    />
                    <span className="truncate">{lane.label}</span>
                  </button>

                  {drums.steps[lane.id].map((active, stepIdx) => {
                    const isQuarter = stepIdx % 4 === 0;
                    const isNow = activeStep === stepIdx;
                    return (
                      <button
                        key={stepIdx}
                        type="button"
                        onClick={() => handleToggleStep(lane.id, stepIdx)}
                        aria-label={`${lane.label} pas ${stepIdx + 1}`}
                        className={`h-8 rounded-lg border transition-all cursor-pointer ${
                          active
                            ? 'border-black/10 shadow-xs'
                            : isQuarter
                              ? 'bg-slate-100 border-slate-300 hover:border-slate-400'
                              : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                        } ${isNow ? 'ring-2 ring-slate-900 scale-[1.05]' : ''}`}
                        style={
                          active
                            ? { backgroundColor: lane.color }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Live Touch Drum Pads */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Pads tactiles en direct
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {DRUM_LANES.map((lane) => (
                <button
                  key={lane.id}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    audioEngine.playDrumHit(lane.id, drums.kitId, 116);
                  }}
                  className="min-h-[54px] rounded-xl border-2 bg-white active:scale-[0.95] flex flex-col items-center justify-center gap-1 transition-transform cursor-pointer select-none shadow-xs"
                  style={{ borderColor: lane.color }}
                >
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: lane.color }}
                  />
                  <span className="text-xs font-extrabold text-slate-800">{lane.short}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
