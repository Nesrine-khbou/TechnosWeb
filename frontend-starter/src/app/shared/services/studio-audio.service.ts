import { inject, Injectable, signal } from '@angular/core';
import { WamDescriptor } from '../models/wam-catalogue.model';
import { ParameterState, WamInstance, WamPluginKind } from '../models/wam-plugin.model';
import { WamAudioService } from './wam-audio.service';
import { noteOffBytes, noteOnBytes } from '../utils/midi';
import { controlTargets, parameterMin, visibleParameters } from '../utils/wam-plugin';

/** Ce que la page Studio transmet au moteur pour chaque objet de la table. */
export interface StudioAudioEntry {
  id: string;
  kind: WamPluginKind;
  url?: string;
  descriptor: WamDescriptor;
  enabled: boolean;
}

/** État affiché d'un objet : chargement du plugin, réglages, on/off. */
export interface StudioUnitState {
  status: 'loading' | 'ready' | 'error';
  error: string;
  parameters: ParameterState[];
}

/**
 * Une « boîte » audio par objet :
 * - effet :      entrée ─┬─► plugin ─► wet ─┬─► sortie   (off : wet = 0, dry = 1 → son inchangé)
 *                        └────────► dry ────┘
 * - instrument : plugin ─► sortie (off : gain 0) ─► bus des sources
 */
interface AudioUnit {
  kind: WamPluginKind;
  instance?: WamInstance;
  input: GainNode;
  output: GainNode;
  wet: GainNode;
  dry: GainNode;
  enabled: boolean;
  destroyed: boolean;
}

const FADE = 0.03;

/**
 * Moteur audio de la table de studio. Graphe complet :
 *   lecteur + instruments ─► bus des sources ─► effet 1 ─► effet 2 ─► … ─► volume ─► haut-parleurs
 * Chaque effet traite le son déjà transformé par le précédent : les changements s'enchaînent.
 * Fourni par la page Studio (une instance par page).
 */
@Injectable()
export class StudioAudioService {
  private readonly wamAudio = inject(WamAudioService);

  readonly powered = signal(false);
  readonly powering = signal(false);
  readonly states = signal<Record<string, StudioUnitState>>({});
  /** Analyseur branché sur la sortie : pour le visualiseur. */
  readonly analyser = signal<AnalyserNode | null>(null);
  /** Vrai si le navigateur a mis le son en pause (Safari : « interrupted ») alors que le studio est allumé. */
  readonly paused = signal(false);

  private context?: AudioContext;
  private sourceBus?: GainNode;
  private master?: GainNode;
  private readonly units = new Map<string, AudioUnit>();
  private effectOrder: string[] = [];
  private volume = 0.8;
  /** Une balise <audio> ne peut être reliée qu'une fois au contexte : on garde sa source. */
  private readonly playerSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private player?: HTMLMediaElement;

  /** Allume le studio (à appeler depuis un clic : les navigateurs bloquent le son avant). */
  async powerOn(): Promise<void> {
    if (this.powered() || this.powering()) return;
    this.powering.set(true);
    try {
      const context = await this.wamAudio.audioContext();
      this.context = context;
      context.onstatechange = () => this.paused.set(this.powered() && (context.state as string) !== 'running');
      this.sourceBus = new GainNode(context);
      this.master = new GainNode(context, { gain: this.volume });
      const analyser = new AnalyserNode(context, { fftSize: 2048 });
      this.master.connect(context.destination);
      this.master.connect(analyser);
      this.analyser.set(analyser);
      if (this.player) this.connectPlayer(this.player);
      this.powered.set(true);
      this.paused.set((context.state as string) !== 'running');
      this.rewire();
    } finally {
      this.powering.set(false);
    }
  }

  /** Éteint le studio : libère tous les plugins. */
  powerOff(): void {
    for (const id of [...this.units.keys()]) this.destroyUnit(id);
    if (this.player) this.playerSources.get(this.player)?.disconnect();
    this.sourceBus?.disconnect();
    this.master?.disconnect();
    this.sourceBus = this.master = undefined;
    this.analyser.set(null);
    this.states.set({});
    this.powered.set(false);
    this.paused.set(false);
  }

  /**
   * Relance le son si le navigateur l'a mis en pause. À appeler depuis un geste
   * (clic, touche) : Safari n'autorise la reprise qu'à ce moment-là.
   */
  wake(): void {
    const context = this.context;
    if (!context || !this.powered() || (context.state as string) === 'running') return;
    void context.resume().then(
      () => this.paused.set((context.state as string) !== 'running'),
      (error: unknown) => console.error('[StudioAudio] Reprise du son refusée', error),
    );
  }

  /**
   * Met le graphe en accord avec la table : charge les nouveaux objets, retire les absents,
   * applique les on/off et l'ordre des effets (gauche → droite).
   */
  sync(entries: StudioAudioEntry[], effectOrder: string[]): void {
    if (!this.powered()) return;
    const ids = new Set(entries.map((entry) => entry.id));
    for (const id of [...this.units.keys()]) if (!ids.has(id)) this.destroyUnit(id);

    for (const entry of entries) {
      const unit = this.units.get(entry.id);
      if (!unit) this.createUnit(entry);
      else if (unit.enabled !== entry.enabled) this.setEnabled(entry.id, entry.enabled);
    }
    this.effectOrder = effectOrder;
    this.rewire();
  }

  setEnabled(id: string, enabled: boolean): void {
    this.wake();
    const unit = this.units.get(id);
    if (!unit) return;
    unit.enabled = enabled;
    this.applyEnabled(unit);
  }

  setParameter(id: string, parameterId: string, value: number): void {
    const node = this.units.get(id)?.instance?.audioNode;
    if (!node) return;
    this.updateState(id, (state) => ({
      ...state,
      parameters: state.parameters.map((item) => (item.info.id === parameterId ? { ...item, value } : item)),
    }));
    void node.setParameterValues({ [parameterId]: { id: parameterId, value, normalized: false } }).catch((error: unknown) => {
      console.error('[StudioAudio] Réglage refusé', parameterId, error);
    });
  }

  resetParameters(id: string): void {
    for (const { info } of this.states()[id]?.parameters ?? []) {
      if (info.defaultValue !== undefined) this.setParameter(id, info.id, info.defaultValue);
    }
  }

  /** Clavier : la note est jouée par tous les instruments allumés de la table. */
  noteOn(note: number): void {
    this.wake();
    this.sendMidi(noteOnBytes(note));
  }

  noteOff(note: number): void {
    this.sendMidi(noteOffBytes(note));
  }

  hasPlayableInstrument(): boolean {
    return [...this.units.values()].some((unit) => unit.kind !== 'effect' && unit.instance && unit.enabled);
  }

  /** Branche le lecteur de piste sur le bus des sources (entrée de la chaîne). */
  connectPlayer(element: HTMLMediaElement): void {
    if (this.player !== element) {
      // Appuyer sur ▶ est un geste : on en profite pour relancer le son si besoin.
      element.addEventListener('play', () => this.wake());
    }
    this.player = element;
    if (!this.context || !this.sourceBus) return;
    let source = this.playerSources.get(element);
    if (!source) {
      source = this.context.createMediaElementSource(element);
      this.playerSources.set(element, source);
    }
    source.disconnect();
    source.connect(this.sourceBus);
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.master && this.context) this.master.gain.setTargetAtTime(volume, this.context.currentTime, FADE);
  }

  private createUnit(entry: StudioAudioEntry): void {
    const context = this.context;
    if (!context || !this.sourceBus) return;
    const unit: AudioUnit = {
      kind: entry.kind,
      input: new GainNode(context),
      output: new GainNode(context, { gain: entry.kind === 'effect' || entry.enabled ? 1 : 0 }),
      // Tant que le plugin charge, un effet laisse passer le son tel quel.
      wet: new GainNode(context, { gain: 0 }),
      dry: new GainNode(context, { gain: 1 }),
      enabled: entry.enabled,
      destroyed: false,
    };
    if (entry.kind === 'effect') {
      unit.input.connect(unit.dry).connect(unit.output);
      unit.wet.connect(unit.output);
    } else {
      unit.output.connect(this.sourceBus);
    }
    this.units.set(entry.id, unit);
    this.updateState(entry.id, () => ({ status: 'loading', error: '', parameters: [] }));
    void this.loadPlugin(entry, unit);
  }

  private async loadPlugin(entry: StudioAudioEntry, unit: AudioUnit): Promise<void> {
    try {
      if (!entry.url) throw new Error('Cet objet ne fournit pas de plugin audio.');
      const instance = await this.wamAudio.createInstance(entry.url);
      if (unit.destroyed) {
        instance.audioNode.destroy?.();
        return;
      }
      unit.instance = instance;
      const node = instance.audioNode;
      if (unit.kind === 'effect') {
        unit.input.connect(node);
        node.connect(unit.wet);
      } else {
        node.connect(unit.output);
      }
      this.applyEnabled(unit);

      const infos = await node.getParameterInfo();
      const shown = visibleParameters(infos, controlTargets(entry.descriptor));
      const values = await node.getParameterValues(false, ...shown.map((info) => info.id));
      if (unit.destroyed) return;
      const parameters = shown.map((info) => ({
        info,
        value: values[info.id]?.value ?? info.defaultValue ?? parameterMin(info),
      }));
      this.updateState(entry.id, () => ({ status: 'ready', error: '', parameters }));
      console.debug('[StudioAudio] Plugin prêt', entry.id);
    } catch (error: unknown) {
      if (unit.destroyed) return;
      console.error('[StudioAudio] Plugin indisponible', entry.url, error);
      const message = error instanceof Error && error.message ? error.message : 'Plugin indisponible.';
      this.updateState(entry.id, () => ({ status: 'error', error: message, parameters: [] }));
    }
  }

  private applyEnabled(unit: AudioUnit): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    if (unit.kind === 'effect') {
      // Effet éteint ou pas encore chargé : le son passe sans être transformé.
      const active = unit.enabled && !!unit.instance;
      unit.wet.gain.setTargetAtTime(active ? 1 : 0, now, FADE);
      unit.dry.gain.setTargetAtTime(active ? 0 : 1, now, FADE);
    } else {
      unit.output.gain.setTargetAtTime(unit.enabled ? 1 : 0, now, FADE);
    }
  }

  /** Recâble : bus des sources → effets dans l'ordre → volume. */
  private rewire(): void {
    if (!this.sourceBus || !this.master) return;
    this.sourceBus.disconnect();
    for (const unit of this.units.values()) if (unit.kind === 'effect') unit.output.disconnect();

    let previous: AudioNode = this.sourceBus;
    for (const id of this.effectOrder) {
      const unit = this.units.get(id);
      if (!unit || unit.kind !== 'effect') continue;
      previous.connect(unit.input);
      previous = unit.output;
    }
    previous.connect(this.master);
  }

  private destroyUnit(id: string): void {
    const unit = this.units.get(id);
    if (!unit) return;
    unit.destroyed = true;
    for (const node of [unit.input, unit.output, unit.wet, unit.dry]) node.disconnect();
    if (unit.instance) {
      unit.instance.audioNode.disconnect();
      unit.instance.audioNode.destroy?.();
    }
    this.units.delete(id);
    this.states.update((states) => {
      const next = { ...states };
      delete next[id];
      return next;
    });
  }

  private sendMidi(bytes: number[]): void {
    if (!this.context) return;
    const time = this.context.currentTime;
    for (const unit of this.units.values()) {
      if (unit.kind === 'effect' || !unit.enabled || !unit.instance) continue;
      unit.instance.audioNode.scheduleEvents({ type: 'wam-midi', time, data: { bytes } });
    }
  }

  private updateState(id: string, change: (state: StudioUnitState) => StudioUnitState): void {
    this.states.update((states) => ({
      ...states,
      [id]: change(states[id] ?? { status: 'loading', error: '', parameters: [] }),
    }));
  }
}
