/**
 * Sous-ensemble de l'API Web Audio Modules 2 utilisé par le studio sonore.
 * Les plugins sont chargés depuis des sites externes : on ne décrit que ce
 * dont l'application a besoin.
 */

/** Description d'un réglage du plugin (ex. « Drive » du Big Muff). */
export interface WamParameterInfo {
  id: string;
  label?: string;
  type?: 'float' | 'int' | 'boolean' | 'choice';
  defaultValue?: number;
  minValue?: number;
  maxValue?: number;
  choices?: string[];
  units?: string;
}

/** Réglage affiché avec sa valeur actuelle (dans l'unité du plugin). */
export interface ParameterState {
  info: WamParameterInfo;
  value: number;
}

export interface WamParameterData {
  id: string;
  value: number;
  normalized: boolean;
}

/** Événement MIDI envoyé au plugin (note enfoncée ou relâchée). */
export interface WamMidiEvent {
  type: 'wam-midi';
  time: number;
  data: { bytes: number[] };
}

/** Nœud Web Audio du plugin : il se branche comme un nœud classique. */
export interface WamNode extends AudioNode {
  getParameterInfo(...ids: string[]): Promise<Record<string, WamParameterInfo>>;
  getParameterValues(normalized?: boolean, ...ids: string[]): Promise<Record<string, WamParameterData>>;
  setParameterValues(values: Record<string, WamParameterData>): Promise<void>;
  scheduleEvents(...events: WamMidiEvent[]): void;
  destroy?(): void;
}

export interface WamInstance {
  audioNode: WamNode;
}

/** Famille de l'objet, déduite des prises dessinées sur le préréglage. */
export type WamPluginKind = 'effect' | 'instrument' | 'other';
