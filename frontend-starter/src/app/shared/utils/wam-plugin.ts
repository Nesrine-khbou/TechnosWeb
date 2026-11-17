import { WamDescriptor } from '../models/wam-catalogue.model';
import { WamParameterInfo, WamPluginKind } from '../models/wam-plugin.model';

/** Une prise INPUT = effet (reçoit du son) ; une prise MIDI IN = instrument (reçoit des notes). */
export function pluginKind(descriptor: WamDescriptor): WamPluginKind {
  const controls = descriptor.controls.map((control) => control.control);
  if (controls.includes('input_control')) return 'effect';
  if (controls.includes('midi_input_control')) return 'instrument';
  return 'other';
}

/** Identifiants des réglages reliés aux boutons dessinés sur l'objet, sans doublon. */
export function controlTargets(descriptor: WamDescriptor): string[] {
  const targets = descriptor.controls
    .map((control) => control.values['Target'])
    .filter((target): target is string => typeof target === 'string' && target.trim() !== '');
  return [...new Set(targets)];
}

/** Réglages à afficher : ceux de l'objet s'ils existent dans le plugin, sinon tous. */
export function visibleParameters(
  infos: Record<string, WamParameterInfo>,
  targets: string[],
): WamParameterInfo[] {
  const matched = targets.map((id) => infos[id]).filter((info): info is WamParameterInfo => !!info);
  return matched.length > 0 ? matched : Object.values(infos);
}

/**
 * Nom lisible d'un réglage. Beaucoup de plugins mettent un chemin comme libellé :
 * on garde la dernière partie (« /BigMuff/Drive » → « Drive »).
 */
export function parameterLabel(info: WamParameterInfo): string {
  const name = info.label?.trim() || info.id;
  return name.split('/').filter(Boolean).pop() ?? name;
}

export function parameterMin(info: WamParameterInfo): number {
  return info.minValue ?? 0;
}

export function parameterMax(info: WamParameterInfo): number {
  if (info.type === 'choice' && info.choices?.length) return info.choices.length - 1;
  return info.maxValue ?? 1;
}

/** Pas du curseur : entier pour int/choice/boolean, 1/100 de l'intervalle sinon. */
export function parameterStep(info: WamParameterInfo): number {
  if (info.type === 'int' || info.type === 'choice' || info.type === 'boolean') return 1;
  const range = parameterMax(info) - parameterMin(info);
  return range > 0 ? range / 100 : 0.01;
}

/** Position du bouton entre 0 (minimum) et 1 (maximum) pour une valeur réelle du plugin. */
export function toNormalized(info: WamParameterInfo, value: number): number {
  const min = parameterMin(info);
  const range = parameterMax(info) - min;
  if (range <= 0) return 0;
  return Math.min(1, Math.max(0, (value - min) / range));
}

/** Valeur réelle du plugin pour une position de bouton entre 0 et 1 (arrondie pour int/choice/boolean). */
export function fromNormalized(info: WamParameterInfo, normalized: number): number {
  const min = parameterMin(info);
  const value = min + Math.min(1, Math.max(0, normalized)) * (parameterMax(info) - min);
  return parameterStep(info) === 1 ? Math.round(value) : value;
}

/** Pixels de glissement vertical pour parcourir tout le bouton (comme un vrai potentiomètre). */
export const DRAG_FULL_RANGE_PX = 160;

/** Nouvelle position après un glissement : vers le haut (`deltaUp` > 0) augmente. */
export function dragNormalized(start: number, deltaUp: number): number {
  return Math.min(1, Math.max(0, start + deltaUp / DRAG_FULL_RANGE_PX));
}

/** Angle d'un bouton rotatif en degrés : de −135° (minimum) à +135° (maximum). */
export function knobAngle(normalized: number): number {
  return normalized * 270 - 135;
}

/** Texte affiché à côté du curseur (libellé du choix ou nombre arrondi + unité). */
export function formatParameter(info: WamParameterInfo, value: number): string {
  if (info.type === 'choice' && info.choices?.[value] !== undefined) return info.choices[value];
  if (info.type === 'boolean') return value >= 0.5 ? 'activé' : 'désactivé';
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return info.units ? `${rounded} ${info.units}` : rounded;
}

/** Nom de domaine affiché pour indiquer d'où vient le code du plugin. */
export function pluginHost(url: string | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
