import { useState } from 'react';
import { Check, Volume2, X } from 'lucide-react';
import type { SoundCategory, SoundPreset } from '../types/music';
import { SOUND_CATEGORIES, SOUND_PRESETS } from '../data/instruments';

interface SoundPickerModalProps {
  selectedSoundId: string;
  onSelectSound: (id: string) => void;
  onAuditionSound: (preset: SoundPreset) => void;
  masterVolume: number;
  onChangeVolume: (val: number) => void;
  reverbMix: number;
  onChangeReverb: (val: number) => void;
  onClose: () => void;
}

export function SoundPickerModal({
  selectedSoundId,
  onSelectSound,
  onAuditionSound,
  masterVolume,
  onChangeVolume,
  reverbMix,
  onChangeReverb,
  onClose,
}: SoundPickerModalProps) {
  const [activeCategory, setActiveCategory] = useState<SoundCategory | 'all'>('all');

  const filtered =
    activeCategory === 'all'
      ? SOUND_PRESETS
      : SOUND_PRESETS.filter((p) => p.category === activeCategory);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sound-picker-title"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="bg-[#181A21] border border-[#2E3240] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#272B36] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="sound-picker-title" className="text-base font-bold text-slate-100">
              Choisir le son du clavier
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Guitare, piano, ukulélé, violon, harpe, synthé… Quel que soit le son choisi, chaque touche continue d’écrire sur la bonne corde de votre tablature.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-[#252834] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Audio Sliders & Category Filter */}
        <div className="px-5 py-3 border-b border-[#272B36] flex flex-wrap items-center justify-between gap-3 bg-[#14161C] shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-[#F5A642] text-[#14161C]'
                  : 'bg-[#20232C] text-slate-300 hover:text-white'
              }`}
            >
              Tous ({SOUND_PRESETS.length})
            </button>
            {SOUND_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-[#F5A642] text-[#14161C]'
                    : 'bg-[#20232C] text-slate-300 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <span>Vol</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(masterVolume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                className="w-20 accent-[#F5A642] cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Reverb</span>
              <input
                type="range"
                min={0}
                max={80}
                value={Math.round(reverbMix * 100)}
                onChange={(e) => onChangeReverb(Number(e.target.value) / 100)}
                className="w-20 accent-[#F5A642] cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Presets Grid */}
        <div className="p-4 overflow-y-auto tab-scroll-dark grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {filtered.map((preset) => {
            const isSelected = preset.id === selectedSoundId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onSelectSound(preset.id);
                  onAuditionSound(preset);
                }}
                className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-[#2A2218] border-[#F5A642]'
                    : 'bg-[#1E212B] border-[#2C303D] hover:border-[#4B5163]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-100">{preset.name}</span>
                    {isSelected && <Check className="w-4 h-4 text-[#F5A642] shrink-0" />}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{preset.categoryLabel}</div>
                  <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                    {preset.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                  <span className="flex items-center gap-1 text-slate-300">
                    <Volume2 className="w-3 h-3 text-[#F5A642]" />
                    Écouter
                  </span>
                  <span className="font-semibold text-[#F5A642]">
                    {isSelected ? 'Actif' : 'Sélectionner'}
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
