import type { SceneNode, WamGuiSceneDocument } from './wam-gui-scene.model';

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
  world_width?: number;
  scene?: WamGuiSceneDocument;
  controls: WamControl[];
}

export interface WamPreset {
  title: string;
  descriptor: WamDescriptor;
}

function isSceneNodeKind(value: unknown): value is SceneNode['kind'] {
  return value === 'group' || value === 'primitive' || value === 'interactive' || value === 'visual';
}

function isPrimitiveType(value: unknown): value is NonNullable<SceneNode['geometry']>['type'] {
  return value === 'box' || value === 'cylinder' || value === 'rounded';
}

function isInteractionBehavior(
  value: unknown,
): value is NonNullable<SceneNode['interaction']>['behavior'] {
  return (
    value === 'rotary' ||
    value === 'slider' ||
    value === 'toggle' ||
    value === 'momentary' ||
    value === 'multi_position' ||
    value === 'display'
  );
}

function isVisualType(value: unknown): value is NonNullable<SceneNode['visual_type']> {
  return value === 'text' || value === 'mesh' || value === 'decal';
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function optionalNumber(record: Record<string, unknown>, key: string): number | undefined {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function vector3(value: unknown, label: string): [number, number, number] {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    value.some((component) => typeof component !== 'number' || !Number.isFinite(component))
  ) {
    throw new Error(`${label} doit contenir trois nombres valides.`);
  }
  return [value[0], value[1], value[2]];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSceneNode(value: unknown, title: string, index: number): SceneNode {
  const label = `Le nœud ${index + 1} de la scène « ${title} »`;
  if (!isRecord(value)) throw new Error(`${label} est invalide.`);

  const { id, name, kind, parent, visible, transform } = value;
  if (
    typeof id !== 'string' ||
    typeof name !== 'string' ||
    !isSceneNodeKind(kind) ||
    (parent !== null && typeof parent !== 'string') ||
    typeof visible !== 'boolean' ||
    !isRecord(transform)
  ) {
    throw new Error(`${label} ne contient pas de données valides.`);
  }

  const parsed: SceneNode = {
    id,
    name,
    kind,
    parent,
    visible,
    transform: {
      position: vector3(transform['position'], `${label}.transform.position`),
      rotation: vector3(transform['rotation'], `${label}.transform.rotation`),
      scale: vector3(transform['scale'], `${label}.transform.scale`),
    },
    pivot: vector3(value['pivot'], `${label}.pivot`),
  };

  if (value['material_refs'] !== undefined) {
    if (!Array.isArray(value['material_refs'])) throw new Error(`${label}.material_refs est invalide.`);
    parsed.material_refs = value['material_refs'].map((reference) => {
      if (!isRecord(reference) || typeof reference['material_id'] !== 'string') {
        throw new Error(`${label}.material_refs contient une référence invalide.`);
      }
      return { material_id: reference['material_id'] };
    });
  }

  if (kind === 'primitive') {
    const geometry = value['geometry'];
    if (!isRecord(geometry) || !isPrimitiveType(geometry['type']) || !isRecord(geometry['parameters'])) {
      throw new Error(`${label}.geometry est invalide.`);
    }
    const parameters: Record<string, number> = {};
    for (const [key, parameter] of Object.entries(geometry['parameters'])) {
      if (typeof parameter !== 'number' || !Number.isFinite(parameter)) {
        throw new Error(`${label}.geometry.parameters est invalide.`);
      }
      parameters[key] = parameter;
    }
    parsed.geometry = {
      type: geometry['type'],
      parameters,
    };
  } else if (kind === 'interactive') {
    const interaction = value['interaction'];
    if (!isRecord(interaction) || !isInteractionBehavior(interaction['behavior'])) {
      throw new Error(`${label}.interaction est invalide.`);
    }
    const parsedInteraction: NonNullable<SceneNode['interaction']> = {
      behavior: interaction['behavior'],
    };
    for (const poseKey of ['min_pose', 'max_pose'] as const) {
      const pose = interaction[poseKey];
      if (pose === undefined) continue;
      if (!isRecord(pose)) throw new Error(`${label}.interaction.${poseKey} est invalide.`);
      const parsedPose: NonNullable<SceneNode['interaction']>['min_pose'] = {};
      if (pose['position'] !== undefined) parsedPose.position = vector3(pose['position'], `${label}.${poseKey}.position`);
      if (pose['rotation'] !== undefined) parsedPose.rotation = vector3(pose['rotation'], `${label}.${poseKey}.rotation`);
      parsedInteraction[poseKey] = parsedPose;
    }
    const binding = interaction['binding'];
    if (binding !== undefined) {
      if (
        !isRecord(binding) ||
        typeof binding['endpoint_id'] !== 'string' ||
        (binding['endpoint_type'] !== 'parameter' && binding['endpoint_type'] !== 'event')
      ) {
        throw new Error(`${label}.interaction.binding est invalide.`);
      }
      const parsedBinding: NonNullable<SceneNode['interaction']>['binding'] = {
        endpoint_id: binding['endpoint_id'],
        endpoint_type: binding['endpoint_type'],
      };
      const mapping = binding['mapping'];
      if (mapping !== undefined) {
        if (
          !isRecord(mapping) ||
          typeof mapping['minimum'] !== 'number' ||
          !Number.isFinite(mapping['minimum']) ||
          typeof mapping['maximum'] !== 'number' ||
          !Number.isFinite(mapping['maximum'])
        ) {
          throw new Error(`${label}.interaction.binding.mapping est invalide.`);
        }
        parsedBinding.mapping = {
          minimum: mapping['minimum'],
          maximum: mapping['maximum'],
          ...(typeof mapping['default'] === 'number' ? { default: mapping['default'] } : {}),
        };
      }
      parsedInteraction.binding = parsedBinding;
    }
    parsed.interaction = parsedInteraction;
  } else if (kind === 'visual') {
    if (!isVisualType(value['visual_type'])) throw new Error(`${label}.visual_type est invalide.`);
    parsed.visual_type = value['visual_type'];
    if (typeof value['text'] === 'string') parsed.text = value['text'];
    if (
      Array.isArray(value['size']) &&
      value['size'].length === 2 &&
      value['size'].every((dimension) => typeof dimension === 'number' && Number.isFinite(dimension))
    ) {
      parsed.size = [value['size'][0], value['size'][1]];
    }
    if (typeof value['font_family'] === 'string') parsed.font_family = value['font_family'];
    if (typeof value['font_size'] === 'number' && Number.isFinite(value['font_size'])) {
      parsed.font_size = value['font_size'];
    }
    if (typeof value['text_color'] === 'string') parsed.text_color = value['text_color'];
    if (typeof value['text_style'] === 'string') parsed.text_style = value['text_style'];
  }

  return parsed;
}

function parseScene(value: unknown, title: string): WamGuiSceneDocument {
  if (
    !isRecord(value) ||
    value['schema_version'] !== 1 ||
    typeof value['coordinate_system'] !== 'string' ||
    typeof value['transform_convention'] !== 'string' ||
    !Array.isArray(value['nodes'])
  ) {
    throw new Error(`La scène du préréglage « ${title} » est invalide.`);
  }

  const materials: NonNullable<WamGuiSceneDocument['materials']> = [];
  if (value['materials'] !== undefined) {
    if (!Array.isArray(value['materials'])) throw new Error(`Les matériaux de « ${title} » sont invalides.`);
    for (const material of value['materials']) {
      if (!isRecord(material) || typeof material['id'] !== 'string') {
        throw new Error(`Un matériau de « ${title} » est invalide.`);
      }
      const parsedMaterial: NonNullable<WamGuiSceneDocument['materials']>[number] = {
        id: material['id'],
      };
      const base = material['base_color'];
      if (
        Array.isArray(base) &&
        base.length === 4 &&
        base.every((component) => typeof component === 'number' && Number.isFinite(component))
      ) {
        parsedMaterial.base_color = [base[0], base[1], base[2], base[3]];
      }
      const emissive = material['emissive_color'];
      if (
        Array.isArray(emissive) &&
        emissive.length === 3 &&
        emissive.every((component) => typeof component === 'number' && Number.isFinite(component))
      ) {
        parsedMaterial.emissive_color = [emissive[0], emissive[1], emissive[2]];
      }
      const metallic = optionalNumber(material, 'metallic');
      const roughness = optionalNumber(material, 'roughness');
      const alphaCutoff = optionalNumber(material, 'alpha_cutoff');
      if (metallic !== undefined) parsedMaterial.metallic = metallic;
      if (roughness !== undefined) parsedMaterial.roughness = roughness;
      if (alphaCutoff !== undefined) parsedMaterial.alpha_cutoff = alphaCutoff;
      if (
        material['alpha_mode'] === 'opaque' ||
        material['alpha_mode'] === 'mask' ||
        material['alpha_mode'] === 'blend'
      ) {
        parsedMaterial.alpha_mode = material['alpha_mode'];
      }
      if (typeof material['double_sided'] === 'boolean') {
        parsedMaterial.double_sided = material['double_sided'];
      }
      materials.push(parsedMaterial);
    }
  }

  const scene: WamGuiSceneDocument = {
    schema_version: 1,
    coordinate_system: value['coordinate_system'],
    transform_convention: value['transform_convention'],
    nodes: value['nodes'].map((node, index) => parseSceneNode(node, title, index)),
    ...(value['materials'] === undefined ? {} : { materials }),
  };
  const vendorExtension = value['vendor_extension'];
  if (vendorExtension !== undefined) {
    if (!isRecord(vendorExtension)) throw new Error(`L’extension de scène de « ${title} » est invalide.`);
    const keyboard = vendorExtension['keyboard'];
    if (keyboard !== undefined) {
      if (!isRecord(keyboard)) throw new Error(`L’extension clavier de « ${title} » est invalide.`);
      const parsedKeyboard: NonNullable<WamGuiSceneDocument['vendor_extension']>['keyboard'] = {};
      if (typeof keyboard['reuse'] === 'string') parsedKeyboard.reuse = keyboard['reuse'];
      if (typeof keyboard['node_id'] === 'string') parsedKeyboard.node_id = keyboard['node_id'];
      if (keyboard['range'] !== undefined) {
        const range = keyboard['range'];
        if (
          !Array.isArray(range) ||
          range.length !== 2 ||
          range.some((note) => typeof note !== 'number' || !Number.isFinite(note))
        ) {
          throw new Error(`L’extension clavier de « ${title} » contient une plage invalide.`);
        }
        parsedKeyboard.range = [range[0], range[1]];
      }
      if (keyboard['position'] !== undefined) {
        parsedKeyboard.position = vector3(keyboard['position'], `L’extension clavier de « ${title} »`);
      }
      if (keyboard['root_scale'] !== undefined) {
        parsedKeyboard.root_scale = vector3(keyboard['root_scale'], `L’échelle du clavier de « ${title} »`);
      }
      scene.vendor_extension = { keyboard: parsedKeyboard };
    }
  }
  return scene;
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
  const worldWidth = optionalNumber(value, 'world_width');
  if (worldWidth !== undefined) descriptor.world_width = worldWidth;
  if (value['scene'] !== undefined) descriptor.scene = parseScene(value['scene'], title);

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
