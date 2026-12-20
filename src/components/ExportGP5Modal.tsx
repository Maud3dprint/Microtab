import { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileText, X } from 'lucide-react';
import type { GP5ExportOptions, SongProject } from '../types/music';
import {
  exportSongToAsciiTab,
  exportSongToGP5,
  triggerDownload,
} from '../engine/gp5Exporter';
import { getSoundPreset } from '../data/instruments';

interface ExportGP5ModalProps {
  song: SongProject;
  onUpdateMeta: (patch: Partial<Pick<SongProject, 'title' | 'artist' | 'album' | 'tabAuthor'>>) => void;
  onClose: () => void;
}

export function ExportGP5Modal({ song, onUpdateMeta, onClose }: ExportGP5ModalProps) {
  const [options, setOptions] = useState<GP5ExportOptions>({
    includePianoTrack: false,
    padMeasuresWithRests: true,
    includeChordLabels: true,
  });
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);

  const preview = useMemo(() => exportSongToGP5(song, options), [song, options]);
  const soundPreset = getSoundPreset(song.soundPresetId);

  const handleDownloadGP5 = () => {
    const result = exportSongToGP5(song, options);
    triggerDownload(result.bytes, result.fileName, 'application/octet-stream');
    setDownloadedFile(result.fileName);
  };

  const handleDownloadAscii = () => {
    const ascii = exportSongToAsciiTab(song);
    const fileName = preview.fileName.replace(/\.gp5$/, '.txt');
    triggerDownload(ascii, fileName, 'text/plain;charset=utf-8');
    setDownloadedFile(fileName);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-gp5-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-amber-50 via-white to-orange-50">
          <div>
            <h2 id="export-gp5-title" className="text-base font-bold text-slate-900">
              Exporter en Guitar Pro 5 (.gp5)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Format officiel FICHIER GUITAR PRO v5.00 avec durées réelles, nuances et accordage exact.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Titre du morceau</span>
              <input
                type="text"
                value={song.title}
                onChange={(e) => onUpdateMeta({ title: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">Artiste / Compositeur</span>
              <input
                type="text"
                value={song.artist}
                onChange={(e) => onUpdateMeta({ artist: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">Album</span>
              <input
                type="text"
                value={song.album}
                onChange={(e) => onUpdateMeta({ album: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-bold text-slate-600">Auteur de la tablature</span>
              <input
                type="text"
                value={song.tabAuthor}
                onChange={(e) => onUpdateMeta({ tabAuthor: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          {/* Export Options */}
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <label className="flex items-center gap-3 cursor-pointer min-h-[34px]">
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

            <label className="flex items-center gap-3 cursor-pointer min-h-[34px]">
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

            <label className="flex items-center gap-3 cursor-pointer min-h-[34px]">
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
          <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-3.5 text-xs space-y-1">
            <div className="font-bold text-amber-900">{preview.fileName}</div>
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

          {downloadedFile && (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>Fichier téléchargé : {downloadedFile}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleDownloadAscii}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Tablature texte (.txt)</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadGP5}
            className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white text-sm font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger .gp5</span>
          </button>
        </div>
      </div>
    </div>
  );
}
