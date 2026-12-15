import { WamPluginKind } from '../models/wam-plugin.model';
import { TABLE_HEIGHT, TABLE_WIDTH } from './studio-layout';

/**
 * Chaîne du signal de la table de studio, comme sur un pedalboard :
 *   sources (piste + instruments) ─► effet 1 ─► effet 2 ─► … ─► sortie
 * Les effets sont traversés de gauche à droite (position horizontale de leur centre).
 */
export interface ChainEntry {
  id: string;
  kind: WamPluginKind;
  /** Abscisse du centre de l'objet sur la table (unités). */
  centerX: number;
}

export interface SignalChain {
  /** Objets qui produisent du son (instruments, générateurs). */
  sources: string[];
  /** Effets dans l'ordre où le son les traverse. */
  effects: string[];
}

export function signalChain(entries: ChainEntry[]): SignalChain {
  return {
    sources: entries.filter((entry) => entry.kind !== 'effect').map((entry) => entry.id),
    effects: entries
      .filter((entry) => entry.kind === 'effect')
      .sort((a, b) => a.centerX - b.centerX || a.id.localeCompare(b.id))
      .map((entry) => entry.id),
  };
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Cable {
  key: string;
  d: string;
}

/** Point d'entrée de la piste (bord gauche) et de sortie (bord droit) de la table. */
export const TRACK_JACK = { x: 0, y: TABLE_HEIGHT / 2 };
export const OUTPUT_JACK = { x: TABLE_WIDTH, y: TABLE_HEIGHT / 2 };

/** Câble souple (courbe de Bézier horizontale) entre deux points de la table. */
export function cablePath(x1: number, y1: number, x2: number, y2: number): string {
  const bend = Math.max(80, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1} C${x1 + bend} ${y1 + 40}, ${x2 - bend} ${y2 + 40}, ${x2} ${y2}`;
}

const rightOf = (box: Box) => ({ x: box.x + box.width, y: box.y + box.height / 2 });
const leftOf = (box: Box) => ({ x: box.x, y: box.y + box.height / 2 });

/**
 * Câbles à dessiner : chaque source (et la prise « piste ») va au premier effet,
 * chaque effet va au suivant, le dernier va à la sortie (sans effet : sources → sortie).
 */
export function chainCables(chain: SignalChain, boxes: ReadonlyMap<string, Box>): Cable[] {
  const effects = chain.effects.filter((id) => boxes.has(id));
  const first = effects[0];
  const firstInput = first ? leftOf(boxes.get(first)!) : OUTPUT_JACK;
  const cables: Cable[] = [];
  const link = (key: string, from: { x: number; y: number }, to: { x: number; y: number }) =>
    cables.push({ key, d: cablePath(from.x, from.y, to.x, to.y) });

  link('track', TRACK_JACK, firstInput);
  for (const id of chain.sources) {
    const box = boxes.get(id);
    if (box) link(`source-${id}`, rightOf(box), firstInput);
  }
  effects.forEach((id, index) => {
    const next = effects[index + 1];
    link(`effect-${id}`, rightOf(boxes.get(id)!), next ? leftOf(boxes.get(next)!) : OUTPUT_JACK);
  });
  return cables;
}
