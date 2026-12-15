import { describe, expect, it } from 'vitest';
import { resolveApiUrl } from './api-url';

describe('resolveApiUrl', () => {
  it('keeps the relative API path when no backend URL is configured', () => {
    expect(resolveApiUrl('/api/catalogue', '')).toBe('/api/catalogue');
  });

  it('prefixes API paths with the configured backend URL', () => {
    expect(resolveApiUrl('/api/catalogue', 'https://api.example.com')).toBe(
      'https://api.example.com/api/catalogue',
    );
  });

  it('removes trailing slashes from the backend URL', () => {
    expect(resolveApiUrl('/api/catalogue', 'https://api.example.com/')).toBe(
      'https://api.example.com/api/catalogue',
    );
  });

  it('does not rewrite non-API URLs', () => {
    expect(resolveApiUrl('https://wam.example.com/plugin.js', 'https://api.example.com')).toBe(
      'https://wam.example.com/plugin.js',
    );
  });
});
