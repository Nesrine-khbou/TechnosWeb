import { describe, expect, it } from 'vitest';
import { formatLabel, formatSize, MAX_AUDIO_SIZE, validateAudioFile } from './audio-file';

function fakeFile(type: string, size: number): File {
  const file = new File(['x'], 'song', { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('validateAudioFile', () => {
  it('requires a file', () => {
    expect(validateAudioFile(undefined)).toBe('Choisissez un fichier audio.');
  });

  it('accepts a small MP3', () => {
    expect(validateAudioFile(fakeFile('audio/mpeg', 1000))).toBeNull();
  });

  it('rejects a non-audio format', () => {
    expect(validateAudioFile(fakeFile('image/png', 1000))).toContain('Format non accepté');
  });

  it('rejects a file larger than 25 Mo', () => {
    expect(validateAudioFile(fakeFile('audio/wav', MAX_AUDIO_SIZE + 1))).toContain('trop volumineux');
  });
});

describe('formatters', () => {
  it('formats sizes and MIME types', () => {
    expect(formatSize(2048)).toBe('2 Ko');
    expect(formatSize(3.5 * 1024 * 1024)).toBe('3,5 Mo');
    expect(formatLabel('audio/x-m4a')).toBe('M4A');
  });
});
