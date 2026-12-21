import { useState } from 'react';
import {
  ChevronDown,
  Disc3,
  Download,
  Drum,
  FolderOpen,
  Guitar,
  Keyboard,
  Layers,
  Menu,
  Mic,
  Minus,
  Music2,
  Palette,
  Play,
  Plus,
  RotateCcw,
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
  playSurface: 'piano' | 'guitar' | 'ukulele';
  onChangePlaySurface: (surface: 'piano' | 'guitar' | 'ukulele') => void;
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
  baseOctave: number;
  onChangeOctave: (oct: number) => void;
  onInsertRest: () => void;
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
  playSurface,
  onChangePlaySurface,
  trackCount,
  audioClipCount,
  onOpenTracks,
  drumsEnabled,
  onOpenDrums,
  onOpenMic,
  targetInstrument,
  onSelectTargetInstrument,
  baseOctave,
  onChangeOctave,
  onInsertRest,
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

  const totalTracks = trackCount + audioClipCount;

  return (
    <header className="relative z-30 bg-white border-b border-slate-200 px-2 sm:px-3 py-1.5 flex items-center justify-between gap-2 shrink-0 shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
      {/* Left: 2 Big Primary Play & Record Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* 1. BIG PLAY / STOP (Green) */}
        <button
          type="button"
          onClick={onTogglePlay}
          className={`min-h-[42px] px-3.5 sm:px-4 rounded-2xl font-extrabold text-xs sm:text-sm flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
            isPlaying && !isOverdubbing
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-emerald-500 hover:bg-emerald-600 text-white'
          }`}
        >
          {isPlaying && !isOverdubbing ? (
            <>
              <Square className="w-4 h-4 fill-current" />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              <span>Écouter</span>
            </>
          )}
        </button>

        {/* 2. ONE SIMPLE RECORD OVER TRACKS BUTTON (Red) */}
        <button
          type="button"
          onClick={onToggleOverdub}
          className={`min-h-[42px] px-3.5 sm:px-4 rounded-2xl font-extrabold text-xs sm:text-sm flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
            isOverdubbing
              ? 'bg-red-600 text-white ring-2 ring-red-300'
              : 'bg-red-500 hover:bg-red-600 text-white'
          }`}
          title="Enregistrer en direct avec le rythme (1-2-3-4)"
        >
          <Disc3 className={`w-4 h-4 shrink-0 ${isOverdubbing ? 'animate-spin' : ''}`} />
          <span>
            {overdubCountIn !== null
              ? `${overdubCountIn}…`
              : isOverdubbing
                ? 'Stop'
                : 'Enregistrer'}
          </span>
        </button>
      </div>

      {/* Center / Right: 3-Mode Instrument Surface Switcher + Sound, Drums, Mic, Tracks & Menu */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto tab-scroll-light py-0.5">
        {/* 3-WAY INTERACTIVE PLAY SURFACE: Piano | Manche Guitare | Manche Ukulélé */}
        <div
          role="group"
          aria-label="Mode de jeu : Piano, Guitare ou Ukulélé"
          className="flex items-center bg-slate-100 border-2 border-slate-200 rounded-2xl p-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangePlaySurface('piano')}
            className={`min-h-[34px] px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
              playSurface === 'piano'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5 shrink-0" />
            <span>Piano</span>
          </button>
          <button
            type="button"
            onClick={() => onChangePlaySurface('guitar')}
            className={`min-h-[34px] px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
              playSurface === 'guitar'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-amber-800'
            }`}
          >
            <Guitar className="w-3.5 h-3.5 shrink-0" />
            <span>Guitare</span>
          </button>
          <button
            type="button"
            onClick={() => onChangePlaySurface('ukulele')}
            className={`min-h-[34px] px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
              playSurface === 'ukulele'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-teal-800'
            }`}
          >
            <Guitar className="w-3.5 h-3.5 shrink-0" />
            <span>Ukulélé</span>
          </button>
        </div>

        {/* 3. INSTRUMENT SOUND PICKER (Warm Amber — Auto Octave!) */}
        <button
          type="button"
          onClick={onOpenSounds}
          className="min-h-[42px] px-3 sm:px-3.5 rounded-2xl border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Music2 className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="max-w-[125px] truncate">
            {isSoundLoading ? 'Chargement…' : soundPreset.name}
          </span>
          <ChevronDown className="w-4 h-4 text-amber-600 shrink-0" />
        </button>

        {/* 4. DRUMS (Vivid Violet) */}
        <button
          type="button"
          onClick={onOpenDrums}
          className={`min-h-[42px] px-3 sm:px-3.5 rounded-2xl border-2 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            drumsEnabled
              ? 'bg-violet-600 border-violet-600 text-white shadow-xs'
              : 'bg-violet-50 border-violet-300 text-violet-900 hover:bg-violet-100'
          }`}
        >
          <Drum className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Batterie</span>
        </button>

        {/* 5. MICROPHONE (Rose Pink) */}
        <button
          type="button"
          onClick={onOpenMic}
          className={`min-h-[42px] px-3 sm:px-3.5 rounded-2xl border-2 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            audioClipCount > 0 || soundPreset.engine === 'custom_sampler'
              ? 'bg-rose-500 border-rose-500 text-white shadow-xs'
              : 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100'
          }`}
        >
          <Mic className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Micro</span>
        </button>

        {/* 6. TRACKS (Sky Blue) */}
        <button
          type="button"
          onClick={onOpenTracks}
          className="min-h-[42px] px-3 sm:px-3.5 rounded-2xl border-2 border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-4 h-4 text-sky-600 shrink-0" />
          <span className="hidden md:inline">Pistes</span>
          {totalTracks > 1 && (
            <span className="px-1.5 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-extrabold leading-none">
              {totalTracks}
            </span>
          )}
        </button>

        {/* 7. SAVED SONGS LIBRARY (1-Tap Save, Name & Reopen!) */}
        <button
          type="button"
          onClick={onOpenProjects}
          title="Ouvrir, nommer ou enregistrer mes morceaux"
          className="min-h-[42px] px-3 sm:px-3.5 rounded-2xl border-2 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="hidden lg:inline">Morceaux</span>
        </button>

        {/* 8. CLEAN MENU (Holds All Extra Options Out of Sight!) */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Ouvrir le menu"
          className={`min-h-[42px] px-3 rounded-2xl border-2 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            menuOpen
              ? 'bg-slate-900 border-slate-900 text-white'
              : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span className="hidden sm:inline">Menu</span>
        </button>
      </div>

      {/* Organized Menu Popover — Advanced Settings Safely Tucked Away */}
      {menuOpen && (
        <div className="absolute right-2 sm:right-3 top-[58px] z-50 bg-white border-2 border-slate-200 rounded-2xl shadow-2xl p-4 w-80 max-h-[82dvh] overflow-y-auto tab-scroll-light space-y-3.5 text-slate-800">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <span className="text-sm font-extrabold text-slate-900">Menu &amp; Options</span>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Fermer"
              className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Songs & Export Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenProjects();
              }}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-sky-600" />
              <span>Mes morceaux</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenExport();
              }}
              className="min-h-[40px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>Exporter .gp5</span>
            </button>
          </div>

          {/* Speed (Tempo) + Metronome */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600">Vitesse de la musique</span>
              <span className="font-mono-tab font-extrabold text-amber-600">{tempo} BPM</span>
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
              Métronome (clic de rythme) : {metronomeEnabled ? 'Oui' : 'Non'}
            </button>
          </div>

          {/* Manual Octave Override & Pause */}
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-1.5 py-1">
              <button
                type="button"
                onClick={() => onChangeOctave(Math.max(1, baseOctave - 1))}
                aria-label="Plus grave"
                className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-700">Oct {baseOctave}</span>
              <button
                type="button"
                onClick={() => onChangeOctave(Math.min(5, baseOctave + 1))}
                aria-label="Plus aigu"
                className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onInsertRest();
                setMenuOpen(false);
              }}
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              + Ajouter pause
            </button>
          </div>

          {/* Target Tab Instrument */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-600">
              Tablature (Cordes affichées)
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

          {/* Simple Switches */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onToggleRecord}
              className={`w-full min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                isRecording
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <span>Écrire les notes quand je joue</span>
              <span className="font-bold">{isRecording ? 'Oui' : 'Non'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleHoldDurationAuto}
              className={`w-full min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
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
              className="w-full min-h-[36px] px-3 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs font-semibold flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5" />
                Couleurs des notes
              </span>
              <span className="font-bold">
                {colorMode === 'notes' ? 'Arc-en-ciel' : 'Nuances'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleVelocitySensitivity}
              className="w-full min-h-[36px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-between cursor-pointer"
            >
              <span>Volume selon la touche</span>
              <span className="font-bold">
                {velocitySensitivity === 'height' ? 'Activé' : 'Simple'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onClear();
            }}
            className="w-full min-h-[38px] px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tout effacer sur cette piste</span>
          </button>
        </div>
      )}
    </header>
  );
}
