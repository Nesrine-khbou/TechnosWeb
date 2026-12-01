import { describe, expect, it } from 'vitest';
import { WamDescriptor } from '../models/wam-catalogue.model';
import {
  controlTargets,
  dragNormalized,
  formatParameter,
  fromNormalized,
  knobAngle,
  toNormalized,
  parameterLabel,
  parameterMax,
  parameterStep,
  pluginHost,
  pluginKind,
  visibleParameters,
} from './wam-plugin';

function descriptor(controls: { control: string; target?: string }[]): WamDescriptor {
  return {
    controls: controls.map(({ control, target }) => ({
      x: 0, y: 0, width: 0.1, height: 0.1, control,
      values: target ? { Target: target } : {},
    })),
  };
}

describe('wam-plugin', () => {
  it('reconnaît un effet, un instrument ou un autre objet d’après ses prises', () => {
    expect(pluginKind(descriptor([{ control: 'input_control' }, { control: 'output_control' }]))).toBe('effect');
    expect(pluginKind(descriptor([{ control: 'midi_input_control' }, { control: 'output_control' }]))).toBe('instrument');
    expect(
      pluginKind(descriptor([{ control: 'midi_input_control' }, { control: 'input_control' }])),
    ).toBe('instrument');
    expect(pluginKind(descriptor([{ control: 'midi_output_control' }]))).toBe('other');
  });

  it('liste les réglages ciblés par les boutons, sans doublon', () => {
    const big = descriptor([
      { control: 'cursor_control', target: '/BigMuff/Drive' },
      { control: 'color_control', target: '/BigMuff/Drive' },
      { control: 'cursor_control', target: '/BigMuff/Tone' },
      { control: 'text' },
    ]);
    expect(controlTargets(big)).toEqual(['/BigMuff/Drive', '/BigMuff/Tone']);
  });

  it('affiche les réglages de l’objet, ou tous les réglages si aucun ne correspond', () => {
    const infos = { a: { id: 'a' }, b: { id: 'b' } };
    expect(visibleParameters(infos, ['b', 'inconnu']).map((info) => info.id)).toEqual(['b']);
    expect(visibleParameters(infos, ['inconnu']).map((info) => info.id)).toEqual(['a', 'b']);
  });

  it('calcule le pas et le maximum selon le type de réglage', () => {
    expect(parameterStep({ id: 'g', type: 'float', minValue: 0, maxValue: 2 })).toBe(0.02);
    expect(parameterStep({ id: 'n', type: 'int', minValue: 0, maxValue: 10 })).toBe(1);
    expect(parameterMax({ id: 'w', type: 'choice', choices: ['sin', 'saw', 'square'] })).toBe(2);
  });

  it('donne un nom lisible aux réglages', () => {
    expect(parameterLabel({ id: '/BigMuff/Drive' })).toBe('Drive');
    expect(parameterLabel({ id: 'mixerSaw' })).toBe('mixerSaw');
    expect(parameterLabel({ id: '/kbverb/feedback', label: 'Feedback' })).toBe('Feedback');
    expect(parameterLabel({ id: '/BigMuff/Tone', label: '/BigMuff/Tone' })).toBe('Tone');
  });

  it('formate la valeur affichée', () => {
    expect(formatParameter({ id: 'w', type: 'choice', choices: ['sin', 'saw'] }, 1)).toBe('saw');
    expect(formatParameter({ id: 'b', type: 'boolean' }, 1)).toBe('activé');
    expect(formatParameter({ id: 't', type: 'float', units: 'ms' }, 0.256)).toBe('0.26 ms');
  });

  it('convertit une valeur du plugin en position de bouton et inversement', () => {
    const drive = { id: 'drive', type: 'float' as const, minValue: -3, maxValue: 3 };
    expect(toNormalized(drive, 0)).toBe(0.5);
    expect(toNormalized(drive, 10)).toBe(1);
    expect(fromNormalized(drive, 0.25)).toBe(-1.5);
    const wave = { id: 'wave', type: 'choice' as const, choices: ['sin', 'saw', 'square'] };
    expect(fromNormalized(wave, 0.7)).toBe(1);
  });

  it('suit le glissement vertical et l’angle du bouton', () => {
    expect(dragNormalized(0.5, 80)).toBe(1);
    expect(dragNormalized(0.5, -40)).toBe(0.25);
    expect(dragNormalized(0.9, 500)).toBe(1);
    expect(knobAngle(0)).toBe(-135);
    expect(knobAngle(0.5)).toBe(0);
    expect(knobAngle(1)).toBe(135);
  });

  it('extrait le domaine d’origine du plugin', () => {
    expect(pluginHost('https://www.webaudiomodules.com/community/plugins/wimmics/BigMuff/index.js'))
      .toBe('www.webaudiomodules.com');
    expect(pluginHost('pas une url')).toBe('');
  });
});
