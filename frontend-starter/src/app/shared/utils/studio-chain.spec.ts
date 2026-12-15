import { describe, expect, it } from 'vitest';
import { Box, cablePath, chainCables, OUTPUT_JACK, signalChain, TRACK_JACK } from './studio-chain';

describe('studio-chain', () => {
  it('range les effets de gauche à droite et met les instruments en sources', () => {
    const chain = signalChain([
      { id: 'reverb', kind: 'effect', centerX: 900 },
      { id: 'synth', kind: 'instrument', centerX: 1200 },
      { id: 'muff', kind: 'effect', centerX: 300 },
      { id: 'delay', kind: 'effect', centerX: 600 },
    ]);
    expect(chain).toEqual({ sources: ['synth'], effects: ['muff', 'delay', 'reverb'] });
  });

  it('dessine un câble courbe entre deux points', () => {
    expect(cablePath(0, 100, 400, 100)).toBe('M0 100 C200 140, 200 140, 400 100');
  });

  it('relie piste et instruments au premier effet, puis les effets jusqu’à la sortie', () => {
    const boxes = new Map<string, Box>([
      ['muff', { x: 100, y: 100, width: 200, height: 200 }],
      ['delay', { x: 500, y: 100, width: 200, height: 100 }],
      ['synth', { x: 900, y: 600, width: 300, height: 200 }],
    ]);
    const cables = chainCables({ sources: ['synth'], effects: ['muff', 'delay'] }, boxes);
    expect(cables.map((cable) => cable.key)).toEqual(['track', 'source-synth', 'effect-muff', 'effect-delay']);
    expect(cables[0].d.startsWith(`M${TRACK_JACK.x} ${TRACK_JACK.y}`)).toBe(true);
    expect(cables[0].d.endsWith('100 200')).toBe(true); // entrée gauche du Big Muff
    expect(cables[3].d.endsWith(`${OUTPUT_JACK.x} ${OUTPUT_JACK.y}`)).toBe(true);
  });

  it('sans effet, les sources vont directement à la sortie', () => {
    const boxes = new Map<string, Box>([['synth', { x: 0, y: 0, width: 100, height: 100 }]]);
    const cables = chainCables({ sources: ['synth'], effects: [] }, boxes);
    expect(cables.every((cable) => cable.d.endsWith(`${OUTPUT_JACK.x} ${OUTPUT_JACK.y}`))).toBe(true);
  });
});
