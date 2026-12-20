import { useState } from 'react';
import {
  ChevronDown,
  Disc3,
  Download,
  Drum,
  FolderOpen,
  Layers,
  Mic,
  Minus,
  Music2,
  Palette,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Timer,
  X,
} from 'lucide-react';
import type {
  ColorDisplayMode,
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
  isOverdubbing: boolean;
  overdubCountIn: number | null;
  onToggleOverdub: () => void;
  onClear: () => void;
  soundPreset: SoundPreset;
  isSoundLoading?: boolean;
  onOpenSounds: () => void;
  trackCount: number;
  audioClipCount: number;
  activeTrackName: string;
  activeTrackColor: string;
  onOpenTracks: () => void;
  drumsEnabled: boolean;
  onOpenDrums: () => void;
  onOpenMic: () => void;
  targetInstrument: TargetInstrument;
  onSelectTargetInstrument: (id: TargetInstrumentId) => void;
  tempo: number;
  onChangeTempo: (bpm: number) => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  velocitySensitivity: 'height' | 'fixed';
  onToggleVelocitySensitivity: () => void;
  holdDurationAuto: boolean;
  onToggleHoldDurationAuto: () => void;
  colorMode: ColorDisplayMode;
  onToggleColorMode: () => void;
  onOpenProjects: () => void;
  onOpenExport: () => void;
}

export function StudioTopBar({
  isRecording,
  onToggleRecord,
  isPlaying,
  onTogglePlay,
  isOverdubbing,
  overdubCountIn,
  onToggleOverdub,
  onClear,
  soundPreset,
  isSoundLoading,
  onOpenSounds,
  trackCount,
  audioClipCount,
  activeTrackName,
  activeTrackColor,
  onOpenTracks,
  drumsEnabled,
  onOpenDrums,
  onOpenMic,
  targetInstrument,
  onSelectTargetInstrument,
  tempo,
  onChangeTempo,
  metronomeEnabled,
  onToggleMetronome,
  velocitySensitivity,
  onToggleVelocitySensitivity,
  holdDurationAuto,
  onToggleHoldDurationAuto,
  colorMode,
  onToggleColorMode,
  onOpenProjects,
  onOpenExport,
}: StudioTopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const statusText =
    overdubCountIn !== null
      ? `Décompte ${overdubCountIn}…`
      : isOverdubbing
        ? `Enregistrement par-dessus · ${activeTrackName}`
        : isPlaying
          ? 'Lecture du morceau…'
          : isRecording
            ? `Prêt à écrire · ${activeTrackName}`
            : 'Mode écoute libre';

  return (
    <header className="relative z-30 bg-white border-b border-slate-200 px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 shrink-0 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
      {/* Brand + Clear "Where Am I?" Status Indicator */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-xs">
            <svg width="18" height="14" viewBox="0 0 24 20" fill="none" aria-hidden="true">
              <rect x="2" y="7" width="3" height="6" rx="1.5" fill="#FFFFFF" opacity="0.75" />
              <rect x="7" y="4" width="3" height="12" rx="1.5" fill="#FFFFFF" />
              <rect x="12" y="1" width="3" height="18" rx="1.5" fill="#FFFFFF" />
              <rect x="17" y="5" width="3" height="10" rx="1.5" fill="#FFFFFF" opacity="0.85" />
            </svg>
          </div>
          <span className="text-base font-extrabold tracking-tight text-slate-900 hidden sm:inline">
            MicroTab
          </span>
        </div>

        {/* Crystal-Clear Status Indicator */}
        <div
          className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${
            isOverdubbing
              ? 'bg-red-50 border-red-300 text-red-700'
              : isPlaying
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isOverdubbing ? 'animate-ping bg-red-500' : ''
            }`}
            style={!isOverdubbing ? { backgroundColor: activeTrackColor } : undefined}
          />
          <span className="max-w-[190px] truncate">{statusText}</span>
        </div>
      </div>

      {/* Simplified, Color-Coded Main Action Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto tab-scroll-light py-0.5">
        {/* 1. PLAY / STOP (Emerald Green) */}
        <button
          type="button"
          onClick={onTogglePlay}
          className={`min-h-[40px] px-3.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
            isPlaying && !isOverdubbing
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-emerald-500 hover:bg-emerald-600 text-white'
          }`}
        >
          {isPlaying && !isOverdubbing ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>STOP</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>ÉCOUTER</span>
            </>
          )}
        </button>

        {/* 2. RECORDING (Simple Coral Red Split: REC + Par-dessus) */}
        <div className="flex items-center rounded-xl overflow-hidden border border-red-300 shadow-xs shrink-0">
          <button
            type="button"
            onClick={onToggleRecord}
            className={`min-h-[38px] px-3 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isRecording
                ? 'bg-red-500 text-white'
                : 'bg-red-50 text-red-700 hover:bg-red-100'
            }`}
            title="Activer ou mettre en pause l'écriture des notes quand vous jouez"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isRecording ? 'bg-white' : 'bg-red-400'
              }`}
            />
            <span>REC</span>
          </button>
          <button
            type="button"
            onClick={onToggleOverdub}
            className={`min-h-[38px] px-3 text-xs font-bold flex items-center gap-1.5 border-l border-red-300 transition-colors cursor-pointer ${
              isOverdubbing
                ? 'bg-rose-700 text-white'
                : 'bg-white text-rose-700 hover:bg-rose-50'
            }`}
            title="Enregistrer en direct par-dessus vos autres pistes et la batterie (décompte 1-2-3-4)"
          >
            <Disc3 className={`w-3.5 h-3.5 ${isOverdubbing ? 'animate-spin' : ''}`} />
            <span>
              {overdubCountIn !== null
                ? `${overdubCountIn}…`
                : isOverdubbing
                  ? 'STOP'
                  : 'Par-dessus'}
            </span>
          </button>
        </div>

        {/* 3. INSTRUMENT SOUND (Warm Amber) */}
        <button
          type="button"
          onClick={onOpenSounds}
          className="min-h-[40px] px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Music2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="max-w-[135px] truncate">
            {isSoundLoading ? 'Chargement…' : soundPreset.name}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        </button>

        {/* 4. PISTES / MULTI-TRACKS (Sky Blue) */}
        <button
          type="button"
          onClick={onOpenTracks}
          className="min-h-[40px] px-3 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>Pistes ({trackCount + audioClipCount})</span>
        </button>

        {/* 5. BATTERIE (Vivid Violet) */}
        <button
          type="button"
          onClick={onOpenDrums}
          className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            drumsEnabled
              ? 'bg-violet-600 border-violet-600 text-white shadow-xs'
              : 'bg-violet-50 border-violet-300 text-violet-900 hover:bg-violet-100'
          }`}
        >
          <Drum className="w-3.5 h-3.5 shrink-0" />
          <span>Batterie</span>
        </button>

        {/* 6. MICROPHONE (Rose Pink) */}
        <button
          type="button"
          onClick={onOpenMic}
          className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            audioClipCount > 0 || soundPreset.engine === 'custom_sampler'
              ? 'bg-rose-500 border-rose-500 text-white shadow-xs'
              : 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100'
          }`}
          title="Enregistrer votre voix, un vrai instrument ou un son au micro"
        >
          <Mic className="w-3.5 h-3.5 shrink-0" />
          <span>Micro</span>
        </button>

        {/* 7. SETTINGS & EXPORT MENU (Clean Slate) */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            menuOpen
              ? 'bg-slate-900 border-slate-900 text-white'
              : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Réglages</span>
        </button>
      </div>

      {/* Clean, Organized Settings & Export Popover (Keeps Main Screen Uncluttered!) */}
      {menuOpen && (
        <div className="absolute right-3 top-[58px] z-50 bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 w-80 space-y-3.5 text-slate-800">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <span className="text-sm font-bold text-slate-900">Réglages du Studio</span>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tempo + Metronome */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Vitesse (Tempo)</span>
              <span className="font-mono-tab font-bold text-amber-600">{tempo} BPM</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeTempo(Math.max(40, tempo - 4))}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={40}
                max={200}
                value={tempo}
                onChange={(e) => onChangeTempo(Number(e.target.value))}
                className="flex-1 accent-amber-500 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onChangeTempo(Math.min(200, tempo + 4))}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleMetronome}
              className={`w-full min-h-[36px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                metronomeEnabled
                  ? 'bg-amber-50 border-amber-400 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              Métronome : {metronomeEnabled ? 'Activé' : 'Désactivé'}
            </button>
          </div>

          {/* Target Tab Instrument */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600">
              Tablature cible (Cordes)
            </label>
            <select
              value={targetInstrument.id}
              onChange={(e) => onSelectTargetInstrument(e.target.value as TargetInstrumentId)}
              className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              {TARGET_INSTRUMENTS.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name} ({inst.tuningLabel})
                </option>
              ))}
            </select>
          </div>

          {/* Expressive Toggles */}
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={onToggleHoldDurationAuto}
              className={`w-full min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                holdDurationAuto
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" />
                Durée selon l’appui
              </span>
              <span className="font-bold">{holdDurationAuto ? 'Auto' : 'Fixe'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleColorMode}
              className="w-full min-h-[38px] px-3 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs font-semibold flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5" />
                Couleurs visuelles
              </span>
              <span className="font-bold">
                {colorMode === 'notes' ? 'Do–Ré–Mi' : 'Nuances p/mf/f'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleVelocitySensitivity}
              className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-between cursor-pointer"
            >
              <span>Force sur la touche</span>
              <span className="font-bold">
                {velocitySensitivity === 'height' ? 'Hauteur (p/mf/f)' : 'Fixe'}
              </span>
            </button>
          </div>

          {/* Quick Studio Actions */}
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenProjects();
              }}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-sky-600" />
              <span>Mes morceaux</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onClear();
              }}
              className="min-h-[38px] px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Effacer piste</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onOpenExport();
            }}
            className="w-full min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exporter la tablature (.gp5)</span>
          </button>
        </div>
      )}
    </header>
  );
}
