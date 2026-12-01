/**
 * Fonctions de dessin 2D d'un objet WAM (mêmes règles que la page catalogue),
 * utilisées par le composant `wam-pad` de la page Studio.
 */

export function colorValue(values: Record<string, unknown>, key: string, fallback: string): string {
  const value = values[key];
  return typeof value === 'string' ? value : fallback;
}

export function valueText(values: Record<string, unknown>, key: string, fallback = ''): string {
  const value = values[key];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback;
}

/** N'accepte que les couleurs #rgb / #rrggbb (les données viennent d'un site externe). */
export function safeColor(value: string, fallback: string): string {
  return /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value) ? value : fallback;
}

/** Contour SVG (repère 100 × 100) d'une forme : rectangle, cercle, hexagone ou octogone, éventuellement évasée. */
export function shapePath(shape: string | undefined, modifier: string | undefined, strength: number | undefined): string {
  const normalizedShape = (shape ?? 'rectangle').toLowerCase();
  if (normalizedShape === 'circle') return 'M50 3 A47 47 0 1 1 49.99 3 Z';

  const points = normalizedShape === 'hexagon'
    ? [[25, 3], [75, 3], [98, 50], [75, 97], [25, 97], [2, 50]]
    : normalizedShape === 'octagon'
      ? [[30, 2], [70, 2], [98, 30], [98, 70], [70, 98], [30, 98], [2, 70], [2, 30]]
      : [[2, 2], [98, 2], [98, 98], [2, 98]];

  const amount = Math.max(0, Math.min(0.5, strength ?? 0.25));
  const adjusted = points.map(([x, y]) => {
    if (modifier !== 'down_wide' && modifier !== 'up_wide') return `${x} ${y}`;
    const direction = modifier === 'down_wide' ? 1 : -1;
    const horizontal = x < 50 ? -1 : 1;
    const offset = (y - 50) * amount * direction * horizontal;
    return `${x + offset} ${y}`;
  });
  return `M${adjusted.join(' L')} Z`;
}
