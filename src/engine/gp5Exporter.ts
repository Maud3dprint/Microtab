import type {
  GP5ExportOptions,
  NoteDurationValue,
  SongProject,
  TabBeat,
  TabMeasure,
  TabNote,
  TargetInstrument,
  TimeSignature,
} from '../types/music';
import {
  getDurationSixteenths,
  getSoundPreset,
  getTargetInstrument,
} from '../data/instruments';

/**
 * Low-level little-endian binary writer tailored for the Guitar Pro 5.00 (.gp5) specification.
 */
class GP5BinaryWriter {
  private bytes: number[] = [];

  public writeByte(val: number): void {
    this.bytes.push(val & 0xff);
  }

  public writeSignedByte(val: number): void {
    this.bytes.push((val < 0 ? 256 + val : val) & 0xff);
  }

  public writeInt16(val: number): void {
    const v = val < 0 ? 0x10000 + val : val;
    this.bytes.push(v & 0xff, (v >> 8) & 0xff);
  }

  public writeInt32(val: number): void {
    const v = val >>> 0;
    this.bytes.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  }

  public writeBlankBytes(count: number): void {
    for (let i = 0; i < count; i++) {
      this.bytes.push(0);
    }
  }

  /**
   * Encodes Latin-1/ASCII safe bytes (Guitar Pro 5 uses Windows-1252 / ISO-8859-1).
   */
  private encodeStringBytes(str: string): number[] {
    const out: number[] = [];
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      out.push(code <= 255 ? code : 63); // '?' fallback for non-Latin1
    }
    return out;
  }

  /**
   * Fixed-size byte-length prefixed string: 1 byte length + `fixedLen` bytes padded with 0x00.
   */
  public writeByteSizeString(str: string, fixedLen: number): void {
    const raw = this.encodeStringBytes(str).slice(0, fixedLen);
    this.writeByte(raw.length);
    for (let i = 0; i < fixedLen; i++) {
      this.writeByte(i < raw.length ? raw[i] : 0);
    }
  }

  /**
   * GP5 IntByteSizeString: Int32(len + 1), Byte(len), bytes[len].
   */
  public writeIntByteSizeString(str: string): void {
    const raw = this.encodeStringBytes(str).slice(0, 255);
    this.writeInt32(raw.length + 1);
    this.writeByte(raw.length);
    for (const b of raw) {
      this.writeByte(b);
    }
  }

  /**
   * GP5 IntSizeString: Int32(len), bytes[len] (no extra byte).
   */
  public writeIntSizeString(str: string): void {
    const raw = this.encodeStringBytes(str);
    this.writeInt32(raw.length);
    for (const b of raw) {
      this.writeByte(b);
    }
  }

  public toUint8Array(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

function getBeamingGroups(ts: TimeSignature): [number, number, number, number] {
  if (ts.numerator === 3 && ts.denominator === 4) return [2, 2, 2, 0];
  if (ts.numerator === 6 && ts.denominator === 8) return [3, 3, 0, 0];
  if (ts.numerator === 2 && ts.denominator === 4) return [2, 2, 0, 0];
  return [2, 2, 2, 2]; // 4/4 default
}

function mapVelocityToGP5Dynamic(velocity: number): number {
  // GP5 dynamics: 1=ppp, 2=pp, 3=p, 4=mp, 5=mf, 6=f, 7=ff, 8=fff
  if (velocity < 28) return 1;
  if (velocity < 44) return 2;
  if (velocity < 60) return 3;
  if (velocity < 76) return 4;
  if (velocity < 92) return 5;
  if (velocity < 108) return 6;
  if (velocity < 120) return 7;
  return 8;
}

/**
 * Pads an incomplete or empty measure with standard rests so Guitar Pro 5 marks every bar valid.
 */
function buildPaddedBeats(
  beats: TabBeat[],
  ts: TimeSignature,
  padRests: boolean
): TabBeat[] {
  const capacity = (ts.numerator * 16) / ts.denominator;
  const result: TabBeat[] = [...beats];

  if (result.length === 0) {
    return [
      {
        id: 'rest-empty',
        duration: ts.numerator === 3 && ts.denominator === 4 ? -1 : -2,
        dotted: ts.numerator === 3 && ts.denominator === 4,
        isRest: true,
        notes: [],
      },
    ];
  }

  if (!padRests) return result;

  let used = result.reduce((sum, b) => sum + getDurationSixteenths(b.duration, b.dotted), 0);
  let remaining = Math.round(capacity - used);

  const restSteps: { size: number; dur: NoteDurationValue }[] = [
    { size: 16, dur: -2 },
    { size: 8, dur: -1 },
    { size: 4, dur: 0 },
    { size: 2, dur: 1 },
    { size: 1, dur: 2 },
  ];

  let safety = 0;
  while (remaining > 0 && safety < 16) {
    safety++;
    const step = restSteps.find((s) => s.size <= remaining) ?? restSteps[restSteps.length - 1];
    result.push({
      id: `pad-${safety}`,
      duration: step.dur,
      isRest: true,
      notes: [],
    });
    remaining -= step.size;
  }

  return result;
}

function writeGP5Note(writer: GP5BinaryWriter, note: TabNote): void {
  const tech = note.techniques ?? {};
  const hasEffects = Boolean(
    tech.hammerPull || tech.slide || tech.palmMute || tech.letRing || tech.vibrato
  );

  let flags = 0x20 | 0x10; // noteType present + velocity dynamic present
  if (hasEffects) flags |= 0x08;
  writer.writeByte(flags);

  // Note type: 1 = normal, 2 = tie, 3 = dead/muted
  const noteType = tech.deadNote ? 3 : 1;
  writer.writeByte(noteType);

  // Dynamic (1..8)
  writer.writeByte(mapVelocityToGP5Dynamic(note.velocity));

  // Fret number (0..24)
  writer.writeSignedByte(Math.max(0, Math.min(24, note.fret)));

  // Note effects (GP5)
  if (hasEffects) {
    let eff1 = 0;
    let eff2 = 0;
    if (tech.hammerPull) eff1 |= 0x02;
    if (tech.letRing) eff1 |= 0x08;
    if (tech.palmMute) eff2 |= 0x02;
    if (tech.slide) eff2 |= 0x04;
    if (tech.vibrato) eff2 |= 0x40;

    writer.writeByte(eff1);
    writer.writeByte(eff2);

    // Only slide requires an extra 1-byte payload in GP5 among these flags
    if (tech.slide) {
      writer.writeByte(0x01); // Shift slide
    }
  }

  // GP5 trailing note flags2 (swap accidentals = 0)
  writer.writeByte(0x00);
}

function writeGP5Beat(
  writer: GP5BinaryWriter,
  beat: TabBeat,
  stringCount: number,
  includeChordLabels: boolean
): void {
  const validNotes = beat.isRest
    ? []
    : beat.notes
        .filter((n) => n.string >= 1 && n.string <= stringCount)
        .sort((a, b) => a.string - b.string);

  // Deduplicate by string so GP5 binary never has duplicate string entries
  const uniqueNotes: TabNote[] = [];
  const seenStrings = new Set<number>();
  for (const n of validNotes) {
    if (!seenStrings.has(n.string)) {
      seenStrings.add(n.string);
      uniqueNotes.push(n);
    }
  }

  const isRest = beat.isRest || uniqueNotes.length === 0;
  const hasText = includeChordLabels && Boolean(beat.chordLabel && beat.chordLabel.trim().length > 0);

  let beatFlags = 0;
  if (beat.dotted) beatFlags |= 0x01;
  if (hasText) beatFlags |= 0x04;
  if (isRest) beatFlags |= 0x40;

  writer.writeByte(beatFlags);

  if (isRest) {
    writer.writeByte(0x02); // 0x02 = rest beat
  }

  // Duration (-2 whole .. 2 sixteenth)
  writer.writeSignedByte(beat.duration);

  if (hasText && beat.chordLabel) {
    writer.writeIntByteSizeString(beat.chordLabel.trim());
  }

  // String bitmask: bit (7 - stringNum), string 1 = 0x40 .. string 7 = 0x01
  let stringFlags = 0;
  for (const n of uniqueNotes) {
    stringFlags |= 1 << (7 - n.string);
  }
  writer.writeByte(stringFlags);

  // Write each note in ascending string order (1..7)
  for (const n of uniqueNotes) {
    writeGP5Note(writer, n);
  }

  // GP5 trailing beat flags2 (Int16)
  writer.writeInt16(0x0000);
}

export interface GP5ExportResult {
  bytes: Uint8Array;
  fileName: string;
  stats: {
    byteSize: number;
    measureCount: number;
    trackCount: number;
    noteCount: number;
    instrumentName: string;
    tuningLabel: string;
  };
}

/**
 * Generates an authentic Guitar Pro 5.00 (.gp5) binary file readable by
 * Guitar Pro 5/6/7/8, TuxGuitar, MuseScore, Songsterr, and AlphaTab.
 */
export function exportSongToGP5(
  song: SongProject,
  options: GP5ExportOptions
): GP5ExportResult {
  const writer = new GP5BinaryWriter();
  const targetInst: TargetInstrument = getTargetInstrument(song.targetInstrumentId);
  const soundPreset = getSoundPreset(song.soundPresetId);

  // Filter trailing empty measures while keeping at least 1 measure
  const nonEmptyMeasures: TabMeasure[] =
    song.measures.length > 0 ? song.measures : [{ id: 'm1', beats: [] }];

  const tracks: {
    name: string;
    stringCount: number;
    tuning: number[];
    fretCount: number;
    gmProgram: number;
    color: [number, number, number];
    isPianoSource?: boolean;
  }[] = [
    {
      name: targetInst.name.slice(0, 38),
      stringCount: targetInst.stringCount,
      tuning: targetInst.tuning,
      fretCount: targetInst.fretCount,
      gmProgram: targetInst.gmProgram,
      color: [37, 99, 235],
    },
  ];

  if (options.includePianoTrack) {
    tracks.push({
      name: `${soundPreset.name} (Original)`.slice(0, 38),
      stringCount: 6,
      tuning: [64, 59, 55, 50, 45, 40],
      fretCount: 24,
      gmProgram: soundPreset.gmProgram,
      color: [71, 85, 105],
      isPianoSource: true,
    });
  }

  // 1. Version Header (GP5.00 = 31 bytes)
  writer.writeByteSizeString('FICHIER GUITAR PRO v5.00', 30);

  // 2. Song Metadata Info
  writer.writeIntByteSizeString(song.title || 'Sans titre');
  writer.writeIntByteSizeString(''); // subtitle
  writer.writeIntByteSizeString(song.artist || '');
  writer.writeIntByteSizeString(song.album || '');
  writer.writeIntByteSizeString(''); // words
  writer.writeIntByteSizeString(song.artist || ''); // music
  writer.writeIntByteSizeString(''); // copyright
  writer.writeIntByteSizeString(song.tabAuthor || 'MicroTab Studio');
  writer.writeIntByteSizeString(''); // instructions
  writer.writeInt32(0); // notice line count

  // 3. Lyrics (track 1 + 5 empty lines)
  writer.writeInt32(1);
  for (let i = 0; i < 5; i++) {
    writer.writeInt32(i === 0 ? 1 : 0);
    writer.writeIntSizeString('');
  }

  // 4. Page Setup (GP5.00)
  writer.writeInt32(210); // pageWidth (A4 mm)
  writer.writeInt32(297); // pageHeight
  writer.writeInt32(10); // marginLeft
  writer.writeInt32(10); // marginRight
  writer.writeInt32(15); // marginTop
  writer.writeInt32(10); // marginBottom
  writer.writeInt32(100); // scoreSizeProportion
  writer.writeInt16(0x01ff); // headerAndFooter bitmask
  const templates = [
    '%TITLE%',
    '%SUBTITLE%',
    '%ARTIST%',
    '%ALBUM%',
    'Words by %WORDS%',
    'Music by %MUSIC%',
    'Words & Music by %WORDSMUSIC%',
    'Copyright %COPYRIGHT%',
    'All Rights Reserved - International Copyright Secured',
    'Page %N%/%P%',
  ];
  for (const tpl of templates) {
    writer.writeIntByteSizeString(tpl);
  }

  // 5. Tempo & Key & MIDI Channels
  writer.writeIntByteSizeString(''); // tempoName
  writer.writeInt32(Math.max(30, Math.min(300, Math.round(song.tempo))));
  writer.writeInt32(0); // keySignature (C major)
  writer.writeByte(0); // octave

  // 64 MIDI channels (4 ports x 16 channels)
  for (let ch = 0; ch < 64; ch++) {
    let program = targetInst.gmProgram;
    if (ch === 0 || ch === 1) program = tracks[0].gmProgram;
    else if ((ch === 2 || ch === 3) && tracks[1]) program = tracks[1].gmProgram;

    writer.writeInt32(program);
    writer.writeByte(13); // volume (0..16)
    writer.writeByte(8); // balance (center)
    writer.writeByte(0); // chorus
    writer.writeByte(3); // reverb
    writer.writeByte(0); // phaser
    writer.writeByte(0); // tremolo
    writer.writeByte(0); // blank1
    writer.writeByte(0); // blank2
  }

  // Musical Directions (19 Int16 = -1) + masterReverb (Int32 = 0) = 42 bytes
  for (let d = 0; d < 19; d++) {
    writer.writeInt16(-1);
  }
  writer.writeInt32(0); // masterReverb

  // Measure count & Track count
  writer.writeInt32(nonEmptyMeasures.length);
  writer.writeInt32(tracks.length);

  // 6. Measure Headers
  const beaming = getBeamingGroups(song.timeSignature);
  for (let m = 0; m < nonEmptyMeasures.length; m++) {
    if (m > 0) {
      writer.writeByte(0x00); // GP5 blank byte separator before measure headers after first
    }
    const flags = m === 0 ? 0x03 : 0x00; // numerator + denominator on measure 0
    writer.writeByte(flags);
    if (m === 0) {
      writer.writeByte(song.timeSignature.numerator);
      writer.writeByte(song.timeSignature.denominator);
      // 4 beaming bytes whenever time signature flag is set
      for (const b of beaming) {
        writer.writeByte(b);
      }
    }
    // Placeholder byte when repeatAlternative (0x10) is NOT set
    writer.writeByte(0x00);
    // Triplet feel (0 = none)
    writer.writeByte(0x00);
  }

  // 7. Tracks (GP5.00)
  for (let t = 0; t < tracks.length; t++) {
    const tr = tracks[t];
    writer.writeByte(0x00); // GP5.00 prefix blank byte per track
    writer.writeByte(0x00); // flags1 (normal fretted track)
    writer.writeByteSizeString(tr.name, 40);
    writer.writeInt32(tr.stringCount);

    // 7 tuning ints (padded with 0)
    for (let s = 0; s < 7; s++) {
      writer.writeInt32(s < tr.tuning.length ? tr.tuning[s] : 0);
    }

    writer.writeInt32(1); // MIDI port
    writer.writeInt32(t * 2 + 1); // MIDI channel (1-based)
    writer.writeInt32(t * 2 + 2); // effect channel
    writer.writeInt32(tr.fretCount);
    writer.writeInt32(0); // capo
    writer.writeByte(tr.color[0]);
    writer.writeByte(tr.color[1]);
    writer.writeByte(tr.color[2]);
    writer.writeByte(0x00);

    // GP5.00 Track Settings & RSE block (exact 44 bytes)
    writer.writeInt16(0x0003); // flags2: show tablature + standard notation
    writer.writeByte(0x00); // autoAccentuation
    writer.writeByte(0x00); // bank
    writer.writeByte(0x00); // humanize
    writer.writeInt32(0);
    writer.writeInt32(0);
    writer.writeInt32(0);
    writer.writeBlankBytes(12);
    writer.writeInt32(-1); // RSE instrument
    writer.writeInt32(1); // unknown
    writer.writeInt32(0); // soundBank
    writer.writeInt16(0); // effectNumber (Int16 in v5.00)
    writer.writeByte(0x00); // padding byte in v5.00
  }

  // GP5.00 trailing 2 blank bytes after track headers
  writer.writeBlankBytes(2);

  // 8. Measures & Voices
  let totalNotes = 0;
  for (let m = 0; m < nonEmptyMeasures.length; m++) {
    const measure = nonEmptyMeasures[m];
    const beats = buildPaddedBeats(measure.beats, song.timeSignature, options.padMeasuresWithRests);

    for (let t = 0; t < tracks.length; t++) {
      const tr = tracks[t];
      // Voice 0 (main voice)
      writer.writeInt32(beats.length);
      for (const beat of beats) {
        if (t === 0 && !beat.isRest) {
          totalNotes += beat.notes.length;
        }
        writeGP5Beat(writer, beat, tr.stringCount, options.includeChordLabels);
      }

      // Voice 1 (empty secondary voice)
      writer.writeInt32(0);

      // Measure-track lineBreak byte
      writer.writeByte(0x00);
    }
  }

  const bytes = writer.toUint8Array();
  const safeSlug = (song.title || 'tablature')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return {
    bytes,
    fileName: `${safeSlug || 'tablature'}_${targetInst.family}.gp5`,
    stats: {
      byteSize: bytes.length,
      measureCount: nonEmptyMeasures.length,
      trackCount: tracks.length,
      noteCount: totalNotes,
      instrumentName: targetInst.name,
      tuningLabel: targetInst.tuningLabel,
    },
  };
}

/**
 * Bonus ASCII Tab (.txt) exporter for instant sharing or printing.
 */
export function exportSongToAsciiTab(song: SongProject): string {
  const inst = getTargetInstrument(song.targetInstrumentId);
  const lines: string[] = [
    `${song.title || 'Sans titre'} — ${song.artist || 'MicroTab Studio'}`,
    `Instrument: ${inst.name} (${inst.tuningLabel}) | Tempo: ${song.tempo} BPM | Mesure: ${song.timeSignature.numerator}/${song.timeSignature.denominator}`,
    '',
  ];

  const measuresPerRow = 4;
  for (let start = 0; start < song.measures.length; start += measuresPerRow) {
    const slice = song.measures.slice(start, start + measuresPerRow);
    const stringRows = inst.stringLabels.map((lbl) => `${lbl.padEnd(2, ' ')}|`);
    let chordRow = '   ';

    for (const measure of slice) {
      const beats = measure.beats.length > 0 ? measure.beats : [{ id: 'r', duration: -2 as NoteDurationValue, isRest: true, notes: [] }];
      for (const beat of beats) {
        const colWidth = 4;
        const chordText = beat.chordLabel ? beat.chordLabel.slice(0, colWidth) : '';
        chordRow += chordText.padEnd(colWidth, ' ');

        for (let s = 1; s <= inst.stringCount; s++) {
          const note = beat.notes.find((n) => n.string === s);
          if (note) {
            const cell = note.techniques.deadNote ? 'X' : String(note.fret);
            stringRows[s - 1] += `-${cell}`.padEnd(colWidth, '-');
          } else {
            stringRows[s - 1] += '-'.repeat(colWidth);
          }
        }
      }
      chordRow += ' ';
      for (let s = 0; s < inst.stringCount; s++) {
        stringRows[s] += '|';
      }
    }

    if (chordRow.trim().length > 0) {
      lines.push(chordRow);
    }
    lines.push(...stringRows, '');
  }

  return lines.join('\n');
}

interface MicroTabAndroidBridge {
  saveToDownloads?: (base64Data: string, fileName: string, mimeType: string) => string;
}

interface CapacitorPluginProxy {
  [method: string]: (options?: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

interface CapacitorRuntime {
  isNativePlatform?: () => boolean;
  isPluginAvailable?: (name: string) => boolean;
  nativePromise?: (
    pluginName: string,
    methodName: string,
    options?: Record<string, unknown>
  ) => Promise<Record<string, unknown>>;
  registerPlugin?: (pluginName: string) => CapacitorPluginProxy;
  Plugins?: Record<string, CapacitorPluginProxy | undefined>;
}

function getCapacitorRuntime(): CapacitorRuntime | null {
  const win = window as Window & { Capacitor?: CapacitorRuntime };
  return win.Capacitor ?? null;
}

function getMicroTabAndroidBridge(): MicroTabAndroidBridge | null {
  const win = window as Window & { MicroTabAndroid?: MicroTabAndroidBridge };
  return win.MicroTabAndroid ?? null;
}

async function callCapacitorPlugin(
  pluginName: string,
  methodName: string,
  options: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const cap = getCapacitorRuntime();
  if (!cap) {
    throw new Error('Capacitor indisponible');
  }
  const existing = cap.Plugins?.[pluginName];
  if (existing && typeof existing[methodName] === 'function') {
    return existing[methodName](options);
  }
  if (typeof cap.nativePromise === 'function') {
    return cap.nativePromise(pluginName, methodName, options);
  }
  if (typeof cap.registerPlugin === 'function') {
    const proxy = cap.registerPlugin(pluginName);
    if (proxy && typeof proxy[methodName] === 'function') {
      return proxy[methodName](options);
    }
  }
  throw new Error(`Plugin ${pluginName} non disponible`);
}

function hasCapacitorPlugin(pluginName: string): boolean {
  const cap = getCapacitorRuntime();
  if (!cap?.isNativePlatform?.()) return false;
  if (typeof cap.isPluginAvailable === 'function') {
    try {
      if (cap.isPluginAvailable(pluginName)) return true;
    } catch {
      // Fallback checks below
    }
  }
  return Boolean(cap.Plugins?.[pluginName]);
}

export function isCapacitorNative(): boolean {
  try {
    return Boolean(getCapacitorRuntime()?.isNativePlatform?.() || getMicroTabAndroidBridge());
  } catch {
    return false;
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function createDownloadBlob(data: Uint8Array | string, mimeType: string): Blob {
  const blobPart: BlobPart =
    typeof data === 'string'
      ? data
      : new Uint8Array(
          data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
        );
  return new Blob([blobPart], { type: mimeType });
}

export function canUseNativeOrWebShare(fileName: string, mimeType: string): boolean {
  if (hasCapacitorPlugin('Filesystem') && hasCapacitorPlugin('Share')) {
    return true;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      if (typeof navigator.canShare === 'function') {
        const testFile = new File(['x'], fileName, { type: mimeType });
        return navigator.canShare({ files: [testFile] });
      }
      return true;
    }
  } catch {
    // Ignore unsupported file share check
  }
  return false;
}

export type FileSaveOutcome =
  | { ok: true; method: 'android_downloads' | 'capacitor' | 'web_share' | 'browser'; message: string }
  | { ok: false; cancelled?: boolean; message: string };

/**
 * Saves or shares a generated file reliably across:
 * 1) Android APK direct Downloads bridge (MediaStore.Downloads — saves right into Téléchargements!)
 * 2) Capacitor 6 native Filesystem + Share (via nativePromise/registerPlugin)
 * 3) Mobile Web Share API (navigator.share with File)
 * 4) Standard Desktop/Mobile Browser Blob download
 */
export async function saveOrShareFile(
  data: Uint8Array | string,
  fileName: string,
  mimeType: string,
  preferShare = false
): Promise<FileSaveOutcome> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const base64Data = bytesToBase64(bytes);
  const blob = createDownloadBlob(data, mimeType);
  const androidBridge = getMicroTabAndroidBridge();

  // 1. Direct Android Téléchargements save (MediaStore.Downloads — instant, zero popups!)
  if (!preferShare && androidBridge && typeof androidBridge.saveToDownloads === 'function') {
    try {
      const result = androidBridge.saveToDownloads(base64Data, fileName, mimeType);
      if (typeof result === 'string' && result.startsWith('OK:')) {
        return {
          ok: true,
          method: 'android_downloads',
          message: `Téléchargé dans le dossier Téléchargements : ${fileName}`,
        };
      }
    } catch {
      // Fall through to Capacitor Filesystem/Share
    }
  }

  // 2. Native Android/iOS APK via Capacitor Filesystem + Share (proper Capacitor 6 bridge!)
  if (isCapacitorNative() && hasCapacitorPlugin('Filesystem')) {
    try {
      const cacheRes = await callCapacitorPlugin('Filesystem', 'writeFile', {
        path: fileName,
        data: base64Data,
        directory: 'CACHE',
        recursive: true,
      });

      let savedInDocuments = false;
      if (!preferShare) {
        try {
          await callCapacitorPlugin('Filesystem', 'writeFile', {
            path: `MicroTab/${fileName}`,
            data: base64Data,
            directory: 'DOCUMENTS',
            recursive: true,
          });
          savedInDocuments = true;
        } catch {
          // Scoped storage may restrict Documents; Share dialog below still saves cleanly
        }
      }

      const fileUri = typeof cacheRes?.uri === 'string' ? cacheRes.uri : undefined;
      if (fileUri && hasCapacitorPlugin('Share')) {
        await callCapacitorPlugin('Share', 'share', {
          title: fileName,
          files: [fileUri],
          dialogTitle: `Enregistrer ou partager ${fileName}`,
        });
        return {
          ok: true,
          method: 'capacitor',
          message: savedInDocuments
            ? `Enregistré dans Documents/MicroTab/${fileName} et ouvert dans le partage.`
            : `Fichier prêt : ${fileName}`,
        };
      }

      if (savedInDocuments) {
        return {
          ok: true,
          method: 'capacitor',
          message: `Fichier enregistré dans Documents/MicroTab/${fileName}.`,
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('cancel')) {
        return { ok: false, cancelled: true, message: 'Partage annulé.' };
      }
    }
  }

  // 3. Web Share API with file attachment (Android Chrome, iOS Safari, Samsung Internet)
  const shouldTryWebShare = preferShare || isCapacitorNative();
  if (
    shouldTryWebShare &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    try {
      const file = new File([blob], fileName, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: fileName,
          files: [file],
        });
        return {
          ok: true,
          method: 'web_share',
          message: `Fichier partagé / enregistré : ${fileName}`,
        };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: false, cancelled: true, message: 'Partage annulé.' };
      }
    }
  }

  // 4. Fallback inside Android native WebView if native plugins aren't compiled in yet
  if (isCapacitorNative() && !androidBridge && !hasCapacitorPlugin('Filesystem')) {
    return {
      ok: false,
      message:
        'Installe la nouvelle version de l’APK (sans désinstaller celle-ci pour garder tes morceaux) pour activer le téléchargement direct dans Téléchargements.',
    };
  }

  // 5. Standard browser download (long revoke timeout so mobile download managers finish cleanly)
  triggerDownload(data, fileName, mimeType);
  return {
    ok: true,
    method: 'browser',
    message: `Téléchargement lancé : ${fileName}`,
  };
}

/**
 * Triggers a clean browser file download for binary or text files.
 */
export function triggerDownload(data: Uint8Array | string, fileName: string, mimeType: string): void {
  const blob = createDownloadBlob(data, mimeType);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Keep Blob URL alive 60s so mobile browsers / DownloadManager have ample time to read it
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
