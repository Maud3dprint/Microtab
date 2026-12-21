import { useState } from 'react';
import { Check, Keyboard, Mic, Volume2, X } from 'lucide-react';
import type { CustomSamplerInstrument, SoundCategory, SoundPreset } from '../types/music';
import {
  SOUND_CATEGORIES,
  SOUND_PRESETS,
  buildCustomSamplerPreset,
} from '../data/instruments';

interface SoundPickerModalProps {
  selectedSoundId: string;
  customSamplers: CustomSamplerInstrument[];
  onSelectSound: (id: string) => void;
  onAuditionSound: (preset: SoundPreset) => void;
  onOpenMic: () => void;
  masterVolume: number;
  onChangeVolume: (val: number) => void;
  reverbMix: number;
  onChangeReverb: (val: number) => void;
  onClose: () => void;
}

export function SoundPickerModal({
  selectedSoundId,
  customSamplers,
  onSelectSound,
  onAuditionSound,
  onOpenMic,
  masterVolume,
  onChangeVolume,
  reverbMix,
  onChangeReverb,
  onClose,
}: SoundPickerModalProps) {
  const [activeCategory, setActiveCategory] = useState<SoundCategory | 'all'>('all');

  const customPresets = customSamplers.map(buildCustomSamplerPreset);
  const allPresets = [...customPresets, ...SOUND_PRESETS];

  const filtered =
    activeCategory === 'all'
      ? allPresets
      : allPresets.filter((p) => p.category === activeCategory);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sound-picker-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-white border-2 border-slate-200 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden text-slate-800">
        {/* Friendly Simple Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-gradient-to-r from-amber-50 via-white to-orange-50 shrink-0">
          <div>
            <h2 id="sound-picker-title" className="text-base sm:text-lg font-extrabold text-slate-900">
              Choisis ton instrument
            </h2>
            <p className="text-xs text-slate-500">
              Appuie sur un instrument pour l’écouter et le choisir !
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMic();
              }}
              className="min-h-[38px] px-3 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Créer mon son</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>OK, je joue !</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Simple Category Filter & Volume */}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Tous
            </button>
            {SOUND_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs font-bold text-slate-600">
            <label className="flex items-center gap-1.5">
              <span>Son</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(masterVolume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                className="w-16 accent-amber-500 cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span>Écho</span>
              <input
                type="range"
                min={0}
                max={80}
                value={Math.round(reverbMix * 100)}
                onChange={(e) => onChangeReverb(Number(e.target.value) / 100)}
                className="w-16 accent-amber-500 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Clean, Big Kid-Friendly Instrument Tiles */}
        <div className="p-3.5 overflow-y-auto tab-scroll-light grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 bg-slate-50/50">
          {filtered.map((preset) => {
            const isSelected = preset.id === selectedSoundId;
            const isCustom = preset.engine === 'custom_sampler';
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onSelectSound(preset.id);
                  onAuditionSound(preset);
                }}
                className={`text-left rounded-2xl border-2 p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? isCustom
                      ? 'bg-violet-50 border-violet-500 shadow-sm'
                      : 'bg-amber-50 border-amber-500 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-amber-300'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-sm font-extrabold text-slate-900 leading-tight flex items-center gap-1.5">
                    {isCustom && <Keyboard className="w-4 h-4 text-violet-600 shrink-0" />}
                    {preset.name}
                  </span>
                  {isSelected && (
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-white ${
                        isCustom ? 'bg-violet-600' : 'bg-amber-500'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-500 truncate">{preset.categoryLabel}</span>
                  <Volume2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-amber-600' : 'text-slate-400'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
