import { Signal } from '@angular/core';
import { ParameterState } from '../models/wam-plugin.model';

/**
 * Ce dont un bouton touchable (`appWamControl`) a besoin pour régler un plugin :
 * - catalogue : `WamSessionService` (le plugin de l'objet affiché) ;
 * - studio : un hôte par objet posé sur la table (voir `StudioPageComponent.controlHost`).
 */
export abstract class WamControlHost {
  /** Réglages du plugin, avec leur valeur actuelle. */
  abstract readonly parameters: Signal<ParameterState[]>;
  /** Position (0 → 1) de chaque réglage, par identifiant (= « Target » d'un bouton). */
  abstract readonly positions: Signal<ReadonlyMap<string, number>>;
  abstract setPosition(id: string, position: number): void;
  /** Un bouton vient d'être touché / relâché (pour produire le son). */
  abstract press(): void;
  abstract release(): void;
}
