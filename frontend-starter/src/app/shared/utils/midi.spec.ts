import { describe, expect, it } from 'vitest';
import { buildKeys, noteForCode, noteName, noteOffBytes, noteOnBytes, shiftOctave } from './midi';

describe('midi', () => {
  it('nomme les notes en français avec l’octave', () => {
    expect(noteName(60)).toBe('Do4');
    expect(noteName(69)).toBe('La4');
    expect(noteName(61)).toBe('Do#4');
  });

  it('construit les touches blanches et noires et les relie au clavier d’ordinateur', () => {
    const keys = buildKeys(60, 13);
    expect(keys).toHaveLength(13);
    expect(keys[0]).toEqual({ note: 60, name: 'Do4', black: false, computerCode: 'KeyA' });
    expect(keys[1].black).toBe(true);
    expect(keys[12].note).toBe(72);
  });

  it('traduit une touche physique en note selon l’octave', () => {
    expect(noteForCode('KeyA', 48)).toBe(48);
    expect(noteForCode('KeyK', 48)).toBe(60);
    expect(noteForCode('KeyZ', 48)).toBeNull();
  });

  it('change d’octave sans sortir des limites', () => {
    expect(shiftOctave(60, 1)).toBe(72);
    expect(shiftOctave(24, -1)).toBe(24);
    expect(shiftOctave(96, 1)).toBe(96);
  });

  it('produit des messages MIDI note on / note off valides', () => {
    expect(noteOnBytes(60)).toEqual([0x90, 60, 100]);
    expect(noteOnBytes(60, 300)).toEqual([0x90, 60, 127]);
    expect(noteOffBytes(60)).toEqual([0x80, 60, 0]);
  });
});
