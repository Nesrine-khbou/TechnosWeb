import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
// Active scene.pick() (désigner un bouton 3D sous la souris) : import à effet de bord exigé par Babylon.
import '@babylonjs/core/Culling/ray';
import { Scene } from '@babylonjs/core/scene';
import { WamControl, WamDescriptor } from '../models/wam-catalogue.model';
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
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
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
      const root = new B.TransformNode('wam-pad-root', scene);

      const camera = new B.ArcRotateCamera(
        'wam-camera',
        -Math.PI / 2,
        1.02,
        Math.max(padWidth, padDepth) * 1.85,
        new B.Vector3(0, 0, 0),
        scene,
      );
      camera.attachControl(canvas, true);
      camera.lowerRadiusLimit = Math.max(padWidth, padDepth) * 1.05;
      camera.upperRadiusLimit = Math.max(padWidth, padDepth) * 3.5;

      const ambient = new B.HemisphericLight('wam-ambient', new B.Vector3(0, 1, 0), scene);
      ambient.intensity = 0.95;
      const keyLight = new B.DirectionalLight('wam-key-light', new B.Vector3(-0.5, -1, 0.8), scene);
      keyLight.position = new B.Vector3(2, 5, -4);
      keyLight.intensity = 0.6;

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
