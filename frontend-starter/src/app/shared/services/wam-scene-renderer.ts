import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
// Active scene.pick() (désigner un bouton 3D sous la souris) : import à effet de bord exigé par Babylon.
import '@babylonjs/core/Culling/ray';
import { Scene } from '@babylonjs/core/scene';
import { WamControl, WamDescriptor } from '../models/wam-catalogue.model';
import type { SceneNode, WamGuiSceneDocument } from '../models/wam-gui-scene.model';
import { dragNormalized, knobAngle } from '../utils/wam-plugin';

/**
 * Lien entre la scène 3D et les réglages du plugin actif.
 * `position` renvoie la position (0 → 1) du réglage visé par un bouton, ou `null` s'il n'est pas actif.
 */
export interface WamSceneInteraction {
  position(target: string): number | null;
  change(target: string, position: number): void;
  /** Un bouton relié à un réglage vient d'être touché / relâché (pour produire le son). */
  press(): void;
  release(): void;
}

/** Partie d'un bouton 3D qui bouge selon la valeur du réglage (rotation, déplacement…). */
interface AnimatedPart {
  target: string;
  apply(position: number): void;
}

function controlTarget(control: WamControl): string {
  const target = control.values['Target'];
  return typeof target === 'string' ? target : '';
}

const B = {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  VertexData,
};

type Babylon = typeof B;

function colorHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  if (/^#[\da-f]{3}$/i.test(value)) {
    return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
  }
  return fallback;
}

function valueString(values: Record<string, unknown>, key: string, fallback: string): string {
  const value = values[key];
  return typeof value === 'string' ? value : fallback;
}

function drawTexture(
  B: Babylon,
  scene: Scene,
  title: string,
  background: string,
  foreground: string,
  patternColor = foreground,
  fontFamily = 'sans-serif',
): DynamicTexture {
  const texture = new B.DynamicTexture(title, { width: 512, height: 256 }, scene, false);
  const context = texture.getContext();
  context.fillStyle = background;
  context.fillRect(0, 0, 512, 256);
  context.strokeStyle = patternColor;
  context.fillStyle = patternColor;
  context.lineWidth = 8;

  if (title === 'color-range') {
    const gradient = context.createLinearGradient(0, 0, 512, 0);
    gradient.addColorStop(0, background);
    gradient.addColorStop(1, foreground);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 512, 256);
  } else if (title.startsWith('text:')) {
    context.clearRect(0, 0, 512, 256);
    context.fillStyle = foreground;
    context.font = `bold 76px "${fontFamily.replace(/["\\]/g, '')}", sans-serif`;
    context.fillText(title.slice(5), 16, 160, 480);
    texture.hasAlpha = true;
  } else if (title.startsWith('decoration:')) {
    const gradient = context.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, foreground);
    gradient.addColorStop(1, background);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 512, 256);
    const face = title.slice('decoration:'.length).toLowerCase();
    context.strokeStyle = patternColor;
    context.fillStyle = patternColor;
    if (face.includes('grid')) {
      for (let position = 0; position <= 512; position += 48) {
        context.beginPath();
        context.moveTo(position, 0);
        context.lineTo(position, 256);
        context.stroke();
      }
      for (let position = 0; position <= 256; position += 48) {
        context.beginPath();
        context.moveTo(0, position);
        context.lineTo(512, position);
        context.stroke();
      }
    } else if (face.includes('line') || face.includes('strip')) {
      for (let position = 20; position < 256; position += 36) context.fillRect(0, position, 512, 8);
    } else if (face) {
      for (let position = 24; position < 512; position += 64) {
        context.beginPath();
        context.arc(position, (position * 3) % 256, 7, 0, Math.PI * 2);
        context.fill();
      }
    }
  } else if (title.includes('grid')) {
    for (let x = 0; x <= 512; x += 64) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, 256);
      context.stroke();
    }
    for (let y = 0; y <= 256; y += 64) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(512, y);
      context.stroke();
    }
  } else if (title.includes('line') || title.includes('strip')) {
    for (let y = 24; y < 256; y += 48) {
      context.fillRect(0, y, 512, 12);
    }
  } else if (title.includes('spiral')) {
    context.beginPath();
    for (let angle = 0; angle < 8 * Math.PI; angle += 0.08) {
      const radius = 3 + angle * 4;
      const x = 256 + Math.cos(angle) * radius;
      const y = 128 + Math.sin(angle) * radius;
      if (angle === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  } else {
    for (let index = 0; index < 28; index += 1) {
      const x = (index * 83) % 512;
      const y = (index * 47) % 256;
      context.beginPath();
      context.arc(x, y, 5 + (index % 4) * 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  texture.update();
  return texture;
}

function drawPadTexture(descriptor: WamDescriptor, scene: Scene): DynamicTexture {
  const texture = new DynamicTexture('wam-pad-face', { width: 512, height: 512 }, scene, false);
  const context = texture.getContext();
  const gradient = context.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, colorHex(descriptor.top_color, '#aaaaaa'));
  gradient.addColorStop(1, colorHex(descriptor.bottom_color, '#777777'));
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 512);
  context.strokeStyle = colorHex(descriptor.face_color, '#ffffff');
  context.fillStyle = colorHex(descriptor.face_color, '#ffffff');
  context.globalAlpha = 0.34;
  context.lineWidth = 5;
  const face = descriptor.face?.toLowerCase() ?? '';

  if (face.includes('grid')) {
    for (let position = 0; position <= 512; position += 48) {
      context.beginPath();
      context.moveTo(position, 0);
      context.lineTo(position, 512);
      context.moveTo(0, position);
      context.lineTo(512, position);
      context.stroke();
    }
  } else if (face.includes('line') || face.includes('strip')) {
    for (let position = 20; position < 512; position += 42) context.fillRect(0, position, 512, 9);
  } else if (face.includes('spiral')) {
    context.beginPath();
    for (let angle = 0; angle < 10 * Math.PI; angle += 0.08) {
      const radius = 3 + angle * 7;
      const x = 256 + Math.cos(angle) * radius;
      const y = 256 + Math.sin(angle) * radius;
      if (angle === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  } else if (face || descriptor.modifier === 'noise') {
    for (let index = 0; index < 42; index += 1) {
      const x = (index * 97) % 512;
      const y = (index * 67) % 512;
      context.beginPath();
      context.arc(x, y, 8 + (index % 4) * 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.globalAlpha = 1;
  texture.update();
  return texture;
}

function roundedBox(B: Babylon, scene: Scene, node: SceneNode): Mesh {
  const parameters = node.geometry?.parameters ?? {};
  const width = parameters['width'] ?? 1;
  const height = parameters['height'] ?? 1;
  const depth = parameters['depth'] ?? 1;
  const half = new B.Vector3(width / 2, height / 2, depth / 2);
  const radius = Math.max(
    0,
    Math.min(parameters['radius'] ?? 0.1, half.x, half.y, half.z),
  );
  const segments = Math.max(1, Math.min(16, Math.floor(parameters['segments'] ?? 4)));
  const inner = half.subtract(new B.Vector3(radius, radius, radius));
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  const faces = [
    { origin: new B.Vector3(-half.x, -half.y, half.z), u: new B.Vector3(width, 0, 0), v: new B.Vector3(0, height, 0), normal: new B.Vector3(0, 0, 1) },
    { origin: new B.Vector3(half.x, -half.y, -half.z), u: new B.Vector3(-width, 0, 0), v: new B.Vector3(0, height, 0), normal: new B.Vector3(0, 0, -1) },
    { origin: new B.Vector3(-half.x, -half.y, -half.z), u: new B.Vector3(0, 0, depth), v: new B.Vector3(0, height, 0), normal: new B.Vector3(-1, 0, 0) },
    { origin: new B.Vector3(half.x, -half.y, half.z), u: new B.Vector3(0, 0, -depth), v: new B.Vector3(0, height, 0), normal: new B.Vector3(1, 0, 0) },
    { origin: new B.Vector3(-half.x, half.y, half.z), u: new B.Vector3(width, 0, 0), v: new B.Vector3(0, 0, -depth), normal: new B.Vector3(0, 1, 0) },
    { origin: new B.Vector3(-half.x, -half.y, -half.z), u: new B.Vector3(width, 0, 0), v: new B.Vector3(0, 0, depth), normal: new B.Vector3(0, -1, 0) },
  ];

  for (const face of faces) {
    const base = positions.length / 3;
    for (let y = 0; y <= segments; y += 1) {
      for (let x = 0; x <= segments; x += 1) {
        const point = face.origin
          .add(face.u.scale(x / segments))
          .add(face.v.scale(y / segments));
        const nearest = new B.Vector3(
          Math.min(inner.x, Math.max(-inner.x, point.x)),
          Math.min(inner.y, Math.max(-inner.y, point.y)),
          Math.min(inner.z, Math.max(-inner.z, point.z)),
        );
        const offset = point.subtract(nearest);
        const normal = offset.lengthSquared() === 0 ? face.normal : offset.normalize();
        const rounded = nearest.add(normal.scale(radius));
        positions.push(rounded.x, rounded.y, rounded.z);
        uvs.push(x / segments, y / segments);
      }
    }
    for (let y = 0; y < segments; y += 1) {
      for (let x = 0; x < segments; x += 1) {
        const topLeft = base + y * (segments + 1) + x;
        const topRight = topLeft + 1;
        const bottomLeft = topLeft + segments + 1;
        const bottomRight = bottomLeft + 1;
        indices.push(topLeft, topRight, bottomLeft, topRight, bottomRight, bottomLeft);
      }
    }
  }

  const mesh = new B.Mesh(node.name, scene);
  const vertexData = new B.VertexData();
  vertexData.positions = positions;
  vertexData.indices = indices;
  vertexData.uvs = uvs;
  const normals: number[] = [];
  B.VertexData.ComputeNormals(positions, indices, normals);
  vertexData.normals = normals;
  vertexData.applyToMesh(mesh);
  return mesh;
}

function sceneTextTextureSize(node: SceneNode): { width: number; height: number } {
  const [width, height] = node.size ?? [1, 0.3];
  const aspectRatio = width / height;
  if (aspectRatio >= 4) {
    return { width: 1024, height: Math.max(32, Math.round(1024 / aspectRatio)) };
  }
  return { width: Math.max(64, Math.round(256 * aspectRatio)), height: 256 };
}

function drawSceneText(context: CanvasRenderingContext2D, node: SceneNode): void {
  const [, nodeHeight] = node.size ?? [1, 0.3];
  const { width, height } = sceneTextTextureSize(node);
  context.clearRect(0, 0, width, height);

  if (node.text_style === 'seven_segment') {
    const digits: Record<string, string> = {
      '0': 'abcdef',
      '1': 'bc',
      '2': 'abdeg',
      '3': 'abcdg',
      '4': 'bcfg',
      '5': 'acdfg',
      '6': 'acdefg',
      '7': 'abc',
      '8': 'abcdefg',
      '9': 'abcdfg',
    };
    const visibleDigits = [...(node.text ?? '')].filter((character) => character in digits);
    if (visibleDigits.length === 0) return;

    const cellWidth = width / visibleDigits.length;
    const digitWidth = cellWidth * 0.72;
    const digitHeight = height * 0.84;
    const offsetY = (height - digitHeight) / 2;
    const thickness = Math.min(digitWidth * 0.14, digitHeight * 0.12);
    const segments: Record<string, [number, number, number, number]> = {
      a: [0.2, 0.04, 0.6, 0.12],
      g: [0.2, 0.44, 0.6, 0.12],
      d: [0.2, 0.84, 0.6, 0.12],
      f: [0.08, 0.12, 0.14, 0.34],
      b: [0.78, 0.12, 0.14, 0.34],
      e: [0.08, 0.54, 0.14, 0.34],
      c: [0.78, 0.54, 0.14, 0.34],
    };
    const color = node.text_color ?? '#ff1717';
    context.save();
    for (let index = 0; index < visibleDigits.length; index += 1) {
      const x = index * cellWidth + (cellWidth - digitWidth) / 2;
      const activeSegments = new Set(digits[visibleDigits[index]]);
      for (const [segment, [left, top, segmentWidth, segmentHeight]] of Object.entries(segments)) {
        context.fillStyle = activeSegments.has(segment) ? color : '#390909';
        context.shadowColor = color;
        context.shadowBlur = activeSegments.has(segment) ? Math.max(1, thickness * 0.8) : 0;
        context.fillRect(
          x + left * digitWidth,
          offsetY + top * digitHeight,
          Math.max(thickness, segmentWidth * digitWidth),
          Math.max(thickness, segmentHeight * digitHeight),
        );
      }
    }
    context.restore();
    return;
  }

  const fontPixels = Math.max(
    1,
    Math.round(
      Math.min(
        height * 0.86,
        ((node.font_size ?? nodeHeight * 0.7) / nodeHeight) * height,
      ),
    ),
  );
  const fontFamily = (node.font_family ?? 'Arial').replace(/["\\]/g, '');
  context.fillStyle = node.text_color ?? 'white';
  context.font = `bold ${fontPixels}px "${fontFamily}", sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(node.text ?? '', width / 2, height / 2, width * 0.96);
}

export class WamSceneRenderer {
  private engine?: Engine;
  private scene?: Scene;
  private resizeHandler?: () => void;
  private revision = 0;
  private animated: AnimatedPart[] = [];

  async render(
    canvas: HTMLCanvasElement,
    descriptor: WamDescriptor,
    onTextureError: (message: string) => void,
    interaction?: WamSceneInteraction,
  ): Promise<void> {
    this.dispose();
    const revision = this.revision;

    try {
      const engine = new B.Engine(canvas, true, { stencil: true, adaptToDeviceRatio: true });
      const scene = new B.Scene(engine);
      this.engine = engine;
      this.scene = scene;
      // Fond identique à la scène 2D du thème sombre (#0a0c10).
      scene.clearColor = new B.Color4(0.04, 0.047, 0.063, 1);

      const aspect = Math.max(0.45, Math.min(3.5, descriptor.aspect_ratio ?? 1));
      const size = Math.max(0.4, Math.min(1.5, descriptor.size ?? 1));
      const padWidth = 2.6 * size;
      const padDepth = padWidth / aspect;
      const padThickness = 0.14 * size;
      const frameWidth = descriptor.scene
        ? Math.max(0.5, descriptor.world_width ?? 1.6)
        : Math.max(padWidth, padDepth);

      const camera = new B.ArcRotateCamera(
        'wam-camera',
        descriptor.scene ? Math.PI / 2 : -Math.PI / 2,
        1.12,
        frameWidth * (descriptor.scene ? 2.35 : 1.85),
        new B.Vector3(0, descriptor.scene ? 0.38 : 0, 0),
        scene,
      );
      camera.attachControl(canvas, true);
      camera.lowerRadiusLimit = frameWidth * 1.05;
      camera.upperRadiusLimit = frameWidth * 3.5;

      const ambient = new B.HemisphericLight('wam-ambient', new B.Vector3(0, 1, 0), scene);
      ambient.intensity = 0.95;
      const keyLight = new B.DirectionalLight('wam-key-light', new B.Vector3(-0.5, -1, 0.8), scene);
      keyLight.position = new B.Vector3(2, 5, -4);
      keyLight.intensity = 0.6;

      if (descriptor.scene) {
        this.renderSceneGraph(B, scene, descriptor.scene, interaction);
        if (interaction) this.setupSceneGraphInteraction(scene, descriptor.scene, interaction);
        this.resizeHandler = () => engine.resize();
        window.addEventListener('resize', this.resizeHandler);
        engine.runRenderLoop(() => scene.render());
        return;
      }

      const root = new B.TransformNode('wam-pad-root', scene);
      const padMaterial = new B.StandardMaterial('wam-pad-material', scene);
      padMaterial.diffuseColor = B.Color3.FromHexString(colorHex(descriptor.top_color, '#aaaaaa'));
      padMaterial.specularColor = new B.Color3(0.18, 0.18, 0.18);
      if (descriptor.face) {
        if (/^https?:\/\//i.test(descriptor.face)) {
          padMaterial.diffuseTexture = new B.Texture(
            descriptor.face,
            scene,
            false,
            true,
            B.Texture.TRILINEAR_SAMPLINGMODE,
            undefined,
            (message) => {
              if (revision === this.revision) {
                onTextureError(`L’image du préréglage n’a pas pu être chargée : ${message}`);
              }
            },
          );
        } else {
          padMaterial.diffuseTexture = drawPadTexture(descriptor, scene);
        }
      } else {
        padMaterial.diffuseTexture = drawPadTexture(descriptor, scene);
      }

      const shape = (descriptor.shape ?? 'rectangle').toLowerCase();
      let pad: Mesh;
      if (shape === 'circle' || shape === 'hexagon' || shape === 'octagon') {
        const diameter = Math.min(padWidth, padDepth);
        pad = B.MeshBuilder.CreateCylinder(
          'wam-pad',
          {
            diameter,
            height: padThickness,
            tessellation: shape === 'circle' ? 64 : shape === 'hexagon' ? 6 : 8,
          },
          scene,
        );
        pad.scaling.x = padWidth / diameter;
        pad.scaling.z = padDepth / diameter;
      } else {
        pad = B.MeshBuilder.CreateBox(
          'wam-pad',
          { width: padWidth, height: padThickness, depth: padDepth },
          scene,
        );
      }
      pad.position.y = 0;
      pad.material = padMaterial;
      pad.parent = root;

      const outlineWidth = Math.max(0, Math.min(0.15, descriptor.outline_width ?? 0));
      if (outlineWidth > 0) {
        const outline = new B.StandardMaterial('wam-pad-outline', scene);
        outline.diffuseColor = B.Color3.FromHexString(colorHex(descriptor.outline_color, '#222222'));
        const frame =
          shape === 'circle' || shape === 'hexagon' || shape === 'octagon'
            ? B.MeshBuilder.CreateCylinder(
                'wam-pad-outline-frame',
                {
                  diameter: Math.min(padWidth, padDepth) + outlineWidth,
                  height: padThickness * 0.8,
                  tessellation: shape === 'circle' ? 64 : shape === 'hexagon' ? 6 : 8,
                },
                scene,
              )
            : B.MeshBuilder.CreateBox(
                'wam-pad-outline-frame',
                {
                  width: padWidth + outlineWidth,
                  height: padThickness * 0.8,
                  depth: padDepth + outlineWidth,
                },
                scene,
              );
        if (shape === 'circle' || shape === 'hexagon' || shape === 'octagon') {
          const diameter = Math.min(padWidth, padDepth) + outlineWidth;
          frame.scaling.x = (padWidth + outlineWidth) / diameter;
          frame.scaling.z = (padDepth + outlineWidth) / diameter;
        }
        frame.position.y = -padThickness * 0.08;
        frame.material = outline;
        frame.parent = root;
      }

      const modifier = descriptor.modifier;
      const modifierStrength = Math.max(0, Math.min(1, descriptor.modifier_strength ?? 0));
      if (modifier === 'down_wide') root.scaling.x = 1 + modifierStrength * 0.16;
      if (modifier === 'up_wide') root.scaling.z = 1 + modifierStrength * 0.16;

      descriptor.controls.forEach((control, index) =>
        this.addControl(B, scene, root, control, index, padWidth, padDepth, padThickness, onTextureError),
      );
      if (interaction) this.setupInteraction(scene, canvas, descriptor, interaction);

      this.resizeHandler = () => engine.resize();
      window.addEventListener('resize', this.resizeHandler);
      engine.runRenderLoop(() => scene.render());
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private renderSceneGraph(
    B: Babylon,
    scene: Scene,
    document: WamGuiSceneDocument,
    interaction?: WamSceneInteraction,
  ): void {
    const root = new B.TransformNode('wam-scene-root', scene);
    const runtimeNodes = new Map<string, TransformNode>();
    const interactiveNodes = new Set(
      document.nodes.filter((node) => node.kind === 'interactive').map((node) => node.id),
    );
    const materials = new Map<string, PBRMaterial>();

    for (const descriptor of document.materials ?? []) {
      const material = new B.PBRMaterial(`wam-scene-material-${descriptor.id}`, scene);
      const color = descriptor.base_color ?? [0.7, 0.7, 0.7, 1];
      material.albedoColor = new B.Color3(color[0], color[1], color[2]);
      material.alpha = color[3];
      const emissive = descriptor.emissive_color ?? [0, 0, 0];
      material.emissiveColor = new B.Color3(emissive[0], emissive[1], emissive[2]);
      material.metallic = descriptor.metallic ?? 0;
      material.roughness = descriptor.roughness ?? 0.7;
      material.backFaceCulling = !descriptor.double_sided;
      if (descriptor.alpha_mode === 'blend') {
        material.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND;
      } else if (descriptor.alpha_mode === 'mask') {
        material.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHATEST;
        material.alphaCutOff = descriptor.alpha_cutoff ?? 0.5;
      }
      materials.set(descriptor.id, material);
    }

    for (const node of document.nodes) {
      const transform = new B.TransformNode(`wam-scene-node-${node.id}`, scene);
      transform.position.set(...node.transform.position);
      transform.rotationQuaternion = B.Quaternion.RotationYawPitchRoll(
        node.transform.rotation[1],
        node.transform.rotation[0],
        node.transform.rotation[2],
      );
      transform.scaling.set(...node.transform.scale);
      transform.setPivotPoint(new B.Vector3(...node.pivot));
      transform.setEnabled(node.visible);
      runtimeNodes.set(node.id, transform);
    }

    for (const node of document.nodes) {
      const transform = runtimeNodes.get(node.id);
      if (!transform) continue;
      transform.parent = node.parent ? runtimeNodes.get(node.parent) ?? root : root;

      if (node.kind === 'primitive' && node.geometry) {
        const parameters = node.geometry.parameters;
        const mesh =
          node.geometry.type === 'rounded'
            ? roundedBox(B, scene, node)
            : node.geometry.type === 'cylinder'
              ? B.MeshBuilder.CreateCylinder(
                  node.name,
                  {
                    diameter: parameters['diameter'] ?? parameters['width'] ?? 0.05,
                    height: parameters['height'] ?? 0.02,
                    tessellation: Math.max(3, Math.floor(parameters['tessellation'] ?? 32)),
                  },
                  scene,
                )
              : B.MeshBuilder.CreateBox(
                  node.name,
                  {
                    width: parameters['width'] ?? 0.05,
                    height: parameters['height'] ?? 0.05,
                    depth: parameters['depth'] ?? 0.02,
                  },
                  scene,
                );
        mesh.parent = transform;
        mesh.isPickable = true;
        const materialId = node.material_refs?.[0]?.material_id;
        if (materialId) mesh.material = materials.get(materialId) ?? null;
        let parentId = node.parent;
        while (parentId) {
          if (interactiveNodes.has(parentId)) {
            mesh.metadata = { sceneInteractiveNodeId: parentId };
            break;
          }
          parentId = document.nodes.find((candidate) => candidate.id === parentId)?.parent ?? null;
        }
      } else if (node.kind === 'interactive' && node.interaction?.binding?.endpoint_type === 'parameter') {
        const target = node.interaction.binding.endpoint_id;
        const minimumPose = node.interaction.min_pose;
        const maximumPose = node.interaction.max_pose;
        const applyPose = (position: number) => {
          if (node.interaction?.behavior === 'slider') {
            const minimum = minimumPose?.position ?? [0, 0, 0];
            const maximum = maximumPose?.position ?? [0, 0, 0];
            transform.position.set(
              minimum[0] + (maximum[0] - minimum[0]) * position,
              minimum[1] + (maximum[1] - minimum[1]) * position,
              minimum[2] + (maximum[2] - minimum[2]) * position,
            );
            return;
          }
          const minimum = minimumPose?.rotation ?? [0, 0, 0];
          const maximum = maximumPose?.rotation ?? [0, 0, 0];
          transform.rotationQuaternion = B.Quaternion.RotationYawPitchRoll(
            minimum[1] + (maximum[1] - minimum[1]) * position,
            minimum[0] + (maximum[0] - minimum[0]) * position,
            minimum[2] + (maximum[2] - minimum[2]) * position,
          );
        };
        const mapping = node.interaction.binding.mapping;
        const defaultValue = mapping?.default;
        if (mapping && defaultValue !== undefined && mapping.maximum !== mapping.minimum) {
          applyPose((defaultValue - mapping.minimum) / (mapping.maximum - mapping.minimum));
        }
        this.animated.push({ target, apply: applyPose });
      } else if (node.kind === 'visual' && node.visual_type === 'text') {
        const dimensions = node.size ?? [0.1, 0.04];
        const textureSize = sceneTextTextureSize(node);
        const texture = new B.DynamicTexture(
          `wam-scene-text-${node.id}`,
          textureSize,
          scene,
          true,
        );
        texture.hasAlpha = true;
        const context = texture.getContext() as CanvasRenderingContext2D;
        drawSceneText(context, node);
        texture.update();

        const mesh = B.MeshBuilder.CreatePlane(node.name, {
          width: dimensions[0],
          height: dimensions[1],
        }, scene);
        mesh.parent = transform;
        mesh.rotation.y = Math.PI;
        mesh.isPickable = false;
        const material = new B.StandardMaterial(`wam-scene-text-material-${node.id}`, scene);
        material.diffuseTexture = texture;
        material.opacityTexture = texture;
        material.emissiveColor.set(1, 1, 1);
        material.useAlphaFromDiffuseTexture = true;
        material.backFaceCulling = false;
        mesh.material = material;
      }
    }

    if (interaction) {
      scene.onBeforeRenderObservable.add(() => {
        for (const part of this.animated) {
          const position = interaction.position(part.target);
          if (position !== null) part.apply(position);
        }
      });
    }
  }

  private setupSceneGraphInteraction(
    scene: Scene,
    document: WamGuiSceneDocument,
    interaction: WamSceneInteraction,
  ): void {
    let drag: { target: string; startY: number; start: number | null } | undefined;
    const targetAtPointer = (): { node: SceneNode; target: string } | null => {
      const picked = scene.pick(scene.pointerX, scene.pointerY)?.pickedMesh;
      const nodeId = picked?.metadata?.sceneInteractiveNodeId;
      if (typeof nodeId !== 'string') return null;
      const node = document.nodes.find(
        (candidate) => candidate.id === nodeId && candidate.kind === 'interactive',
      );
      const target = node?.interaction?.binding?.endpoint_id;
      return node && target ? { node, target } : null;
    };

    scene.onPrePointerObservable.add((info) => {
      const clientY = 'clientY' in info.event ? info.event.clientY : 0;
      if (info.type === PointerEventTypes.POINTERDOWN) {
        const selected = targetAtPointer();
        if (!selected) return;
        info.skipOnPointerObservable = true;
        interaction.press();
        const behavior = selected.node.interaction?.behavior;
        const value = interaction.position(selected.target);
        if (behavior === 'toggle' && value !== null) {
          interaction.change(selected.target, value >= 0.5 ? 0 : 1);
          drag = undefined;
        } else {
          drag = { target: selected.target, startY: clientY, start: value };
        }
        scene.defaultCursor = behavior === 'toggle' ? 'pointer' : 'ns-resize';
      } else if (info.type === PointerEventTypes.POINTERMOVE) {
        if (drag) {
          info.skipOnPointerObservable = true;
          if (drag.start === null) {
            drag.start = interaction.position(drag.target);
            drag.startY = clientY;
          } else {
            interaction.change(drag.target, dragNormalized(drag.start, drag.startY - clientY));
          }
        } else {
          scene.defaultCursor = targetAtPointer() ? 'ns-resize' : 'default';
        }
      } else if (info.type === PointerEventTypes.POINTERUP && drag) {
        drag = undefined;
        info.skipOnPointerObservable = true;
        scene.defaultCursor = 'default';
        interaction.release();
      } else if (info.type === PointerEventTypes.POINTERUP && scene.defaultCursor === 'pointer') {
        scene.defaultCursor = 'default';
        interaction.release();
      }
    });
  }

  dispose(): void {
    this.revision += 1;
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = undefined;
    }
    this.scene?.dispose();
    this.engine?.dispose();
    this.scene = undefined;
    this.engine = undefined;
    this.animated = [];
  }

  /**
   * Boutons 3D manipulables : glisser verticalement sur un bouton relié à un réglage
   * le modifie (la caméra ne tourne pas pendant ce geste) ; ailleurs, la caméra tourne
   * comme avant. Les boutons suivent la valeur à chaque image, même si elle change
   * depuis les curseurs ou la vue 2D.
   */
  private setupInteraction(
    scene: Scene,
    canvas: HTMLCanvasElement,
    descriptor: WamDescriptor,
    interaction: WamSceneInteraction,
  ): void {
    /** `start` vaut `null` tant que le plugin charge : le glissement démarre dès qu'il est prêt. */
    let drag: { target: string; startY: number; start: number | null } | undefined;

    /** Réglage visé par le bouton sous la souris (même si le plugin n'est pas encore chargé). */
    const targetAtPointer = (): string | null => {
      const name = scene.pick(scene.pointerX, scene.pointerY)?.pickedMesh?.name ?? '';
      const match = /^wam-control-(\d+)-/.exec(name);
      const control = match ? descriptor.controls[Number(match[1])] : undefined;
      return (control && controlTarget(control).trim()) || null;
    };

    // Avant la caméra : un geste commencé sur un bouton ne lui est pas transmis.
    scene.onPrePointerObservable.add((info) => {
      const clientY = 'clientY' in info.event ? info.event.clientY : 0;
      if (info.type === PointerEventTypes.POINTERDOWN) {
        const target = targetAtPointer();
        if (!target) return;
        drag = { target, startY: clientY, start: interaction.position(target) };
        info.skipOnPointerObservable = true;
        scene.defaultCursor = 'grabbing';
        interaction.press();
      } else if (info.type === PointerEventTypes.POINTERMOVE) {
        if (drag) {
          info.skipOnPointerObservable = true;
          if (drag.start === null) {
            drag.start = interaction.position(drag.target);
            drag.startY = clientY;
          } else {
            interaction.change(drag.target, dragNormalized(drag.start, drag.startY - clientY));
          }
        } else {
          // Babylon réapplique defaultCursor après chaque mouvement : on passe par lui.
          scene.defaultCursor = targetAtPointer() ? 'ns-resize' : 'default';
        }
      } else if (info.type === PointerEventTypes.POINTERUP && drag) {
        drag = undefined;
        info.skipOnPointerObservable = true;
        scene.defaultCursor = 'default';
        interaction.release();
      }
    });

    scene.onBeforeRenderObservable.add(() => {
      for (const part of this.animated) {
        const position = interaction.position(part.target);
        if (position !== null) part.apply(position);
      }
    });
  }

  private addControl(
    B: Babylon,
    scene: Scene,
    root: TransformNode,
    control: WamControl,
    index: number,
    padWidth: number,
    padDepth: number,
    padThickness: number,
    onTextureError: (message: string) => void,
  ): void {
    const values = control.values;
    const width = Math.max(0.055, control.width * padWidth);
    const depth = Math.max(0.055, control.height * padDepth);
    const x = (control.x + control.width / 2 - 0.5) * padWidth;
    const z = (0.5 - control.y - control.height / 2) * padDepth;
    const type = control.control.toLowerCase();
    const baseColor = colorHex(values['Base Color'] ?? values['Low Color'], '#303638');
    const accentColor = colorHex(values['Color'] ?? values['Cursor Color'] ?? values['High Color'], '#e4c64f');
    const material = new B.StandardMaterial(`wam-control-${index}-material`, scene);
    material.diffuseColor = B.Color3.FromHexString(baseColor);
    material.emissiveColor = B.Color3.FromHexString(baseColor).scale(0.12);
    const centerY = padThickness / 2 + Math.max(0.07, Math.min(width, depth) * 0.18);

    const makeBox = (name: string, w: number, h: number, d: number, mat = material) => {
      const mesh = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      mesh.position.set(x, centerY, z);
      mesh.material = mat;
      mesh.parent = root;
      return mesh;
    };

    const makeKnob = (name: string, mat = material, scale = 1) => {
      const diameter = Math.max(0.08, Math.min(width, depth) * 0.66 * scale);
      const mesh = B.MeshBuilder.CreateCylinder(
        name,
        { diameter, height: Math.max(0.06, padThickness * 0.75), tessellation: 32 },
        scene,
      );
      mesh.position.set(x, centerY + padThickness * 0.26, z);
      mesh.material = mat;
      mesh.parent = root;
      return mesh;
    };

    const makeAccentMaterial = (name: string, color: string) => {
      const accent = new B.StandardMaterial(name, scene);
      accent.diffuseColor = B.Color3.FromHexString(color);
      accent.emissiveColor = B.Color3.FromHexString(color).scale(0.16);
      return accent;
    };

    const target = controlTarget(control);
    /** Trait sombre sur le dessus d'un bouton rotatif : il tourne avec le bouton et montre sa valeur. */
    const makeRotating = (knob: Mesh) => {
      const { extendSize } = knob.getBoundingInfo().boundingBox;
      const marker = B.MeshBuilder.CreateBox(
        `wam-control-${index}-marker`,
        { width: extendSize.x * 0.18, height: 0.02, depth: extendSize.x * 0.75 },
        scene,
      );
      marker.material = makeAccentMaterial(`wam-control-${index}-marker-material`, '#1b1f27');
      marker.parent = knob;
      marker.position.set(0, extendSize.y + 0.01, extendSize.x * 0.5);
      if (target) {
        this.animated.push({ target, apply: (position) => (knob.rotation.y = (knobAngle(position) * Math.PI) / 180) });
      }
    };
    /** Bouton qui glisse de gauche (minimum) à droite (maximum) sur sa piste. */
    const makeSliding = (knob: Mesh) => {
      if (!target) return;
      this.animated.push({ target, apply: (position) => (knob.position.x = x + (position - 0.5) * width * 0.76) });
    };

    if (type === 'text') {
      const labelColor = colorHex(values['Color'], '#222222');
      const labelMaterial = new B.StandardMaterial(`wam-control-${index}-label`, scene);
      labelMaterial.diffuseTexture = drawTexture(
        B,
        scene,
        `text:${String(values['Text'] ?? 'TEXT')}`,
        '#00000000',
        labelColor,
        labelColor,
        valueString(values, 'Font', 'sans-serif'),
      );
      labelMaterial.emissiveColor = B.Color3.White();
      labelMaterial.useAlphaFromDiffuseTexture = true;
      labelMaterial.transparencyMode = B.StandardMaterial.MATERIAL_ALPHABLEND;
      labelMaterial.backFaceCulling = false;
      const label = B.MeshBuilder.CreatePlane(
        `wam-control-${index}-text`,
        { width: width, height: depth },
        scene,
      );
      label.position.set(x, padThickness / 2 + 0.025, z);
      label.rotation.x = -Math.PI / 2;
      label.material = labelMaterial;
      label.parent = root;
      return;
    }

    if (type === 'decoration') {
      const topColor = colorHex(values['Shape/Top Color'], '#aaaaaa');
      const decorationMaterial = makeAccentMaterial(`wam-control-${index}-decoration`, topColor);
      decorationMaterial.diffuseTexture = drawTexture(
        B,
        scene,
        `decoration:${valueString(values, 'Shape/Front Face Image', '')}`,
        colorHex(values['Shape/Bottom Color'], '#888888'),
        topColor,
        colorHex(values['Shape/Front Face Color'], '#ffffff'),
      );
      const decorationShape = valueString(values, 'Shape/Shape', 'rectangle').toLowerCase();
      const shapeHeightValue = values['Shape/Height'];
      const shapeHeight = typeof shapeHeightValue === 'number' && Number.isFinite(shapeHeightValue)
        ? Math.max(0.12, Math.min(1.5, shapeHeightValue * 2))
        : 0.5;
      const decorationThickness = Math.max(0.025, padThickness * shapeHeight);
      if (decorationShape === 'circle' || decorationShape === 'hexagon' || decorationShape === 'octagon') {
        const diameter = Math.max(0.08, Math.min(width, depth));
        const mesh = B.MeshBuilder.CreateCylinder(
          `wam-control-${index}-decoration`,
          {
            diameter,
            height: decorationThickness,
            tessellation: decorationShape === 'circle' ? 48 : decorationShape === 'hexagon' ? 6 : 8,
          },
          scene,
        );
        mesh.position.set(x, centerY, z);
        mesh.rotation.y = Number(values['Shape/Rotation'] ?? 0) * Math.PI / 180;
        mesh.material = decorationMaterial;
        mesh.parent = root;
      } else {
        const mesh = makeBox(`wam-control-${index}-decoration`, width, decorationThickness, depth, decorationMaterial);
        mesh.rotation.y = Number(values['Shape/Rotation'] ?? 0) * Math.PI / 180;
      }
      return;
    }

    if (type === 'morph_control') {
      makeBox(`wam-control-${index}-morph-base`, width, 0.045, depth);
      for (const [side, key] of [['low', 'Low Shape/Top Color'], ['high', 'High Shape/Top Color']] as const) {
        const halfMaterial = makeAccentMaterial(
          `wam-control-${index}-${side}`,
          colorHex(values[key], side === 'low' ? '#dddddd' : '#ddbb33'),
        );
        const half = B.MeshBuilder.CreateCylinder(
          `wam-control-${index}-${side}-shape`,
          { diameter: Math.max(0.07, Math.min(width * 0.42, depth * 0.72)), height: 0.05, tessellation: 32 },
          scene,
        );
        half.position.set(x + (side === 'low' ? -width * 0.24 : width * 0.24), centerY + 0.045, z);
        half.material = halfMaterial;
        half.parent = root;
      }
      return;
    }

    if (type === '3d_joystick_control') {
      makeBox(`wam-control-${index}-joystick-base`, width, 0.07, depth);
      const stickMaterial = makeAccentMaterial(`wam-control-${index}-joystick-stick`, accentColor);
      const stick = B.MeshBuilder.CreateCylinder(
        `wam-control-${index}-joystick-stick`,
        { diameter: Math.max(0.035, Math.min(width, depth) * 0.12), height: Math.max(0.16, depth * 0.65) },
        scene,
      );
      stick.position.set(x, centerY + depth * 0.2, z);
      stick.rotation.z = -0.16;
      stick.material = stickMaterial;
      stick.parent = root;
      const ball = B.MeshBuilder.CreateSphere(`wam-control-${index}-joystick-ball`, { diameter: Math.max(0.08, depth * 0.28) }, scene);
      ball.position.set(x, centerY + depth * 0.42, z);
      ball.material = stickMaterial;
      ball.parent = root;
      return;
    }

    if (type === 'input_control' || type === 'output_control' || type === 'midi_input_control' || type === 'midi_output_control') {
      const portMaterial = makeAccentMaterial(`wam-control-${index}-port`, colorHex(values['Color'], accentColor));
      const port = B.MeshBuilder.CreateCylinder(
        `wam-control-${index}-port`,
        { diameter: Math.max(0.07, Math.min(width, depth) * 0.62), height: 0.09, tessellation: 32 },
        scene,
      );
      port.position.set(x, centerY + 0.025, z);
      port.material = portMaterial;
      port.parent = root;
      return;
    }

    if (type === 'color_control') {
      const low = colorHex(values['Low Color'], '#333333');
      const high = colorHex(values['High Color'], '#eeeeee');
      const colorMaterial = makeAccentMaterial(`wam-control-${index}-color-range`, low);
      colorMaterial.diffuseTexture = drawTexture(B, scene, 'color-range', low, high);
      makeBox(`wam-control-${index}-color-range`, width, 0.07, depth, colorMaterial);
      makeSliding(
        makeKnob(`wam-control-${index}-color-knob`, makeAccentMaterial(`wam-control-${index}-color-knob-material`, high), 0.55),
      );
      return;
    }

    if (type === 'jauge') {
      const gaugeMaterial = makeAccentMaterial(`wam-control-${index}-gauge`, accentColor);
      makeBox(`wam-control-${index}-gauge-track`, width, 0.045, depth);
      const fill = B.MeshBuilder.CreateBox(
        `wam-control-${index}-gauge-fill`,
        { width: width * 0.62, height: 0.055, depth: depth * 0.48 },
        scene,
      );
      fill.position.set(x - width * 0.18, centerY + 0.035, z);
      fill.material = gaugeMaterial;
      fill.parent = root;
      return;
    }

    if (type === 'grow_control') {
      makeKnob(`wam-control-${index}-grow-base`, material, 1.18);
      makeRotating(
        makeKnob(
          `wam-control-${index}-grow-center`,
          makeAccentMaterial(`wam-control-${index}-grow-accent`, accentColor),
          0.62,
        ),
      );
      return;
    }

    if (type === 'hash_control') {
      const hashMaterial = makeAccentMaterial(`wam-control-${index}-hash`, accentColor);
      hashMaterial.diffuseTexture = drawTexture(B, scene, 'hash-grid', baseColor, accentColor);
      makeBox(`wam-control-${index}-hash-grid`, width, 0.05, depth, hashMaterial);
      makeSliding(
        makeKnob(`wam-control-${index}-hash-knob`, makeAccentMaterial(`wam-control-${index}-hash-knob-material`, '#ffffff'), 0.38),
      );
      return;
    }

    makeRotating(makeKnob(`wam-control-${index}-cursor`, makeAccentMaterial(`wam-control-${index}-cursor-material`, accentColor)));
  }
}
