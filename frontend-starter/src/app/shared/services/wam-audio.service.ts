import { DOCUMENT, inject, Injectable } from '@angular/core';
import { initializeWamHost } from '@webaudiomodules/sdk';
import { WamInstance } from '../models/wam-plugin.model';

interface WamConstructor {
  createInstance(groupId: string, audioContext: BaseAudioContext): Promise<unknown>;
}

function isWamConstructor(value: unknown): value is WamConstructor {
  return typeof value === 'function' && 'createInstance' in value && typeof value.createInstance === 'function';
}

function isWamInstance(value: unknown): value is WamInstance {
  return typeof value === 'object' && value !== null && 'audioNode' in value && value.audioNode instanceof AudioNode;
}

/**
 * Hôte Web Audio Modules : un seul AudioContext pour toute l'application,
 * initialisé au premier clic (les navigateurs bloquent le son avant).
 */
@Injectable({ providedIn: 'root' })
export class WamAudioService {
  private context?: AudioContext;
  private hostGroupId?: Promise<string>;

  private readonly document = inject(DOCUMENT);

  /** Crée ou réveille le contexte audio. À appeler depuis un clic de l'utilisateur. */
  async audioContext(): Promise<AudioContext> {
    if (!this.context) {
      this.context = new AudioContext();
      this.wakeOnGestures();
    }
    // « suspended » (Chrome, Firefox) ou « interrupted » (Safari : onglet changé, autre son…).
    if ((this.context.state as string) !== 'running') await this.context.resume();
    return this.context;
  }

  /**
   * Safari met le son en pause tout seul (état « interrupted » : autre onglet qui joue,
   * fenêtre cachée…) et ne le relance que pendant un geste. On écoute donc tous les gestes
   * de la page (clic, touche, ▶ d'un lecteur) pour relancer le son partout : catalogue et studio.
   */
  private wakeOnGestures(): void {
    const wake = (): void => {
      const context = this.context;
      if (context && (context.state as string) !== 'running' && context.state !== 'closed') {
        void context.resume().catch(() => undefined);
      }
    };
    // Phase de capture : « play » ne remonte pas jusqu'au document, et un stopPropagation ne nous coupe pas.
    for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'play']) {
      this.document.addEventListener(type, wake, { capture: true, passive: true });
    }
  }

  /** Télécharge le module du plugin depuis `url` et crée une instance prête à brancher. */
  async createInstance(url: string): Promise<WamInstance> {
    if (!/^https:\/\//i.test(url)) {
      throw new Error('L’adresse du plugin doit être en HTTPS.');
    }

    const context = await this.audioContext();
    this.hostGroupId ??= initializeWamHost(context).then(([groupId]) => groupId);
    let groupId: string;
    try {
      groupId = await this.hostGroupId;
    } catch (error) {
      this.hostGroupId = undefined;
      throw error;
    }

    console.debug('[WamAudio] Chargement du plugin', url);
    let module: unknown;
    try {
      module = await import(/* @vite-ignore */ url);
    } catch (error) {
      console.error('[WamAudio] Module introuvable', url, error);
      throw new Error('Le plugin est introuvable ou son site ne répond pas.');
    }

    const plugin = typeof module === 'object' && module !== null && 'default' in module ? module.default : undefined;
    if (!isWamConstructor(plugin)) {
      throw new Error('Ce fichier n’est pas un plugin Web Audio Module compatible.');
    }

    const instance = await plugin.createInstance(groupId, context);
    if (!isWamInstance(instance)) {
      throw new Error('Le plugin n’a pas fourni de nœud audio.');
    }
    return instance;
  }
}
