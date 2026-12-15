import { describe, expect, it } from 'vitest';
import {
  clampPosition,
  defaultPlacement,
  itemSize,
  nextRotation,
  nextScale,
  parseLayout,
  snap,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from './studio-layout';

describe('studio-layout', () => {
  it('calcule la taille d’un objet d’après ses proportions et l’échelle', () => {
    expect(itemSize({ controls: [], size: 1, aspect_ratio: 2 })).toEqual({ width: 260, height: 130 });
    expect(itemSize({ controls: [], size: 1, aspect_ratio: 1 }, 2)).toEqual({ width: 520, height: 520 });
    expect(itemSize({ controls: [] }).width).toBe(260);
  });

  it('garde l’objet entièrement sur la table', () => {
    const size = { width: 200, height: 100 };
    expect(clampPosition(-50, -10, size)).toEqual({ x: 0, y: 0 });
    expect(clampPosition(5000, 5000, size)).toEqual({ x: TABLE_WIDTH - 200, y: TABLE_HEIGHT - 100 });
    expect(clampPosition(300, 400, size)).toEqual({ x: 300, y: 400 });
  });

  it('aligne sur la grille magnétique', () => {
    expect(snap(37)).toBe(25);
    expect(snap(38)).toBe(50);
    expect(snap(0)).toBe(0);
  });

  it('agrandit, réduit et fait pivoter dans les limites', () => {
    expect(nextScale(1, 1)).toBe(1.25);
    expect(nextScale(0.5, -1)).toBe(0.5);
    expect(nextScale(2, 1)).toBe(2);
    expect(nextRotation(0, 1)).toBe(15);
    expect(nextRotation(-180, -1)).toBe(165);
    expect(nextRotation(165, 1)).toBe(-180);
  });

  it('place les nouveaux objets en cascade', () => {
    const size = { width: 260, height: 130 };
    expect(defaultPlacement(0, size)).toEqual({ x: 80, y: 80 });
    expect(defaultPlacement(1, size)).toEqual({ x: 140, y: 116 });
  });

  it('relit une disposition sauvegardée en ignorant les données invalides', () => {
    const saved = JSON.stringify([
      { id: 'a', title: 'Big Muff', x: 100, y: 50, scale: 1.5, rotation: 15, enabled: false },
      { id: 'b', title: 'Synth 101', x: 99999, y: 10 },
      { title: 'sans id', x: 0, y: 0 },
      'n’importe quoi',
    ]);
    expect(parseLayout(saved)).toEqual([
      { id: 'a', title: 'Big Muff', x: 100, y: 50, scale: 1.5, rotation: 15, enabled: false },
      { id: 'b', title: 'Synth 101', x: TABLE_WIDTH, y: 10, scale: 1, rotation: 0, enabled: true },
    ]);
    expect(parseLayout('{pas du json')).toEqual([]);
    expect(parseLayout(null)).toEqual([]);
  });
});
