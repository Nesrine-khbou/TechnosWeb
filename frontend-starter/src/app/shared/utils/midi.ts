/** Touche du petit clavier de piano affiché à l'écran. */
export interface PianoKey {
  note: number;
  name: string;
  black: boolean;
  /** Code physique de la touche d'ordinateur associée (ex. « KeyA »), si elle existe. */
  computerCode?: string;
}

const NOTE_NAMES = ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const BLACK_NOTES = new Set([1, 3, 6, 8, 10]);

/**
 * Codes physiques (indépendants de la disposition AZERTY/QWERTY) joués comme un piano :
 * rangée du milieu = touches blanches, rangée du haut = touches noires.
 */
export const COMPUTER_KEY_CODES = [
  'KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK',
  'KeyO', 'KeyL', 'KeyP', 'Semicolon',
];

export const MIN_BASE_NOTE = 24; // Do1
export const MAX_BASE_NOTE = 96; // Do7

/** Nom français d'une note MIDI : 60 → « Do4 ». */
export function noteName(note: number): string {
  return `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}

/** Construit `count` touches à partir de `baseNote`, en reliant les premières au clavier d'ordinateur. */
export function buildKeys(baseNote: number, count: number): PianoKey[] {
  return Array.from({ length: count }, (_, index) => {
    const note = baseNote + index;
    return {
      note,
      name: noteName(note),
      black: BLACK_NOTES.has(note % 12),
      computerCode: COMPUTER_KEY_CODES[index],
    };
  });
}

/** Note jouée par une touche d'ordinateur, ou `null` si la touche ne fait pas partie du piano. */
export function noteForCode(code: string, baseNote: number): number | null {
  const index = COMPUTER_KEY_CODES.indexOf(code);
  return index === -1 ? null : baseNote + index;
}

/** Décale le clavier d'une octave en restant dans les limites. */
export function shiftOctave(baseNote: number, direction: 1 | -1): number {
  return Math.min(MAX_BASE_NOTE, Math.max(MIN_BASE_NOTE, baseNote + direction * 12));
}

/** Message MIDI « note on » (canal 1) : statut 0x90, note, vélocité. */
export function noteOnBytes(note: number, velocity = 100): number[] {
  return [0x90, note, Math.min(127, Math.max(1, Math.round(velocity)))];
}

/** Message MIDI « note off » (canal 1) : statut 0x80, note, vélocité 0. */
export function noteOffBytes(note: number): number[] {
  return [0x80, note, 0];
}
