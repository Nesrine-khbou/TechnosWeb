/** 0 = vide, 1 = faible (ou trop court), 2 = moyen, 3 = fort. */
export type StrengthLevel = 0 | 1 | 2 | 3;

export interface PasswordStrength {
  level: StrengthLevel;
  label: string;
}

/**
 * Évalue la force d'un mot de passe (indication visuelle uniquement).
 * Seule la règle des 8 caractères minimum est imposée, comme dans le backend.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { level: 0, label: '' };
  if (password.length < 8) return { level: 1, label: 'Trop court (8 caractères minimum)' };

  let score = 0;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return { level: 1, label: 'Faible' };
  if (score === 2) return { level: 2, label: 'Moyen' };
  return { level: 3, label: 'Fort' };
}
