import { useState } from 'react';
import {
  ChevronDown,
  Download,
  FolderOpen,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  SoundPreset,
  TargetInstrument,
  TargetInstrumentId,
} from '../types/music';
import { TARGET_INSTRUMENTS } from '../data/instruments';

interface StudioTopBarProps {
  isRecording: boolean;
  onToggleRecord: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onClear: () => void;
  soundPreset: SoundPreset;
  isSoundLoading?: boolean;
  onOpenSounds: () => void;
  targetInstrument: TargetInstrument;
  onSelectTargetInstrument: (id: TargetInstrumentId) => void;
  tempo: number;
  onChangeTempo: (bpm: number) => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  velocitySensitivity: 'height' | 'fixed';
  onToggleVelocitySensitivity: () => void;
  onOpenProjects: () => void;
  onOpenExport: () => void;
}

export function StudioTopBar({
  isRecording,
  onToggleRecord,
  isPlaying,
  onTogglePlay,
  onClear,
  soundPreset,
  isSoundLoading,
  onOpenSounds,
  targetInstrument,
  onSelectTargetInstrument,
  tempo,
  onChangeTempo,
  metronomeEnabled,
  onToggleMetronome,
  velocitySensitivity,
  onToggleVelocitySensitivity,
  onOpenProjects,
  onOpenExport,
}: StudioTopBarProps) {
  const [bpmOpen, setBpmOpen] = useState(false);

  return (
    <header className="relative z-30 bg-[#14161C] border-b border-[#242833] px-2.5 sm:px-4 py-1 flex items-center justify-between gap-2 shrink-0">
      {/* Brand Mark matching the warm amber waveform logo in the photo */}
      <div className="flex items-center gap-2 shrink-0 pr-1">
        <svg
          width="24"
          height="20"
          viewBox="0 0 24 20"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="1" y="8" width="2" height="4" rx="1" fill="#F5A642" opacity="0.6" />
          <rect x="5" y="5" width="2" height="10" rx="1" fill="#F5A642" opacity="0.85" />
          <rect x="9" y="2" width="2" height="16" rx="1" fill="#F5A642" />
          <rect x="13" y="4" width="2" height="12" rx="1" fill="#F5A642" />
          <rect x="17" y="6" width="2" height="8" rx="1" fill="#F5A642" opacity="0.85" />
          <rect x="21" y="8" width="2" height="4" rx="1" fill="#F5A642" opacity="0.6" />
        </svg>
        <span className="text-base sm:text-lg font-bold tracking-tight text-[#F5A642] whitespace-nowrap">
          MicroTab
        </span>
      </div>

      {/* Main Inline Dark Hardware Toolbar (horizontally scrollable on narrow screens) */}
      <div className="flex items-center gap-2 overflow-x-auto tab-scroll-dark py-0.5">
        {/* REC Button */}
        <button
          type="button"
          onClick={onToggleRecord}
          className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-bold tracking-wide flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            isRecording
              ? 'bg-[#6E1E22] border-[#EF4444] text-white shadow-[0_0_16px_rgba(239,68,68,0.45)]'
              : 'bg-[#2B1B1E] border-[#6A2B31] text-[#FCA5A5] hover:bg-[#3A2024]'
          }`}
          title="Activer / désactiver l'écriture automatique dans la tablature"
        >
          <span>REC</span>
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isRecording ? 'bg-[#FF4D4D] shadow-[0_0_8px_#FF4D4D]' : 'bg-[#EF4444]'
            }`}
          />
        </button>

        {/* PLAY Button */}
        <button
          type="button"
          onClick={onTogglePlay}
          className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-bold tracking-wide flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            isPlaying
              ? 'bg-[#1F5438] border-[#34D399] text-white shadow-[0_0_14px_rgba(52,211,153,0.35)]'
              : 'bg-[#182921] border-[#2C5B42] text-[#A7F3D0] hover:bg-[#1E352A]'
          }`}
        >
          <span>{isPlaying ? 'STOP' : 'PLAY'}</span>
          {isPlaying ? (
            <Square className="w-3 h-3 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
        </button>

        {/* EFFACER Button */}
        <button
          type="button"
          onClick={onClear}
          className="min-h-[40px] px-3 rounded-lg border border-[#323643] bg-[#20232B] hover:bg-[#2A2E38] text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>EFFACER</span>
          <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {/* Sound Preset Selector (Piano, Guitare, Ukulélé, Violon, Synthé...) */}
        <button
          type="button"
          onClick={onOpenSounds}
          className="min-h-[40px] px-3 rounded-lg border border-[#3B3328] bg-[#25211B] hover:bg-[#312B22] text-xs font-semibold text-[#F8D08B] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Choisir le son joué par le clavier (piano, guitare, ukulélé, violon...)"
        >
          <Volume2 className="w-3.5 h-3.5 text-[#F5A642] shrink-0" />
          <span className="max-w-[150px] truncate">
            {isSoundLoading ? `Chargement ${soundPreset.name}…` : `Son : ${soundPreset.name}`}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[#F5A642]/70 shrink-0" />
        </button>

        {/* Target Tablature Instrument Dropdown (exact match to "Ukulélé gCEA ▾") */}
        <div className="relative shrink-0">
          <select
            aria-label="Instrument et accordage de la tablature"
            value={targetInstrument.id}
            onChange={(e) => onSelectTargetInstrument(e.target.value as TargetInstrumentId)}
            className="min-h-[40px] pl-3 pr-7 rounded-lg border border-[#323643] bg-[#20232B] hover:bg-[#2A2E38] text-xs font-semibold text-slate-100 appearance-none cursor-pointer focus:outline-none focus:border-[#F5A642]"
          >
            {TARGET_INSTRUMENTS.map((inst) => (
              <option key={inst.id} value={inst.id} className="bg-[#1B1E26] text-slate-100">
                {inst.shortName} {inst.tuningLabel.replace(/\s+/g, '')}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>

        {/* BPM Button with Popover */}
        <button
          type="button"
          onClick={() => setBpmOpen((v) => !v)}
          className={`min-h-[40px] px-3 rounded-lg border font-mono-tab text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            bpmOpen || metronomeEnabled
              ? 'bg-[#282B36] border-[#F5A642]/70 text-[#F8D08B]'
              : 'bg-[#20232B] border-[#323643] text-slate-200 hover:bg-[#2A2E38]'
          }`}
        >
          {tempo} BPM
        </button>

        {/* Sensibilité : Hauteur (p/mf/f) Toggle matching the photo */}
        <button
          type="button"
          onClick={onToggleVelocitySensitivity}
          className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            velocitySensitivity === 'height'
              ? 'bg-[#20232B] border-[#363B48] text-slate-200 hover:border-[#F5A642]/60'
              : 'bg-[#1A1C22] border-[#2A2D37] text-slate-400 hover:text-slate-200'
          }`}
          title="En mode Hauteur, toucher le haut de la touche joue DOUX (p), le milieu NORMAL (mf) et le bas FORT (f)"
        >
          Sensibilité :{' '}
          <span className="font-semibold text-slate-100">
            {velocitySensitivity === 'height' ? 'Hauteur (p/mf/f)' : 'Fixe (mf)'}
          </span>
        </button>

        {/* Saved Projects Button */}
        <button
          type="button"
          onClick={onOpenProjects}
          aria-label="Projets enregistrés"
          title="Mes morceaux et exemples"
          className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-[#323643] bg-[#20232B] hover:bg-[#2A2E38] text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-4 h-4" />
        </button>

        {/* Primary Export GP5 CTA */}
        <button
          type="button"
          onClick={onOpenExport}
          className="min-h-[40px] px-3.5 rounded-lg bg-[#E59328] hover:bg-[#F5A642] active:scale-[0.98] text-[#14161C] text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Export .gp5</span>
        </button>
      </div>

      {/* Floating BPM & Metronome Popover */}
      {bpmOpen && (
        <div className="absolute right-4 top-[58px] z-50 bg-[#1C1F27] border border-[#343946] rounded-xl shadow-2xl p-3.5 w-64 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Tempo &amp; Métronome</span>
            <span className="font-mono-tab text-sm font-bold text-[#F5A642]">{tempo} BPM</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeTempo(Math.max(40, tempo - 4))}
              className="w-9 h-9 rounded-lg bg-[#262A35] hover:bg-[#323746] flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={40}
              max={200}
              value={tempo}
              onChange={(e) => onChangeTempo(Number(e.target.value))}
              className="flex-1 accent-[#F5A642] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => onChangeTempo(Math.min(200, tempo + 4))}
              className="w-9 h-9 rounded-lg bg-[#262A35] hover:bg-[#323746] flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={onToggleMetronome}
            className={`w-full min-h-[38px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              metronomeEnabled
                ? 'bg-[#3A2C1A] border-[#F5A642] text-[#F8D08B]'
                : 'bg-[#242832] border-[#343946] text-slate-300 hover:text-white'
            }`}
          >
            Métronome : {metronomeEnabled ? 'Activé' : 'Désactivé'}
          </button>
        </div>
      )}
    </header>
  );
}
