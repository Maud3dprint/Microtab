import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Share2,
  X,
} from 'lucide-react';
import type { GP5ExportOptions, SongProject } from '../types/music';
import {
  canUseNativeOrWebShare,
  createDownloadBlob,
  exportSongToAsciiTab,
  exportSongToGP5,
  isCapacitorNative,
  saveOrShareFile,
} from '../engine/gp5Exporter';
import { getSoundPreset } from '../data/instruments';

interface ExportGP5ModalProps {
  song: SongProject;
  onUpdateMeta: (
    patch: Partial<Pick<SongProject, 'title' | 'artist' | 'album' | 'tabAuthor'>>
  ) => void;
  onClose: () => void;
}

export function ExportGP5Modal({ song, onUpdateMeta, onClose }: ExportGP5ModalProps) {
  const [options, setOptions] = useState<GP5ExportOptions>({
    includePianoTrack: false,
    padMeasuresWithRests: true,
    includeChordLabels: true,
  });
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [copiedAscii, setCopiedAscii] = useState(false);

  const preview = useMemo(() => exportSongToGP5(song, options), [song, options]);
  const asciiText = useMemo(() => exportSongToAsciiTab(song), [song]);
  const asciiFileName = useMemo(
    () => preview.fileName.replace(/\.gp5$/, '.txt'),
    [preview.fileName]
  );
  const soundPreset = getSoundPreset(song.soundPresetId);
  const isNativeApk = useMemo(() => isCapacitorNative(), []);
  const shareAvailable = useMemo(
    () => canUseNativeOrWebShare(preview.fileName, 'application/octet-stream'),
    [preview.fileName]
  );

  // Keep real Blob URLs alive for the whole modal lifetime so native <a download> NEVER breaks on mobile/iframe!
  const gp5BlobUrl = useMemo(() => {
    const blob = createDownloadBlob(preview.bytes, 'application/octet-stream');
    return URL.createObjectURL(blob);
  }, [preview.bytes]);

  const asciiBlobUrl = useMemo(() => {
    const blob = createDownloadBlob(asciiText, 'text/plain;charset=utf-8');
    return URL.createObjectURL(blob);
  }, [asciiText]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(gp5BlobUrl);
    };
  }, [gp5BlobUrl]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(asciiBlobUrl);
    };
  }, [asciiBlobUrl]);

  const handleNativeOrShareGP5 = async () => {
    setStatus(null);
    const res = await saveOrShareFile(
      preview.bytes,
      preview.fileName,
      'application/octet-stream',
      true
    );
    if (res.ok) {
      setStatus({ kind: 'success', text: res.message });
    } else if (!res.cancelled) {
      setStatus({ kind: 'error', text: res.message });
    }
  };

  const handleNativeOrShareAscii = async () => {
    setStatus(null);
    const res = await saveOrShareFile(
      asciiText,
      asciiFileName,
      'text/plain;charset=utf-8',
      true
    );
    if (res.ok) {
      setStatus({ kind: 'success', text: res.message });
    } else if (!res.cancelled) {
      setStatus({ kind: 'error', text: res.message });
    }
  };

  const handleCopyAscii = async () => {
    try {
      await navigator.clipboard.writeText(asciiText);
      setCopiedAscii(true);
      setStatus({ kind: 'success', text: 'Tablature texte copiée ! Tu peux la coller dans tes Notes.' });
      window.setTimeout(() => setCopiedAscii(false), 2000);
    } catch {
      setStatus({ kind: 'error', text: 'Impossible de copier automatiquement sur cet appareil.' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-gp5-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-amber-50 via-white to-orange-50 shrink-0">
          <div>
            <h2 id="export-gp5-title" className="text-base font-bold text-slate-900">
              Exporter en Guitar Pro 5 (.gp5)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Format officiel Guitar Pro v5.00 avec durées, silences et accordage exact.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto tab-scroll-light">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Titre du morceau</span>
              <input
                type="text"
                value={song.title}
                onChange={(e) => onUpdateMeta({ title: e.target.value })}
                className="mt-1 w-full min-h-[38px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">Artiste / Compositeur</span>
              <input
                type="text"
                value={song.artist}
                onChange={(e) => onUpdateMeta({ artist: e.target.value })}
                className="mt-1 w-full min-h-[38px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">Album</span>
              <input
                type="text"
                value={song.album}
                onChange={(e) => onUpdateMeta({ album: e.target.value })}
                className="mt-1 w-full min-h-[38px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">Auteur de la tablature</span>
              <input
                type="text"
                value={song.tabAuthor}
                onChange={(e) => onUpdateMeta({ tabAuthor: e.target.value })}
                className="mt-1 w-full min-h-[38px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          {/* Export Options */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200">
            <label className="flex items-center gap-3 cursor-pointer min-h-[32px]">
              <input
                type="checkbox"
                checked={options.includeChordLabels}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, includeChordLabels: e.target.checked }))
                }
                className="w-4 h-4 accent-amber-500 rounded"
              />
              <span className="text-xs text-slate-700">
                Inclure les noms d’accords détectés au-dessus de la tablature
              </span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer min-h-[32px]">
              <input
                type="checkbox"
                checked={options.padMeasuresWithRests}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, padMeasuresWithRests: e.target.checked }))
                }
                className="w-4 h-4 accent-amber-500 rounded"
              />
              <span className="text-xs text-slate-700">
                Compléter automatiquement les mesures incomplètes avec des silences
              </span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer min-h-[32px]">
              <input
                type="checkbox"
                checked={options.includePianoTrack}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, includePianoTrack: e.target.checked }))
                }
                className="w-4 h-4 accent-amber-500 rounded"
              />
              <span className="text-xs text-slate-700">
                Ajouter une 2e piste avec le son utilisé ({soundPreset.name})
              </span>
            </label>
          </div>

          {/* Summary Strip */}
          <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-3 text-xs space-y-1">
            <div className="font-bold text-amber-900 truncate">{preview.fileName}</div>
            <div className="text-slate-600 font-mono-tab flex flex-wrap gap-x-2 gap-y-0.5">
              <span>{preview.stats.instrumentName}</span>
              <span aria-hidden="true">·</span>
              <span>{preview.stats.tuningLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{preview.stats.measureCount} mesures</span>
              <span aria-hidden="true">·</span>
              <span>{preview.stats.noteCount} notes</span>
              <span aria-hidden="true">·</span>
              <span>{(preview.stats.byteSize / 1024).toFixed(1)} Ko</span>
            </div>
          </div>

          {status && (
            <div
              className={`flex items-start gap-2 text-xs font-bold rounded-xl px-3 py-2.5 border ${
                status.kind === 'success'
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-300'
                  : 'text-red-800 bg-red-50 border-red-300'
              }`}
            >
              {status.kind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              )}
              <span>{status.text}</span>
            </div>
          )}
        </div>

        {/* Footer Actions — Real Native <a download> on Web + Native Share/Save on Android/Mobile */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            {isNativeApk ? (
              <button
                type="button"
                onClick={handleNativeOrShareAscii}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Texte (.txt)</span>
              </button>
            ) : (
              <a
                href={asciiBlobUrl}
                download={asciiFileName}
                onClick={() =>
                  setStatus({ kind: 'success', text: `Téléchargement lancé : ${asciiFileName}` })
                }
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer no-underline"
              >
                <FileText className="w-4 h-4" />
                <span>Texte (.txt)</span>
              </a>
            )}

            <button
              type="button"
              onClick={handleCopyAscii}
              title="Copier la tablature texte"
              className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              {copiedAscii ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">{copiedAscii ? 'Copié' : 'Copier'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {shareAvailable && !isNativeApk && (
              <button
                type="button"
                onClick={handleNativeOrShareGP5}
                className="min-h-[42px] px-3.5 rounded-xl border-2 border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                title="Envoyer ou enregistrer le fichier .gp5 via le menu de partage du téléphone"
              >
                <Share2 className="w-4 h-4" />
                <span>Partager</span>
              </button>
            )}

            {isNativeApk ? (
              <button
                type="button"
                onClick={handleNativeOrShareGP5}
                className="min-h-[42px] px-4 sm:px-5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white text-sm font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Enregistrer / Partager .gp5</span>
              </button>
            ) : (
              <a
                href={gp5BlobUrl}
                download={preview.fileName}
                onClick={() =>
                  setStatus({
                    kind: 'success',
                    text: `Téléchargement lancé : ${preview.fileName} (regarde dans tes Téléchargements).`,
                  })
                }
                className="min-h-[42px] px-4 sm:px-5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white text-sm font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer no-underline"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger .gp5</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
