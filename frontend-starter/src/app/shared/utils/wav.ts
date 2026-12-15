/**
 * Encodage WAV (PCM 16 bits) des enregistrements du studio.
 * Le WAV est accepté par le backend (`audio/wav`), sans conversion côté serveur.
 */

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;

/** Taille maximale d'un fichier accepté par l'API (25 Mo, voir `audio-file.ts`). */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** Durée maximale d'un enregistrement, même si le fichier pouvait être plus long. */
export const MAX_RECORDING_SECONDS = 120;

/** Taille du fichier WAV pour `frames` échantillons par canal. */
export function wavSize(frames: number, channels: number): number {
  return HEADER_BYTES + frames * channels * BYTES_PER_SAMPLE;
}

/** Durée maximale (secondes entières) pour que le WAV reste envoyable à la bibliothèque. */
export function maxRecordingSeconds(sampleRate: number, channels: number, maxBytes = MAX_UPLOAD_BYTES): number {
  const fit = Math.floor((maxBytes - HEADER_BYTES) / (sampleRate * channels * BYTES_PER_SAMPLE));
  return Math.max(0, Math.min(MAX_RECORDING_SECONDS, fit));
}

/** Échantillon flottant (−1 → 1) converti en entier 16 bits, en écrêtant les dépassements. */
export function toInt16(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, Number.isFinite(sample) ? sample : 0));
  return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
}

/** Assemble les morceaux reçus (un tableau par canal) en un seul tableau par canal. */
export function joinChunks(chunks: Float32Array[][], channels: number): Float32Array[] {
  const frames = chunks.reduce((total, chunk) => total + (chunk[0]?.length ?? 0), 0);
  return Array.from({ length: channels }, (_, channel) => {
    const joined = new Float32Array(frames);
    let offset = 0;
    for (const chunk of chunks) {
      const data = chunk[channel] ?? chunk[0];
      if (!data) continue;
      joined.set(data, offset);
      offset += data.length;
    }
    return joined;
  });
}

/** Fichier WAV complet (en-tête RIFF + échantillons entrelacés gauche/droite). */
export function encodeWav(channelData: Float32Array[], sampleRate: number): ArrayBuffer {
  const channels = Math.max(1, channelData.length);
  const frames = channelData[0]?.length ?? 0;
  const buffer = new ArrayBuffer(wavSize(frames, channels));
  const view = new DataView(buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeText(0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true); // taille du bloc « fmt »
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * BYTES_PER_SAMPLE, true); // octets par seconde
  view.setUint16(32, channels * BYTES_PER_SAMPLE, true); // octets par trame
  view.setUint16(34, 16, true); // bits par échantillon
  writeText(36, 'data');
  view.setUint32(40, frames * channels * BYTES_PER_SAMPLE, true);

  let offset = HEADER_BYTES;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      view.setInt16(offset, toInt16(channelData[channel]?.[frame] ?? 0), true);
      offset += BYTES_PER_SAMPLE;
    }
  }
  return buffer;
}

/** Durée lisible : 75 → « 1:15 ». */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
