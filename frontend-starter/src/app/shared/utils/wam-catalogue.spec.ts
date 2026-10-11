import { describe, expect, it } from 'vitest';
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
});
