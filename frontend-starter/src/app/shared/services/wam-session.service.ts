import { computed, Injectable, signal } from '@angular/core';
import { WamDescriptor } from '../models/wam-catalogue.model';
import { ParameterState, WamNode } from '../models/wam-plugin.model';
import { controlTargets, fromNormalized, parameterMin, toNormalized, visibleParameters } from '../utils/wam-plugin';
import { WamControlHost } from './wam-control-host';

/**
 * Réglages du plugin actuellement actif, partagés entre les curseurs du studio,
 * les boutons de l'objet en 2D et la scène 3D : tous lisent et modifient
 * les mêmes valeurs, donc restent synchronisés.
 *
 * Fourni par la page catalogue (une session par page, pas globale).
 */
@Injectable()
export class WamSessionService extends WamControlHost {
  private node?: WamNode;

  readonly parameters = signal<ParameterState[]>([]);
  /**
   * Vrai tant qu'un bouton de l'objet (2D ou 3D) est maintenu enfoncé. Le studio s'en sert
   * pour produire du son : chargement du plugin, lecture de la piste ou note tenue.
   */
  readonly held = signal(false);
  /** Position (0 → 1) de chaque réglage, indexée par son identifiant (= « Target » d'un bouton). */
  readonly positions = computed(
    () => new Map(this.parameters().map(({ info, value }) => [info.id, toNormalized(info, value)])),
  );

  /** Relie le plugin et lit ses réglages (ceux des boutons de l'objet en priorité). */
  async attach(node: WamNode, descriptor: WamDescriptor): Promise<void> {
    this.node = node;
    const infos = await node.getParameterInfo();
    const shown = visibleParameters(infos, controlTargets(descriptor));
    const values = await node.getParameterValues(false, ...shown.map((info) => info.id));
    if (this.node !== node) return;
    this.parameters.set(
      shown.map((info) => ({ info, value: values[info.id]?.value ?? info.defaultValue ?? parameterMin(info) })),
    );
  }

  detach(): void {
    this.node = undefined;
    this.parameters.set([]);
  }

  /** Un bouton de l'objet vient d'être touché. */
  press(): void {
    this.held.set(true);
  }

  /** Le bouton touché a été relâché. */
  release(): void {
    this.held.set(false);
  }

  /** Position actuelle d'un bouton, ou `null` s'il n'est relié à aucun réglage du plugin actif. */
  position(id: string): number | null {
    return this.positions().get(id) ?? null;
  }

  set(id: string, value: number): void {
    const node = this.node;
    if (!node) return;
    this.parameters.update((list) => list.map((item) => (item.info.id === id ? { ...item, value } : item)));
    void node.setParameterValues({ [id]: { id, value, normalized: false } }).catch((error: unknown) => {
      console.error('[WamSession] Réglage refusé', id, error);
    });
  }

  /** Modifie un réglage à partir d'une position de bouton entre 0 et 1. */
  setPosition(id: string, position: number): void {
    const state = this.parameters().find((item) => item.info.id === id);
    if (state) this.set(id, fromNormalized(state.info, position));
  }

  reset(): void {
    for (const { info } of this.parameters()) {
      if (info.defaultValue !== undefined) this.set(info.id, info.defaultValue);
    }
  }
}
