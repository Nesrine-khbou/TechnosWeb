import { describe, expect, it } from 'vitest';
import { passwordStrength } from './password-strength';

describe('passwordStrength', () => {
  it('returns nothing for an empty password', () => {
    expect(passwordStrength('').level).toBe(0);
  });

  it('flags passwords shorter than 8 characters', () => {
    expect(passwordStrength('Ab1!').label).toContain('Trop court');
  });

  it('rates a long lowercase-only password as weak', () => {
    expect(passwordStrength('abcdefgh').label).toBe('Faible');
  });

  it('rates mixed case + digit as medium', () => {
    expect(passwordStrength('Abcdefg1').label).toBe('Moyen');
  });

  it('rates mixed case + digit + symbol as strong', () => {
    expect(passwordStrength('Demo1234!').label).toBe('Fort');
  });
});
