export type SceneVector3 = [number, number, number];

export interface SceneTransform {
  position: SceneVector3;
  rotation: SceneVector3;
  scale: SceneVector3;
}

export interface SceneMaterial {
  id: string;
  base_color?: [number, number, number, number];
  metallic?: number;
  roughness?: number;
  emissive_color?: [number, number, number];
  alpha_mode?: 'opaque' | 'mask' | 'blend';
  alpha_cutoff?: number;
  double_sided?: boolean;
}

export interface SceneMaterialReference {
  material_id: string;
}

export interface ScenePose {
  position?: SceneVector3;
  rotation?: SceneVector3;
}

export interface SceneParameterMapping {
  minimum: number;
  maximum: number;
  default?: number;
}

export interface SceneComponentBinding {
  endpoint_id: string;
  endpoint_type: 'parameter' | 'event';
  mapping?: SceneParameterMapping;
}

export interface SceneInteraction {
  behavior: 'rotary' | 'slider' | 'toggle' | 'momentary' | 'multi_position' | 'display';
  min_pose?: ScenePose;
  max_pose?: ScenePose;
  binding?: SceneComponentBinding;
}

export interface SceneNode {
  id: string;
  name: string;
  kind: 'group' | 'primitive' | 'interactive' | 'visual';
  parent: string | null;
  transform: SceneTransform;
  pivot: SceneVector3;
  visible: boolean;
  material_refs?: SceneMaterialReference[];
  geometry?: {
    type: 'box' | 'cylinder' | 'rounded';
    parameters: Record<string, number>;
  };
  interaction?: SceneInteraction;
  visual_type?: 'text' | 'mesh' | 'decal';
  text?: string;
  size?: [number, number];
  font_family?: string;
  font_size?: number;
  text_color?: string;
  text_style?: string;
}

export interface WamGuiSceneDocument {
  schema_version: 1;
  coordinate_system: string;
  transform_convention: string;
  nodes: SceneNode[];
  materials?: SceneMaterial[];
  vendor_extension?: {
    keyboard?: {
      reuse?: string;
      range?: [number, number];
      node_id?: string;
      position?: SceneVector3;
      root_scale?: SceneVector3;
    };
  };
}
