import { WamDescriptor } from '../models/wam-catalogue.model';

/**
 * Disposition de la table de studio. Les positions sont exprimées dans un repère
 * fixe de TABLE_WIDTH × TABLE_HEIGHT « unités » : la table est ensuite affichée à
 * n'importe quelle taille d'écran (en pourcentages), sans changer la disposition.
 */
export const TABLE_WIDTH = 1600;
export const TABLE_HEIGHT = 1000;
export const GRID_STEP = 25;
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 2;
export const SCALE_STEP = 0.25;

/** Un objet posé sur la table. `title` relie l'objet au préréglage du catalogue. */
export interface StudioItem {
  id: string;
  title: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  /** Effet traversé / instrument audible (interrupteur on/off du studio). */
  enabled: boolean;
}

export interface Size {
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Taille d'un objet sur la table, d'après sa taille et ses proportions dans le catalogue. */
export function itemSize(descriptor: WamDescriptor, scale = 1): Size {
  const width = 260 * clamp(descriptor.size ?? 1, 0.4, 1.5) * scale;
  const aspect = clamp(descriptor.aspect_ratio ?? 1, 0.45, 3.5);
  return { width, height: width / aspect };
}

/** Garde l'objet entièrement sur la table. */
export function clampPosition(x: number, y: number, size: Size): { x: number; y: number } {
  return {
    x: clamp(x, 0, Math.max(0, TABLE_WIDTH - size.width)),
    y: clamp(y, 0, Math.max(0, TABLE_HEIGHT - size.height)),
  };
}

/** Aligne une coordonnée sur la grille magnétique. */
export function snap(value: number, step = GRID_STEP): number {
  return Math.round(value / step) * step;
}

/** Nouvelle échelle après « plus grand » (+1) ou « plus petit » (−1), dans les limites. */
export function nextScale(scale: number, direction: 1 | -1): number {
  return clamp(Math.round((scale + direction * SCALE_STEP) * 100) / 100, MIN_SCALE, MAX_SCALE);
}

/** Angle après une rotation de ±15°, ramené entre −180° et 180°. */
export function nextRotation(rotation: number, direction: 1 | -1): number {
  const angle = rotation + direction * 15;
  return ((((angle + 180) % 360) + 360) % 360) - 180;
}

/**
 * Emplacement proposé pour un nouvel objet ajouté avec le bouton « + » :
 * en cascade depuis le coin haut gauche, décalé à chaque objet déjà posé.
 */
export function defaultPlacement(count: number, size: Size): { x: number; y: number } {
  const offset = (count % 12) * 60;
  return clampPosition(80 + offset, 80 + offset * 0.6, size);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Relit une disposition sauvegardée (texte JSON). Les entrées invalides sont ignorées :
 * des données abîmées dans le navigateur ne doivent pas casser la page.
 */
export function parseLayout(json: string | null): StudioItem[] {
  if (!json) return [];
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  return data.flatMap((entry: unknown): StudioItem[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { id, title, x, y, scale, rotation, enabled } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || typeof title !== 'string' || !isFiniteNumber(x) || !isFiniteNumber(y)) return [];
    return [{
      id,
      title,
      x: clamp(x, 0, TABLE_WIDTH),
      y: clamp(y, 0, TABLE_HEIGHT),
      scale: isFiniteNumber(scale) ? clamp(scale, MIN_SCALE, MAX_SCALE) : 1,
      rotation: isFiniteNumber(rotation) ? clamp(rotation, -180, 180) : 0,
      enabled: typeof enabled === 'boolean' ? enabled : true,
    }];
  });
}
