import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileMusic,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SongProject } from '../types/music';
import { DEMO_SONGS, getSoundPreset, getTargetInstrument } from '../data/instruments';
import {
  createDownloadBlob,
  isCapacitorNative,
  saveOrShareFile,
} from '../engine/gp5Exporter';

interface ProjectsModalProps {
  currentSong: SongProject;
  savedSongs: SongProject[];
  onRenameSong: (songId: string, newTitle: string) => void;
  onLoadSong: (song: SongProject) => void;
  onCreateNewSong: (initialTitle?: string) => void;
  onDeleteSavedSong: (id: string) => void;
  onImportSongs: (songs: SongProject[]) => number;
  onClose: () => void;
}

function countSongNotes(song: SongProject): number {
  const tracks = song.tracks && song.tracks.length > 0 ? song.tracks : [{ measures: song.measures }];
  let total = 0;
  for (const tr of tracks) {
    for (const m of tr.measures ?? []) {
      for (const b of m.beats ?? []) {
        if (!b.isRest && b.notes.length > 0) total += 1;
      }
    }
  }
  return total;
}

function formatSavedDate(ts: number): string {
  try {
    const d = new Date(ts);
    const now = new Date();
    const isSameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    const timeStr = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (isSameDay) return `Aujourd’hui à ${timeStr}`;
    return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })} à ${timeStr}`;
  } catch {
    return '';
  }
}

export function ProjectsModal({
  currentSong,
  savedSongs,
  onRenameSong,
  onLoadSong,
  onCreateNewSong,
  onDeleteSavedSong,
  onImportSongs,
  onClose,
}: ProjectsModalProps) {
  const [titleDraft, setTitleDraft] = useState(currentSong.title || '');
  const [justSaved, setJustSaved] = useState(false);
  const [editingSongId, setEditingSongId] = useState<string | null>(null);
  const [editingSongTitle, setEditingSongTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isNativeApk = useMemo(() => isCapacitorNative(), []);
  const backupJson = useMemo(() => JSON.stringify(savedSongs, null, 2), [savedSongs]);
  const backupFileName = 'microtab-sauvegarde.json';
  const backupBlobUrl = useMemo(() => {
    const blob = createDownloadBlob(backupJson, 'application/json;charset=utf-8');
    return URL.createObjectURL(blob);
  }, [backupJson]);

  useEffect(() => {
    return () => URL.revokeObjectURL(backupBlobUrl);
  }, [backupBlobUrl]);

  useEffect(() => {
    setTitleDraft(currentSong.title || '');
  }, [currentSong.id, currentSong.title]);

  const handleSaveCurrentTitle = () => {
    const clean = titleDraft.trim() || 'Mon morceau';
    setTitleDraft(clean);
    onRenameSong(currentSong.id, clean);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleCommitInlineRename = (songId: string) => {
    const clean = editingSongTitle.trim();
    if (clean) {
      onRenameSong(songId, clean);
    }
    setEditingSongId(null);
  };

  const handleNativeBackup = async () => {
    const res = await saveOrShareFile(
      backupJson,
      backupFileName,
      'application/json;charset=utf-8',
      false
    );
    if (res.ok || !res.cancelled) {
      setBackupNotice(res.message);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SongProject | SongProject[];
      const list = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : [];
      const valid = list.filter((item) => item && typeof item.id === 'string' && Array.isArray(item.measures));
      if (valid.length === 0) {
        setBackupNotice('Ce fichier ne contient pas de morceaux MicroTab valides.');
        return;
      }
      const added = onImportSongs(valid);
      setBackupNotice(`${added} morceau${added > 1 ? 'x' : ''} importé${added > 1 ? 's' : ''} avec succès !`);
    } catch {
      setBackupNotice('Impossible de lire ce fichier de sauvegarde.');
    }
  };

  const sortedSongs = [...savedSongs].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-gradient-to-r from-sky-50 via-white to-amber-50 shrink-0">
          <div>
            <h2 id="projects-modal-title" className="text-base font-extrabold text-slate-900">
              Mes Morceaux
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Donne un nom à tes morceaux pour les garder en mémoire et les retravailler quand tu veux.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCreateNewSong()}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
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

        {/* Active Song Name & Instant Save Bar */}
        <div className="px-5 py-3.5 bg-emerald-50/70 border-b border-emerald-200/80 shrink-0">
          <label
            htmlFor="current-song-name-input"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 mb-1.5"
          >
            Nom du morceau en cours
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveCurrentTitle();
            }}
            className="flex items-center gap-2"
          >
            <input
              id="current-song-name-input"
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="Ex : Bella Ciao Ukulélé, Ma mélodie..."
              className="flex-1 min-h-[40px] px-3.5 rounded-xl border-2 border-emerald-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs ${
                justSaved
                  ? 'bg-emerald-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {justSaved ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Enregistré !</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Enregistrer</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Saved Songs List + Starter Examples */}
        <div className="p-5 overflow-y-auto tab-scroll-light space-y-5 bg-slate-50/50">
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Morceaux gardés en mémoire ({sortedSongs.length})
            </h3>

            {sortedSongs.map((song) => {
              const inst = getTargetInstrument(song.targetInstrumentId);
              const sound = getSoundPreset(song.soundPresetId);
              const isCurrent = song.id === currentSong.id;
              const isConfirmingDelete = confirmDeleteId === song.id;
              const isRenaming = editingSongId === song.id;
              const noteCount = countSongNotes(song);
              const tsLabel = `${song.timeSignature?.numerator ?? 4}/${song.timeSignature?.denominator ?? 4}`;

              return (
                <div
                  key={song.id}
                  onClick={() => {
                    if (!isConfirmingDelete && !isRenaming) {
                      onLoadSong(song);
                    }
                  }}
                  className={`rounded-xl border-2 p-3.5 transition-colors bg-white ${
                    isConfirmingDelete
                      ? 'border-red-400 bg-red-50/40'
                      : isCurrent
                        ? 'border-emerald-500 bg-emerald-50/30 cursor-pointer'
                        : 'border-slate-200 hover:border-sky-300 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editingSongTitle}
                            onChange={(e) => setEditingSongTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitInlineRename(song.id);
                              if (e.key === 'Escape') setEditingSongId(null);
                            }}
                            className="flex-1 min-h-[34px] px-2.5 rounded-lg border-2 border-sky-400 bg-white text-sm font-bold text-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCommitInlineRename(song.id)}
                            className="h-[34px] px-2.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSongId(null)}
                            className="h-[34px] px-2 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-extrabold text-slate-900 truncate">
                            {song.title || 'Sans titre'}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                              En cours
                            </span>
                          )}
                        </div>
                      )}

                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-700">{inst.shortName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sound.name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tab">{tsLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tab">{song.tempo} BPM</span>
                        <span aria-hidden="true">·</span>
                        <span>{noteCount} note{noteCount > 1 ? 's' : ''}</span>
                        {song.updatedAt ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-400">{formatSavedDate(song.updatedAt)}</span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {!isConfirmingDelete && !isRenaming && (
                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => onLoadSong(song)}
                            className="h-8 px-3 rounded-lg bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-800 text-xs font-extrabold cursor-pointer"
                          >
                            Ouvrir
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setEditingSongId(song.id);
                            setEditingSongTitle(song.title || '');
                          }}
                          title="Renommer ce morceau"
                          aria-label={`Renommer ${song.title}`}
                          className="h-8 w-8 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSongId(null);
                            setConfirmDeleteId(song.id);
                          }}
                          title="Supprimer ce morceau"
                          aria-label={`Supprimer ${song.title}`}
                          className="h-8 px-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Supprimer</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Safe 2-Step Delete Validation Box */}
                  {isConfirmingDelete && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-3 pt-3 border-t border-red-200 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-red-800">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>
                          Veux-tu vraiment supprimer « {song.title || 'Sans titre'} » ?
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSavedSong(song.id);
                            setConfirmDeleteId(null);
                          }}
                          className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                        >
                          Oui, supprimer
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Backup & Restore Bar (Never lose your songs!) */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-700">
                Copie de secours de tous tes morceaux
              </div>
              <div className="flex items-center gap-2">
                {isNativeApk ? (
                  <button
                    type="button"
                    onClick={handleNativeBackup}
                    className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Sauvegarder tout</span>
                  </button>
                ) : (
                  <a
                    href={backupBlobUrl}
                    download={backupFileName}
                    onClick={() =>
                      setBackupNotice(`Sauvegarde lancée : ${backupFileName}`)
                    }
                    className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer no-underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Sauvegarder tout</span>
                  </a>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-3 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer</span>
                </button>
              </div>
            </div>
            {backupNotice && (
              <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                {backupNotice}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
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
                    onClick={() =>
                      onLoadSong({
                        ...demo,
                        id: `copy_${Date.now()}`,
                        updatedAt: Date.now(),
                      })
                    }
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
