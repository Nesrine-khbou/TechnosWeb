import { describe, expect, it } from 'vitest';
import { extractApiErrorMessage } from './auth-error';

describe('extractApiErrorMessage', () => {
  it('returns the API message when one is provided', () => {
    const error = { error: { message: 'Identifiants incorrects' } };

    expect(extractApiErrorMessage(error, 'Erreur d’authentification')).toBe(
      'Identifiants incorrects',
    );
  });

  it('uses a fallback when no message is available', () => {
    expect(extractApiErrorMessage({ status: 500 }, 'Erreur d’authentification')).toBe(
      'Erreur d’authentification',
    );
  });
});
