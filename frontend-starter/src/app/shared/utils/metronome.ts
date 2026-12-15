/** Calculs du métronome (sans son ni Angular : faciles à tester). */

export const MIN_BPM = 40;
export const MAX_BPM = 220;
export const DEFAULT_BPM = 90;
/** Mesures proposées : 2, 3, 4 ou 6 temps. */
export const BEATS_PER_BAR_OPTIONS = [2, 3, 4, 6] as const;
/** Au-delà de cet écart entre deux tapes, on recommence à compter. */
export const TAP_RESET_MS = 2000;
/** Nombre maximal de tapes prises en compte (les plus récentes). */
const TAP_MEMORY = 8;

/** Tempo entier ramené entre 40 et 220 BPM (valeur invalide → tempo par défaut). */
export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_BPM;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

/** Durée d'un temps en secondes : 60 BPM → 1 s, 120 BPM → 0,5 s. */
export function beatDuration(bpm: number): number {
  return 60 / clampBpm(bpm);
}

/** Le premier temps de chaque mesure est accentué (« 1 »-2-3-4). */
export function isAccent(beat: number, beatsPerBar: number): boolean {
  return beat % beatsPerBar === 0;
}

/**
 * « Taper le tempo » : à partir des instants (ms) où l'on a tapé, calcule le tempo.
 * Seule la dernière série compte (une pause de plus de 2 s recommence le comptage) ;
 * il faut au moins 2 tapes. Renvoie `null` si ce n'est pas encore possible.
 */
export function tapTempo(times: readonly number[]): number | null {
  let start = times.length - 1;
  while (start > 0 && times[start] - times[start - 1] <= TAP_RESET_MS) start--;
  const series = times.slice(Math.max(start, times.length - TAP_MEMORY));
  if (series.length < 2) return null;
  const average = (series[series.length - 1] - series[0]) / (series.length - 1);
  return average > 0 ? clampBpm(60000 / average) : null;
}

/** Garde seulement les tapes encore utiles (la série en cours, 8 au plus). */
export function recentTaps(times: readonly number[], now: number): number[] {
  const last = times[times.length - 1];
  if (last === undefined || now - last > TAP_RESET_MS) return [now];
  return [...times.slice(-(TAP_MEMORY - 1)), now];
}
