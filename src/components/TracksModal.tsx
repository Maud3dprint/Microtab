import {
  Check,
  Disc3,
  Layers,
  Mic,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AudioClipTrack, CustomSamplerInstrument, SongTrack, TargetInstrumentId } from '../types/music';
import { buildCustomSamplerPreset, getSoundPreset, getTargetInstrument } from '../data/instruments';

interface TracksModalProps {
  tracks: SongTrack[];
  audioClips: AudioClipTrack[];
  customSamplers: CustomSamplerInstrument[];
  activeTrackId: string;
  onSelectTrack: (trackId: string) => void;
  onAddTrack: (presetId: string, name: string, targetInstrumentId?: TargetInstrumentId) => void;
  onRenameTrack: (trackId: string, name: string) => void;
  onToggleMute: (trackId: string) => void;
  onChangeTrackVolume: (trackId: string, volume: number) => void;
  onClearTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onOpenSoundPickerForTrack: (trackId: string) => void;
  onOpenMic: () => void;
  onToggleClipMute: (clipId: string) => void;
  onChangeClipVolume: (clipId: string, volume: number) => void;
  onDeleteClip: (clipId: string) => void;
  onStartOverdub: () => void;
  onClose: () => void;
}

const QUICK_ADD_TRACKS: {
  label: string;
  presetId: string;
  name: string;
  target?: TargetInstrumentId;
}[] = [
  { label: '+ Piano', presetId: 'grand_piano', name: 'Piano' },
  { label: '+ Violon', presetId: 'violin_solo', name: 'Violon' },
  { label: '+ Cornemuse', presetId: 'bagpipe', name: 'Cornemuse' },
  { label: '+ Orgue', presetId: 'church_organ', name: 'Orgue' },
  { label: '+ Voix / Chœur', presetId: 'choir_aahs', name: 'Chœur' },
  { label: '+ Basse', presetId: 'electric_bass', name: 'Basse', target: 'bass_4' },
  { label: '+ Guitare', presetId: 'steel_guitar', name: 'Guitare', target: 'guitar_std' },
  { label: '+ Ukulélé', presetId: 'ukulele_soprano', name: 'Ukulélé', target: 'ukulele_std' },
];

export function TracksModal({
  tracks,
  audioClips,
  customSamplers,
  activeTrackId,
  onSelectTrack,
  onAddTrack,
  onRenameTrack,
  onToggleMute,
  onChangeTrackVolume,
  onClearTrack,
  onDeleteTrack,
  onOpenSoundPickerForTrack,
  onOpenMic,
  onToggleClipMute,
  onChangeClipVolume,
  onDeleteClip,
  onStartOverdub,
  onClose,
}: TracksModalProps) {
  const resolveSoundName = (presetId: string) => {
    if (presetId.startsWith('custom:')) {
      const smp = customSamplers.find((s) => `custom:${s.id}` === presetId);
      if (smp) return buildCustomSamplerPreset(smp).name;
    }
    return getSoundPreset(presetId).name;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tracks-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-sky-50 via-white to-indigo-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500 text-white flex items-center justify-center shadow-xs">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 id="tracks-modal-title" className="text-base font-bold text-slate-900">
                Mes Pistes ({tracks.length + audioClips.length})
              </h2>
              <p className="text-xs text-slate-600">
                Superposez vos instruments, votre voix et la batterie pour créer un morceau complet.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartOverdub();
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Disc3 className="w-4 h-4" />
              <span>Enregistrer par-dessus</span>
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

        {/* Body */}
        <div className="p-4 overflow-y-auto tab-scroll-light space-y-4 bg-slate-50/50">
          {/* Quick-Add Track Strip */}
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-sky-600" />
              <span>Ajouter une piste</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ADD_TRACKS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => onAddTrack(q.presetId, q.name, q.target)}
                  className="min-h-[34px] px-3 rounded-xl bg-slate-100 hover:bg-sky-100 hover:text-sky-900 border border-slate-200 hover:border-sky-300 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                >
                  {q.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMic();
                }}
                className="min-h-[34px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-xs font-bold text-rose-700 flex items-center gap-1 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>+ Voix / Micro</span>
              </button>
            </div>
          </div>

          {/* Instrument Tracks */}
          <div className="space-y-2.5">
            {tracks.map((track, idx) => {
              const isActive = track.id === activeTrackId;
              const tabInst = getTargetInstrument(track.targetInstrumentId);
              const noteCount = track.measures.reduce(
                (sum, m) => sum + m.beats.filter((b) => !b.isRest && b.notes.length > 0).length,
                0
              );

              return (
                <div
                  key={track.id}
                  onClick={() => onSelectTrack(track.id)}
                  className={`rounded-xl border-2 p-3 transition-all cursor-pointer bg-white ${
                    isActive
                      ? 'border-sky-500 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="w-8 h-8 rounded-xl font-mono-tab text-xs font-extrabold flex items-center justify-center shrink-0 text-white shadow-xs"
                        style={{ backgroundColor: track.color }}
                      >
                        {idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={track.name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => onRenameTrack(track.id, e.target.value)}
                            className="bg-transparent text-sm font-bold text-slate-900 focus:outline-none focus:bg-slate-100 focus:px-1.5 rounded max-w-[180px] truncate"
                          />
                          {isActive && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 flex items-center gap-1 shrink-0">
                              <Check className="w-3 h-3" />
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenSoundPickerForTrack(track.id);
                            }}
                            className="text-amber-700 hover:underline font-bold cursor-pointer"
                          >
                            {resolveSoundName(track.soundPresetId)}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span>{tabInst.shortName}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {noteCount} {noteCount > 1 ? 'notes' : 'note'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(track.volume * 100)}
                        onChange={(e) => onChangeTrackVolume(track.id, Number(e.target.value) / 100)}
                        aria-label={`Volume ${track.name}`}
                        className="w-20 accent-sky-500 cursor-pointer"
                      />

                      <button
                        type="button"
                        onClick={() => onToggleMute(track.id)}
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                          track.muted
                            ? 'bg-red-50 border-red-200 text-red-600'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {track.muted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onClearTrack(track.id)}
                        title="Vider les notes"
                        className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>

                      {tracks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteTrack(track.id)}
                          title="Supprimer cette piste"
                          className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-red-50 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Recorded Microphone Audio Clips inside the Mixer too */}
            {audioClips.map((clip) => (
              <div
                key={clip.id}
                className="rounded-xl border-2 border-rose-200 bg-rose-50/40 p-3 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
                    <Mic className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{clip.name}</div>
                    <div className="text-[11px] text-rose-700 font-medium">
                      Piste Micro Audio · {clip.durationSec.toFixed(1)}s
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(clip.volume * 100)}
                    onChange={(e) => onChangeClipVolume(clip.id, Number(e.target.value) / 100)}
                    className="w-20 accent-rose-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => onToggleClipMute(clip.id)}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                      clip.muted
                        ? 'bg-red-100 border-red-300 text-red-600'
                        : 'bg-white border-rose-200 text-rose-700'
                    }`}
                  >
                    {clip.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteClip(clip.id)}
                    className="w-9 h-9 rounded-xl border border-rose-200 bg-white hover:bg-red-50 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
