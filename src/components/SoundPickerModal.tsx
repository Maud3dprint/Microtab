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
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-gradient-to-r from-amber-50 via-white to-orange-50 shrink-0">
          <div>
            <h2 id="sound-picker-title" className="text-base font-bold text-slate-900">
              Choisir un instrument
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Piano, orgues, cornemuse, voix &amp; chœurs, guitares, ukulélé, violon, ou vos propres sons enregistrés au micro.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMic();
              }}
              className="min-h-[36px] px-3 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Enregistrer un son</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Audio Sliders & Category Filter */}
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Tous ({allPresets.length})
            </button>
            {SOUND_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <label className="flex items-center gap-2">
              <span>Vol</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(masterVolume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                className="w-20 accent-amber-500 cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Écho</span>
              <input
                type="range"
                min={0}
                max={80}
                value={Math.round(reverbMix * 100)}
                onChange={(e) => onChangeReverb(Number(e.target.value) / 100)}
                className="w-20 accent-amber-500 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Presets Grid */}
        <div className="p-4 overflow-y-auto tab-scroll-light grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 bg-slate-50/50">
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
                className={`text-left rounded-xl border-2 p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? isCustom
                      ? 'bg-violet-50 border-violet-500 shadow-xs'
                      : 'bg-amber-50 border-amber-500 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-amber-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      {isCustom && <Keyboard className="w-3.5 h-3.5 text-violet-600 shrink-0" />}
                      {preset.name}
                    </span>
                    {isSelected && (
                      <Check
                        className={`w-4 h-4 shrink-0 ${
                          isCustom ? 'text-violet-600' : 'text-amber-600'
                        }`}
                      />
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    {preset.categoryLabel}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1.5 leading-snug">
                    {preset.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                  <span className="flex items-center gap-1 font-medium text-slate-600">
                    <Volume2 className="w-3 h-3 text-amber-500" />
                    Écouter
                  </span>
                  <span
                    className={`font-bold ${
                      isSelected
                        ? isCustom
                          ? 'text-violet-700'
                          : 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {isSelected ? 'Actif' : 'Choisir'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
