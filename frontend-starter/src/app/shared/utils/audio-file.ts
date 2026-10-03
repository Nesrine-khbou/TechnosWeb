/** Même limite que le backend (multer limits.fileSize). */
export const MAX_AUDIO_SIZE = 25 * 1024 * 1024;

/** Mêmes types MIME que la liste `allowed` du backend. */
export const AUDIO_FORMATS: Record<string, string> = {
  'audio/mpeg': 'MP3',
  'audio/wav': 'WAV',
  'audio/x-wav': 'WAV',
  'audio/ogg': 'OGG',
  'audio/mp4': 'M4A',
  'audio/x-m4a': 'M4A',
};

/**
 * Vérifie un fichier avant l'envoi. Retourne un message d'erreur lisible,
 * ou `null` si le fichier semble valide. Le backend refait ces contrôles :
 * cette validation améliore seulement l'expérience utilisateur.
 */
export function validateAudioFile(file: File | undefined): string | null {
  if (!file) return 'Choisissez un fichier audio.';
  if (!(file.type in AUDIO_FORMATS)) {
    return 'Format non accepté. Formats autorisés : MP3, WAV, OGG, M4A.';
  }
  if (file.size > MAX_AUDIO_SIZE) {
    return `Fichier trop volumineux (${formatSize(file.size)}). Maximum : 25 Mo.`;
  }
  return null;
}

/** Libellé court d'un type MIME (ex. `audio/mpeg` → `MP3`). */
export function formatLabel(mimeType: string): string {
  return AUDIO_FORMATS[mimeType] ?? mimeType;
}

/** Taille lisible en Ko ou Mo. */
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}
