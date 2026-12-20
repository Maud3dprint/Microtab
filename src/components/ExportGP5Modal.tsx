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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-[#181A21] rounded-2xl border border-[#2E3240] shadow-2xl w-full max-w-lg overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#272B36] flex items-center justify-between">
          <div>
            <h2 id="export-gp5-title" className="text-base font-bold text-slate-100">
              Exporter en Guitar Pro 5 (.gp5)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Format binaire officiel FICHIER GUITAR PRO v5.00 avec nuances p/mf/f et accordage exact.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#252834] text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-300">Titre du morceau</span>
              <input
                type="text"
                value={song.title}
                onChange={(e) => onUpdateMeta({ title: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[#323644] bg-[#12141A] text-sm text-white focus:border-[#F5A642] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-300">Artiste / Compositeur</span>
              <input
                type="text"
                value={song.artist}
                onChange={(e) => onUpdateMeta({ artist: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[#323644] bg-[#12141A] text-sm text-white focus:border-[#F5A642] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-300">Album</span>
              <input
                type="text"
                value={song.album}
                onChange={(e) => onUpdateMeta({ album: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[#323644] bg-[#12141A] text-sm text-white focus:border-[#F5A642] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-300">Auteur de la tablature</span>
              <input
                type="text"
                value={song.tabAuthor}
                onChange={(e) => onUpdateMeta({ tabAuthor: e.target.value })}
                className="mt-1 w-full min-h-[40px] px-3 rounded-lg border border-[#323644] bg-[#12141A] text-sm text-white focus:border-[#F5A642] focus:outline-none"
              />
            </label>
          </div>

          {/* Export Options */}
          <div className="space-y-2 pt-2 border-t border-[#272B36]">
            <label className="flex items-center gap-3 cursor-pointer min-h-[34px]">
              <input
                type="checkbox"
                checked={options.includeChordLabels}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, includeChordLabels: e.target.checked }))
                }
                className="w-4 h-4 accent-[#F5A642] rounded"
              />
              <span className="text-xs text-slate-300">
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
                className="w-4 h-4 accent-[#F5A642] rounded"
              />
              <span className="text-xs text-slate-300">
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
                className="w-4 h-4 accent-[#F5A642] rounded"
              />
              <span className="text-xs text-slate-300">
                Ajouter une 2e piste avec le son utilisé ({soundPreset.name})
              </span>
            </label>
          </div>

          {/* Summary Strip */}
          <div className="bg-[#12141A] rounded-xl border border-[#2A2E3B] p-3.5 text-xs space-y-1">
            <div className="font-semibold text-[#F8D08B]">{preview.fileName}</div>
            <div className="text-slate-400 font-mono-tab flex flex-wrap gap-x-2 gap-y-0.5">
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
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300 bg-emerald-950/60 border border-emerald-700/60 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Fichier téléchargé : {downloadedFile}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 bg-[#14161C] border-t border-[#272B36] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleDownloadAscii}
            className="min-h-[42px] px-3.5 rounded-lg border border-[#323644] bg-[#20232C] hover:bg-[#2A2E39] text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Tablature texte (.txt)</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadGP5}
            className="min-h-[44px] px-5 rounded-lg bg-[#E59328] hover:bg-[#F5A642] active:scale-[0.98] text-[#14161C] text-sm font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Télécharger .gp5</span>
          </button>
        </div>
      </div>
    </div>
  );
}
