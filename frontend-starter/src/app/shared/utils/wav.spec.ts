import { describe, expect, it } from 'vitest';
import { encodeWav, formatDuration, joinChunks, MAX_RECORDING_SECONDS, maxRecordingSeconds, toInt16, wavSize } from './wav';

const text = (view: DataView, offset: number, length: number) =>
  String.fromCharCode(...Array.from({ length }, (_, i) => view.getUint8(offset + i)));

describe('wav', () => {
  it('écrit un en-tête WAV PCM 16 bits stéréo valide', () => {
    const buffer = encodeWav([new Float32Array([0, 0.5]), new Float32Array([0, -0.5])], 48000);
    const view = new DataView(buffer);
    expect(buffer.byteLength).toBe(44 + 2 * 2 * 2);
    expect(text(view, 0, 4)).toBe('RIFF');
    expect(text(view, 8, 4)).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(2); // canaux
    expect(view.getUint32(24, true)).toBe(48000); // fréquence
    expect(view.getUint16(34, true)).toBe(16); // bits
    expect(view.getUint32(40, true)).toBe(8); // octets de données
  });

  it('entrelace les canaux gauche/droite', () => {
    const view = new DataView(encodeWav([new Float32Array([1]), new Float32Array([-1])], 44100));
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
  });

  it('écrête les échantillons hors limites et ignore les valeurs invalides', () => {
    expect(toInt16(2)).toBe(32767);
    expect(toInt16(-3)).toBe(-32768);
    expect(toInt16(Number.NaN)).toBe(0);
  });

  it('assemble les morceaux reçus pendant l’enregistrement', () => {
    const joined = joinChunks(
      [[new Float32Array([1, 2]), new Float32Array([3, 4])], [new Float32Array([5]), new Float32Array([6])]],
      2,
    );
    expect(Array.from(joined[0])).toEqual([1, 2, 5]);
    expect(Array.from(joined[1])).toEqual([3, 4, 6]);
    // Morceau mono : copié sur les deux canaux.
    expect(Array.from(joinChunks([[new Float32Array([7])]], 2)[1])).toEqual([7]);
  });

  it('limite la durée pour rester sous les 25 Mo du serveur', () => {
    expect(maxRecordingSeconds(48000, 2)).toBe(MAX_RECORDING_SECONDS);
    expect(maxRecordingSeconds(48000, 2, 1_000_000)).toBe(5);
    expect(wavSize(48000 * 120, 2)).toBeLessThan(25 * 1024 * 1024);
  });

  it('affiche une durée en minutes:secondes', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(75.9)).toBe('1:15');
  });
});
