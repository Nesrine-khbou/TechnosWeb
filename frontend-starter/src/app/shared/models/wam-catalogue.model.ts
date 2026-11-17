export interface WamControl {
  x: number;
  y: number;
  width: number;
  height: number;
  control: string;
  values: Record<string, unknown>;
}

export interface WamDescriptor {
  aspect_ratio?: number;
  size?: number;
  top_color?: string;
  bottom_color?: string;
  face?: string;
  face_color?: string;
  outline_color?: string;
  outline_width?: number;
  shape?: string;
  modifier?: string;
  modifier_strength?: number;
  /** Adresse du module JavaScript du plugin audio (chargé seulement par le studio sonore). */
  wam_url?: string;
  controls: WamControl[];
}

export interface WamPreset {
  title: string;
  descriptor: WamDescriptor;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function optionalNumber(record: Record<string, unknown>, key: string): number | undefined {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function parseControl(value: unknown, title: string, index: number): WamControl {
  if (!isRecord(value)) {
    throw new Error(`Le contrôle ${index + 1} de « ${title} » est invalide.`);
  }

  const { x, y, width, height, control, values } = value;
  if (
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    typeof y !== 'number' ||
    !Number.isFinite(y) ||
    typeof width !== 'number' ||
    !Number.isFinite(width) ||
    typeof height !== 'number' ||
    !Number.isFinite(height) ||
    typeof control !== 'string' ||
    !control.trim() ||
    (values !== undefined && !isRecord(values))
  ) {
    throw new Error(`Le contrôle ${index + 1} de « ${title} » ne contient pas de données valides.`);
  }

  return {
    x,
    y,
    width,
    height,
    control,
    values: isRecord(values) ? values : {},
  };
}

function parseDescriptor(value: unknown, title: string): WamDescriptor {
  if (!isRecord(value) || !Array.isArray(value['controls'])) {
    throw new Error(`La description du préréglage « ${title} » est invalide.`);
  }

  const descriptor: WamDescriptor = {
    controls: value['controls'].map((control, index) => parseControl(control, title, index)),
  };
  const strings = ['top_color', 'bottom_color', 'face', 'face_color', 'outline_color', 'shape', 'modifier', 'wam_url'] as const;
  const numbers = ['aspect_ratio', 'size', 'outline_width', 'modifier_strength'] as const;

  for (const key of strings) {
    const parsed = optionalString(value, key);
    if (parsed !== undefined) descriptor[key] = parsed;
  }
  for (const key of numbers) {
    const parsed = optionalNumber(value, key);
    if (parsed !== undefined) descriptor[key] = parsed;
  }

  return descriptor;
}

export function parseWamCatalogue(value: unknown): WamPreset[] {
  if (!isRecord(value)) {
    throw new Error('Le catalogue reçu n’est pas un objet JSON valide.');
  }

  return Object.entries(value).map(([title, descriptor]) => ({
    title,
    descriptor: parseDescriptor(descriptor, title),
  }));
}
