import { Component, input } from '@angular/core';
import { NgStyle } from '@angular/common';
import { WamControl, WamDescriptor, WamPreset } from '../../shared/models/wam-catalogue.model';
import { colorValue, safeColor, shapePath, valueText } from '../../shared/utils/wam-draw';
import { parameterLabel } from '../../shared/utils/wam-plugin';

/** Compteur global : chaque objet dessiné a ses propres identifiants SVG (dégradés, motifs, découpes). */
let nextId = 0;

/**
 * Dessin 2D d'un objet WAM, non interactif : utilisé sur la table de la page Studio,
 * où plusieurs objets sont affichés en même temps.
 */
@Component({
  selector: 'app-wam-pad',
  imports: [NgStyle],
  templateUrl: './wam-pad.html',
  styleUrl: './wam-pad.css',
})
export class WamPadComponent {
  readonly preset = input.required<WamPreset>();
  readonly uid = `wam-pad-${nextId++}`;

  readonly safeColor = safeColor;
  readonly valueText = valueText;

  padPath(descriptor: WamDescriptor): string {
    return shapePath(descriptor.shape, descriptor.modifier, descriptor.modifier_strength);
  }

  isImageUrl(value: string | undefined): boolean {
    return !!value && /^https?:\/\//i.test(value);
  }

  controlLabel(control: WamControl): string {
    return parameterLabel({ id: valueText(control.values, 'Target') });
  }

  controlStyle(control: WamControl): Record<string, string> {
    return {
      left: `${control.x * 100}%`,
      top: `${control.y * 100}%`,
      width: `${control.width * 100}%`,
      height: `${control.height * 100}%`,
      '--base-color': safeColor(colorValue(control.values, 'Base Color', '#303638'), '#303638'),
      '--accent-color': safeColor(
        colorValue(control.values, 'Color', colorValue(control.values, 'Cursor Color', '#e4c64f')),
        '#e4c64f',
      ),
      '--low-color': safeColor(colorValue(control.values, 'Low Color', '#303638'), '#303638'),
      '--high-color': safeColor(colorValue(control.values, 'High Color', '#e4c64f'), '#e4c64f'),
      '--shape-top': safeColor(colorValue(control.values, 'Shape/Top Color', '#aaaaaa'), '#aaaaaa'),
      '--shape-bottom': safeColor(colorValue(control.values, 'Shape/Bottom Color', '#888888'), '#888888'),
      '--shape-outline': safeColor(colorValue(control.values, 'Shape/Outline Color', '#222222'), '#222222'),
    };
  }

  shapeForControl(control: WamControl, prefix = 'Shape/'): string {
    return shapePath(
      valueText(control.values, `${prefix}Shape`, 'circle'),
      valueText(control.values, `${prefix}Modifier`, 'normal'),
      Number(control.values[`${prefix}Modifier Strength`] ?? 0.25),
    );
  }

  outlineWidth(control: WamControl): number {
    const width = control.values['Shape/Outline Width'];
    return typeof width === 'number' && Number.isFinite(width) ? Math.max(0, width * 18) : 0;
  }
}
