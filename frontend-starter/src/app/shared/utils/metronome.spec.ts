import { describe, expect, it } from 'vitest';
import { beatDuration, clampBpm, DEFAULT_BPM, isAccent, MAX_BPM, MIN_BPM, recentTaps, tapTempo } from './metronome';

describe('clampBpm', () => {
  it('arrondit et borne le tempo', () => {
    expect(clampBpm(90.4)).toBe(90);
    expect(clampBpm(10)).toBe(MIN_BPM);
    expect(clampBpm(500)).toBe(MAX_BPM);
    expect(clampBpm(Number.NaN)).toBe(DEFAULT_BPM);
  });
});

describe('beatDuration', () => {
  it('donne la durée d’un temps en secondes', () => {
    expect(beatDuration(60)).toBe(1);
    expect(beatDuration(120)).toBe(0.5);
    expect(beatDuration(90)).toBeCloseTo(0.6667, 4);
  });
});

describe('isAccent', () => {
  it('accentue le premier temps de chaque mesure', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((beat) => isAccent(beat, 4))).toEqual([true, false, false, false, true, false, false, false]);
    expect([0, 1, 2, 3].map((beat) => isAccent(beat, 3))).toEqual([true, false, false, true]);
  });
});

describe('tapTempo', () => {
  it('attend au moins deux tapes', () => {
    expect(tapTempo([])).toBeNull();
    expect(tapTempo([1000])).toBeNull();
  });

  it('calcule le tempo à partir de l’écart moyen', () => {
    expect(tapTempo([0, 500, 1000, 1500])).toBe(120);
    expect(tapTempo([0, 1000])).toBe(60);
    // Tapes un peu irrégulières : la moyenne lisse (≈ 100 BPM).
    expect(tapTempo([0, 590, 1210, 1800])).toBe(100);
  });

  it('recommence après une longue pause', () => {
    expect(tapTempo([0, 1000, 5000, 5500])).toBe(120);
    expect(tapTempo([0, 1000, 5000])).toBeNull();
  });
});

describe('recentTaps', () => {
  it('repart de zéro après une pause et garde 8 tapes au plus', () => {
    expect(recentTaps([0, 500], 3000)).toEqual([3000]);
    expect(recentTaps([0, 500], 1000)).toEqual([0, 500, 1000]);
    const many = [0, 100, 200, 300, 400, 500, 600, 700, 800];
    expect(recentTaps(many, 900)).toHaveLength(8);
  });
});
