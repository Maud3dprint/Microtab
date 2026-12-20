import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Layers,
  Mic,
  Play,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AudioClipTrack, CustomSamplerInstrument } from '../types/music';
import {
  audioEngine,
  detectFundamentalMidi,
  detectLeadingSilenceSec,
  extractWaveformPeaks,
} from '../engine/audioEngine';
import { createId, midiToNoteName } from '../engine/tabMapper';

interface MicrophoneModalProps {
  audioClips: AudioClipTrack[];
  customSamplers: CustomSamplerInstrument[];
  activeSoundPresetId: string;
  onAddAudioClip: (clip: AudioClipTrack) => void;
  onToggleClipMute: (clipId: string) => void;
  onChangeClipVolume: (clipId: string, volume: number) => void;
  onDeleteClip: (clipId: string) => void;
  onAddAndUseSampler: (sampler: CustomSamplerInstrument) => void;
  onUseExistingSampler: (samplerId: string) => void;
  onDeleteSampler: (samplerId: string) => void;
  onStartBackingPlayback: () => void;
  onStopBackingPlayback: () => void;
  onClose: () => void;
}

interface PendingRecording {
  dataUrl: string;
  durationSec: number;
  waveform: number[];
  rootMidi: number;
  trimStartSec: number;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function MicrophoneModal({
  audioClips,
  customSamplers,
  activeSoundPresetId,
  onAddAudioClip,
  onToggleClipMute,
  onChangeClipVolume,
  onDeleteClip,
  onAddAndUseSampler,
  onUseExistingSampler,
  onDeleteSampler,
  onStartBackingPlayback,
  onStopBackingPlayback,
  onClose,
}: MicrophoneModalProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [inputLevel, setInputLevel] = useState(0);
  const [playBackingWhileRec, setPlayBackingWhileRec] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clipName, setClipName] = useState('Ma Voix');
  const [pending, setPending] = useState<PendingRecording | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  const cleanupCapture = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    analyserRef.current = null;
    setInputLevel(0);
  };

  useEffect(() => {
    return () => {
      cleanupCapture();
      onStopBackingPlayback();
    };
  }, [onStopBackingPlayback]);

  const startRecording = async () => {
    setErrorMsg(null);
    setPending(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Votre navigateur ne permet pas l'accès au micro sur cette page.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const ctx = audioEngine.getAudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const supportedMime = mimeCandidates.find(
        (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
      );

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        onStopBackingPlayback();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        cleanupCapture();

        void (async () => {
          try {
            const dataUrl = await blobToDataUrl(blob);
            const buf = await audioEngine.decodeDataUrl(`preview_${Date.now()}`, dataUrl);
            const trimStartSec = detectLeadingSilenceSec(buf);
            const rootMidi = detectFundamentalMidi(buf, trimStartSec);
            const waveform = extractWaveformPeaks(buf, 36);
            setPending({
              dataUrl,
              durationSec: buf.duration,
              waveform,
              rootMidi,
              trimStartSec,
            });
          } catch {
            setErrorMsg("Impossible de lire l'enregistrement audio. Essayez de parler un peu plus longtemps.");
          }
        })();
      };

      mediaRecorderRef.current = recorder;
      recorder.start(120);
      setIsRecording(true);
      setElapsedSec(0);

      if (playBackingWhileRec) {
        onStartBackingPlayback();
      }

      const startMs = Date.now();
      timerRef.current = window.setInterval(() => {
        const secs = (Date.now() - startMs) / 1000;
        setElapsedSec(secs);
        // Safety cap at 30 seconds to keep localStorage fast
        if (secs >= 30 && mediaRecorderRef.current?.state === 'recording') {
          stopRecording();
        }
      }, 100);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const pumpMeter = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / dataArray.length);
        setInputLevel(Math.min(1, rms * 4.5));
        rafRef.current = requestAnimationFrame(pumpMeter);
      };
      pumpMeter();
    } catch {
      cleanupCapture();
      setErrorMsg(
        "Autorisez l'accès au micro dans votre navigateur ou tablette pour enregistrer votre voix ou un instrument."
      );
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupCapture();
    }
  };

  const handleSaveAsTrack = () => {
    if (!pending) return;
    const clip: AudioClipTrack = {
      id: createId('clip'),
      name: clipName.trim() || `Voix ${audioClips.length + 1}`,
      dataUrl: pending.dataUrl,
      durationSec: pending.durationSec,
      muted: false,
      volume: 0.92,
      color: '#EC4899',
      waveform: pending.waveform,
    };
    onAddAudioClip(clip);
    setPending(null);
    setClipName(`Audio ${audioClips.length + 2}`);
  };

  const handleSaveAsKeyboardSampler = () => {
    if (!pending) return;
    const sampler: CustomSamplerInstrument = {
      id: createId('smp'),
      name: clipName.trim() || `Mon Son ${customSamplers.length + 1}`,
      dataUrl: pending.dataUrl,
      rootMidi: pending.rootMidi,
      trimStartSec: pending.trimStartSec,
      durationSec: pending.durationSec,
      waveform: pending.waveform,
    };
    onAddAndUseSampler(sampler);
    setPending(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mic-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-gradient-to-r from-rose-50 via-white to-violet-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shadow-sm">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h2 id="mic-modal-title" className="text-base font-bold text-slate-900">
                Studio Micro — Voix, Instruments &amp; Sons
              </h2>
              <p className="text-xs text-slate-600">
                Enregistrez votre voix, un vrai instrument ou un bruit, puis ajoutez-le en piste ou jouez-le sur le piano !
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isRecording) stopRecording();
              onClose();
            }}
            aria-label="Fermer"
            className="w-10 h-10 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto tab-scroll-light space-y-5">
          {/* Recorder Card */}
          <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/50 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={isRecording ? stopRecording : () => void startRecording()}
                  className={`min-h-[48px] px-5 rounded-xl font-bold text-sm flex items-center gap-2 transition-all cursor-pointer shadow-sm ${
                    isRecording
                      ? 'bg-slate-900 text-white hover:bg-slate-800'
                      : 'bg-rose-500 hover:bg-rose-600 text-white'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-4 h-4 fill-current" />
                      <span>Arrêter ({elapsedSec.toFixed(1)}s)</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span>Enregistrer au Micro</span>
                    </>
                  )}
                </button>

                {/* Live Input Meter */}
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    {isRecording ? 'Le micro vous écoute…' : 'Niveau micro'}
                  </span>
                  <div className="w-36 h-3 rounded-full bg-white border border-rose-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                      style={{ width: `${Math.round(inputLevel * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer bg-white px-3 py-2 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  checked={playBackingWhileRec}
                  onChange={(e) => setPlayBackingWhileRec(e.target.checked)}
                  className="accent-rose-500 w-4 h-4 cursor-pointer"
                />
                <span>Écouter mes pistes pendant l’enregistrement</span>
              </label>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Preview & 2 Clear Choices after Recording */}
            {pending && (
              <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                    <span className="text-xs font-semibold text-slate-500">Nom :</span>
                    <input
                      type="text"
                      value={clipName}
                      onChange={(e) => setClipName(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-rose-500"
                      placeholder="Ex: Ma Voix, Guitare, Claquement…"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void audioEngine.playAudioClip(`prev_${Date.now()}`, pending.dataUrl, 1)
                    }
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-700 hover:bg-emerald-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Écouter ({pending.durationSec.toFixed(1)}s)</span>
                  </button>
                </div>

                {/* Real Waveform Visualization */}
                <div className="h-12 rounded-xl bg-slate-50 border border-slate-200 px-3 flex items-center gap-1">
                  {pending.waveform.map((peak, idx) => (
                    <div
                      key={idx}
                      className="flex-1 rounded-full bg-rose-400"
                      style={{ height: `${Math.max(16, Math.round(peak * 100))}%` }}
                    />
                  ))}
                </div>

                {/* 2 Crystal-Clear Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleSaveAsTrack}
                    className="min-h-[48px] px-4 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Layers className="w-4 h-4 shrink-0" />
                    <span>Ajouter en Piste Audio (Voix / Instrument)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveAsKeyboardSampler}
                    className="min-h-[48px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Keyboard className="w-4 h-4 shrink-0" />
                    <span>
                      Jouer ce son au clavier ({midiToNoteName(pending.rootMidi, true)})
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Recorded Audio Tracks List */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Mes pistes audio enregistrées ({audioClips.length})
            </h3>
            {audioClips.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                Aucune piste micro pour l’instant. Enregistrez votre voix, un instrument réel ou un bruitage ci-dessus !
              </p>
            ) : (
              audioClips.map((clip) => (
                <div
                  key={clip.id}
                  className="rounded-xl border border-rose-200 bg-white p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => void audioEngine.playAudioClip(clip.id, clip.dataUrl, clip.volume)}
                      className="w-9 h-9 rounded-lg bg-rose-100 text-rose-600 hover:bg-rose-200 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                    </button>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{clip.name}</div>
                      <div className="text-[11px] text-slate-500">
                        Piste audio · {clip.durationSec.toFixed(1)}s
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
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
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                        clip.muted
                          ? 'bg-red-50 border-red-200 text-red-500'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {clip.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClip(clip.id)}
                      className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-red-50 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Custom Keyboard Sampler Instruments List */}
          {customSamplers.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Mes sons jouables au clavier ({customSamplers.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {customSamplers.map((smp) => {
                  const isActive = activeSoundPresetId === `custom:${smp.id}`;
                  return (
                    <div
                      key={smp.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-violet-50 border-violet-400'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onUseExistingSampler(smp.id);
                          onClose();
                        }}
                        className="text-left flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                          <Keyboard className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            🎙 {smp.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {isActive ? 'Actif sur le clavier' : 'Cliquer pour jouer au clavier'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteSampler(smp.id)}
                        className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
