import { describe, expect, it } from 'vitest';
import { PRO54_DESCRIPTOR } from '../data/pro54-preset';
import { parseWamCatalogue } from '../models/wam-catalogue.model';

describe('parseWamCatalogue', () => {
  it('uses each top-level property name as the preset title and preserves control values', () => {
    const presets = parseWamCatalogue({
      'Example WAM': {
        aspect_ratio: 1,
        controls: [{ x: 0.1, y: 0.2, width: 0.3, height: 0.4, control: 'cursor_control', values: { 'Base Color': '#222222' } }],
      },
    });

    expect(presets).toHaveLength(1);
    expect(presets[0].title).toBe('Example WAM');
    expect(presets[0].descriptor.controls[0].values['Base Color']).toBe('#222222');
  });

  it('rejects malformed descriptors instead of silently hiding the problem', () => {
    expect(() => parseWamCatalogue({ Broken: { controls: [{ control: 'cursor_control' }] } })).toThrow(
      'Le contrôle 1 de « Broken » ne contient pas de données valides.',
    );
  });

  it('keeps the Pro54 scene graph and keyboard extension when parsing its preset', () => {
    const [pro54] = parseWamCatalogue({ Pro54: PRO54_DESCRIPTOR });

    expect(pro54.title).toBe('Pro54');
    expect(pro54.descriptor.wam_url).toBe('https://wam-4tt.pages.dev/Pro54/index.js');
    expect(pro54.descriptor.scene?.nodes.some((node) => node.id === 'Keyboard_FrontLip')).toBe(true);
    expect(pro54.descriptor.scene?.vendor_extension?.keyboard?.range).toEqual([36, 84]);
    expect(pro54.descriptor.controls.some((control) => control.control === 'midi_input_control')).toBe(true);
  });

  it('rejects malformed Pro54 scene nodes', () => {
    expect(() =>
      parseWamCatalogue({
        Broken: {
          controls: [],
          scene: {
            schema_version: 1,
            coordinate_system: 'test',
            transform_convention: 'test',
            nodes: [{ id: 'bad-node' }],
          },
        },
      }),
    ).toThrow('Le nœud 1 de la scène « Broken » ne contient pas de données valides.');
  });
});
