import { FileMusic, Plus, Trash2, X } from 'lucide-react';
import type { SongProject } from '../types/music';
import { DEMO_SONGS, getSoundPreset, getTargetInstrument } from '../data/instruments';

interface ProjectsModalProps {
  currentSongId: string;
  savedSongs: SongProject[];
  onLoadSong: (song: SongProject) => void;
  onCreateNewSong: () => void;
  onDeleteSavedSong: (id: string) => void;
  onClose: () => void;
}

export function ProjectsModal({
  currentSongId,
  savedSongs,
  onLoadSong,
  onCreateNewSong,
  onDeleteSavedSong,
  onClose,
}: ProjectsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[86dvh] flex flex-col overflow-hidden text-slate-800">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-gradient-to-r from-sky-50 via-white to-amber-50 shrink-0">
          <div>
            <h2 id="projects-modal-title" className="text-base font-bold text-slate-900">
              Mes Morceaux &amp; Exemples
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Sauvegarde locale automatique sur cet appareil.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCreateNewSong}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Nouveau</span>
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

        <div className="p-5 overflow-y-auto tab-scroll-light space-y-5 bg-slate-50/50">
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Compositions enregistrées ({savedSongs.length})
            </h3>
            {savedSongs.map((song) => {
              const inst = getTargetInstrument(song.targetInstrumentId);
              const sound = getSoundPreset(song.soundPresetId);
              const isCurrent = song.id === currentSongId;
              return (
                <div
                  key={song.id}
                  onClick={() => onLoadSong(song)}
                  className={`rounded-xl border-2 p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors bg-white ${
                    isCurrent
                      ? 'border-amber-500 bg-amber-50/40'
                      : 'border-slate-200 hover:border-sky-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {song.title || 'Sans titre'}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-1.5">
                      <span>{inst.shortName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sound.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tab">{song.tempo} BPM</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-amber-600">
                      {isCurrent ? 'Ouvert' : 'Ouvrir'}
                    </span>
                    {savedSongs.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSavedSong(song.id);
                        }}
                        aria-label={`Supprimer ${song.title}`}
                        className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Exemples prêts à jouer
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DEMO_SONGS.map((demo) => {
                const inst = getTargetInstrument(demo.targetInstrumentId);
                const sound = getSoundPreset(demo.soundPresetId);
                return (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => onLoadSong({ ...demo, id: `copy_${Date.now()}` })}
                    className="text-left rounded-xl border border-slate-200 bg-white hover:border-amber-400 p-3.5 flex items-start gap-2.5 transition-colors cursor-pointer"
                  >
                    <FileMusic className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{demo.title}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {sound.name} → {inst.shortName} · {demo.tempo} BPM
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
