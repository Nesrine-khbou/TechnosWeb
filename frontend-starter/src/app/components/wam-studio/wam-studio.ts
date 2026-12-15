import { Component, computed, DestroyRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WamPreset } from '../../shared/models/wam-catalogue.model';
import { ParameterState, WamInstance } from '../../shared/models/wam-plugin.model';
import { Track } from '../../shared/models/track.model';
import { AuthService } from '../../shared/services/auth.service';
import { TrackService } from '../../shared/services/track.service';
import { WamAudioService } from '../../shared/services/wam-audio.service';
import { WamSessionService } from '../../shared/services/wam-session.service';
import { noteOffBytes, noteOnBytes } from '../../shared/utils/midi';
import { AudioPlayerComponent } from '../audio-player/audio-player';
import { AudioVisualizerComponent } from '../audio-visualizer/audio-visualizer';
import {
  formatParameter,
  parameterLabel,
  parameterMax,
  parameterMin,
  parameterStep,
  pluginHost,
  pluginKind,
} from '../../shared/utils/wam-plugin';
import { MidiKeyboardComponent } from '../midi-keyboard/midi-keyboard';
import { IconComponent } from '../icon/icon';
import { RecordingPanelComponent } from '../recording-panel/recording-panel';

type StudioStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Nombre maximal de pistes proposées (limite de l'API pour une page). */
const TRACK_LIMIT = 20;
/** Note jouée quand on touche un bouton d'un instrument (Do4). */
const PREVIEW_NOTE = 60;
/**
 * Beaucoup d'instruments (marimba, synthé sans « sustain ») s'éteignent en une fraction
 * de seconde : tant que le bouton est maintenu, la note est rejouée à ce rythme.
 */
const PREVIEW_REPEAT_MS = 450;

/**
 * Studio sonore d'un préréglage : charge le vrai plugin WAM, y fait passer une
 * piste de la bibliothèque (effet) ou des notes du clavier (instrument), et
 * relie les boutons de l'objet aux réglages du plugin.
 *
 * La sortie passe par un analyseur avant les haut-parleurs pour afficher sa forme d'onde.
 */
@Component({
  selector: 'app-wam-studio',
  imports: [RouterLink, MidiKeyboardComponent, IconComponent, AudioVisualizerComponent, AudioPlayerComponent, RecordingPanelComponent],
  templateUrl: './wam-studio.html',
  styleUrl: './wam-studio.css',
})
export class WamStudioComponent {
  private readonly wamAudio = inject(WamAudioService);
  private readonly trackService = inject(TrackService);
  /** Session partagée avec les boutons de l'objet (2D/3D), fournie par la page catalogue. */
  private readonly session = inject(WamSessionService);
  readonly auth = inject(AuthService);

  readonly preset = input.required<WamPreset>();
  private readonly player = viewChild<AudioPlayerComponent>('player');

  readonly status = signal<StudioStatus>('idle');
  readonly error = signal('');
  readonly parameters = this.session.parameters.asReadonly();
  readonly volume = signal(0.8);
  readonly effectEnabled = signal(true);
  readonly analyser = signal<AnalyserNode | null>(null);
  readonly sourceAnalyser = signal<AnalyserNode | null>(null);
  readonly processedAnalyser = signal<AnalyserNode | null>(null);

  readonly tracks = signal<Track[]>([]);
  readonly tracksTotal = signal(0);
  readonly tracksLoading = signal(false);
  readonly tracksError = signal('');
  readonly selectedTrackId = signal('');
  readonly trackUrl = signal('');
  readonly trackLoading = signal(false);
  /** Lancer la piste dès qu'elle est prête (demandé en touchant l'objet). */
  readonly autoPlay = signal(false);

  readonly kind = computed(() => pluginKind(this.preset().descriptor));
  readonly host = computed(() => pluginHost(this.preset().descriptor.wam_url));

  readonly formatParameter = formatParameter;
  readonly parameterLabel = parameterLabel;
  readonly parameterMin = parameterMin;
  readonly parameterMax = parameterMax;
  readonly parameterStep = parameterStep;

  private instance?: WamInstance;
  private context?: AudioContext;
  private output?: GainNode;
  private analyserNode?: AnalyserNode;
  private sourceAnalyserNode?: AnalyserNode;
  private processedAnalyserNode?: AnalyserNode;
  private wet?: GainNode;
  private dry?: GainNode;
  private connectedPlayer?: HTMLAudioElement;
  private playerSource?: MediaElementAudioSourceNode;
  /** Incrémenté à chaque chargement : un chargement dépassé (autre objet choisi) est abandonné. */
  private loadId = 0;
  /** Note d'aperçu en cours (instrument), pour l'arrêter au relâchement. */
  private previewNote?: number;
  private previewTimer?: ReturnType<typeof setInterval>;

  constructor() {
    // Changer d'objet coupe le son de l'objet précédent.
    effect(() => {
      this.preset();
      untracked(() => this.stop());
    });

    // Le lecteur n'existe dans la page qu'une fois le plugin prêt : on le branche dès qu'il apparaît.
    effect(() => {
      const player = this.player()?.audioElement;
      if (player && this.status() === 'ready') untracked(() => this.connectPlayer(player));
    });

    // Toucher un bouton de l'objet (2D ou 3D) produit le son ; le relâcher arrête la note tenue.
    effect(() => {
      const held = this.session.held();
      untracked(() => (held ? void this.onObjectPressed() : this.onObjectReleased()));
    });

    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /**
   * L'objet vient d'être touché : charger le plugin si besoin, puis
   * - effet : lancer la piste (la première de la bibliothèque si aucune n'est choisie) ;
   * - instrument : tenir une note tant que le bouton est maintenu.
   */
  private async onObjectPressed(): Promise<void> {
    const status = this.status();
    if (status === 'loading') return;
    if (status !== 'ready') {
      if (!this.preset().descriptor.wam_url) return;
      await this.activate();
      if (this.status() !== 'ready') return;
    }

    if (this.kind() === 'effect') {
      this.startPlayback();
    } else if (this.kind() === 'instrument' && this.session.held() && this.previewNote === undefined) {
      const note = PREVIEW_NOTE;
      this.previewNote = note;
      this.sendMidi(noteOnBytes(note));
      this.previewTimer = setInterval(() => {
        this.sendMidi(noteOffBytes(note));
        this.sendMidi(noteOnBytes(note));
      }, PREVIEW_REPEAT_MS);
    }
  }

  private onObjectReleased(): void {
    clearInterval(this.previewTimer);
    this.previewTimer = undefined;
    if (this.previewNote === undefined) return;
    this.sendMidi(noteOffBytes(this.previewNote));
    this.previewNote = undefined;
  }

  /** Effet : lit la piste choisie, ou choisit la première piste de la bibliothèque. */
  /** Début d'un enregistrement : un effet lance sa piste (la première de la bibliothèque si besoin). */
  onRecordingStarted(): void {
    if (this.kind() === 'effect') this.startPlayback();
  }

  private startPlayback(): void {
    if (!this.auth.token()) return;
    this.autoPlay.set(true);
    const player = this.connectedPlayer;
    if (this.trackUrl() && player) {
      if (player.paused) void player.play().catch((error: unknown) => console.error('[WamStudio] Lecture refusée', error));
      return;
    }
    const first = this.tracks()[0];
    if (!this.selectedTrackId() && first) this.selectTrack(first.id);
    // Sinon : la liste charge encore, loadTracks() choisira la première piste à son arrivée.
  }

  /** Clic sur « Activer le son » : crée le contexte audio puis charge le plugin. */
  async activate(): Promise<void> {
    const url = this.preset().descriptor.wam_url;
    if (!url) {
      this.fail('Cet objet ne fournit pas de plugin audio.');
      return;
    }

    this.stop();
    const id = ++this.loadId;
    this.status.set('loading');

    try {
      const instance = await this.wamAudio.createInstance(url);
      const context = await this.wamAudio.audioContext();
      if (id !== this.loadId) {
        instance.audioNode.destroy?.();
        return;
      }

      this.instance = instance;
      this.context = context;
      this.output = new GainNode(context, { gain: this.volume() });
      this.analyserNode = new AnalyserNode(context, { fftSize: 2048 });
      this.output.connect(this.analyserNode);
      this.analyserNode.connect(context.destination);
      this.analyser.set(this.analyserNode);
      this.wet = new GainNode(context, { gain: this.effectEnabled() ? 1 : 0 });
      this.dry = new GainNode(context, { gain: this.effectEnabled() ? 0 : 1 });
      this.sourceAnalyserNode = new AnalyserNode(context, { fftSize: 2048 });
      this.processedAnalyserNode = new AnalyserNode(context, { fftSize: 2048 });
      this.sourceAnalyserNode.connect(this.dry);
      this.processedAnalyserNode.connect(this.wet);
      this.dry.connect(this.output);
      this.wet.connect(this.output);
      this.sourceAnalyser.set(this.sourceAnalyserNode);
      this.processedAnalyser.set(this.processedAnalyserNode);
      instance.audioNode.connect(this.processedAnalyserNode);

      await this.session.attach(instance.audioNode, this.preset().descriptor);
      if (id !== this.loadId) return;
      this.status.set('ready');
      console.debug('[WamStudio] Plugin prêt', this.preset().title);

      if (this.kind() === 'effect' && this.auth.token()) this.loadTracks();
    } catch (error: unknown) {
      if (id !== this.loadId) return;
      console.error('[WamStudio] Activation impossible', error);
      this.stop();
      this.fail(error instanceof Error && error.message ? error.message : 'Impossible de charger le plugin audio.');
    }
  }

  /** Coupe le son et libère le plugin, le lecteur et le fichier en mémoire. */
  stop(): void {
    this.loadId++;
    this.connectedPlayer?.pause();
    this.playerSource?.disconnect();
    this.dry?.disconnect();
    this.wet?.disconnect();
    this.sourceAnalyserNode?.disconnect();
    this.processedAnalyserNode?.disconnect();
    this.output?.disconnect();
    this.analyserNode?.disconnect();
    if (this.instance) {
      this.instance.audioNode.disconnect();
      this.instance.audioNode.destroy?.();
    }
    this.instance = this.output = this.wet = this.dry = undefined;
    this.analyserNode = undefined;
    this.sourceAnalyserNode = this.processedAnalyserNode = undefined;
    this.analyser.set(null);
    this.sourceAnalyser.set(null);
    this.processedAnalyser.set(null);
    this.connectedPlayer = this.playerSource = undefined;
    this.revokeTrackUrl();

    this.status.set('idle');
    this.error.set('');
    this.session.detach();
    this.tracks.set([]);
    this.tracksError.set('');
    this.selectedTrackId.set('');
    this.autoPlay.set(false);
    clearInterval(this.previewTimer);
    this.previewTimer = undefined;
    this.previewNote = undefined;
  }

  loadTracks(): void {
    this.tracksLoading.set(true);
    this.tracksError.set('');
    this.trackService.list(1, TRACK_LIMIT).subscribe({
      next: (page) => {
        this.tracks.set(page.items);
        this.tracksTotal.set(page.total);
        this.tracksLoading.set(false);
        const first = page.items[0];
        if (this.autoPlay() && !this.selectedTrackId() && first) this.selectTrack(first.id);
      },
      error: (error: unknown) => {
        console.error('[WamStudio] Chargement des pistes impossible', error);
        this.tracksError.set('Impossible de charger vos pistes.');
        this.tracksLoading.set(false);
      },
    });
  }

  onTrackChange(event: Event): void {
    const select = event.target;
    if (select instanceof HTMLSelectElement) this.selectTrack(select.value);
  }

  /** Télécharge la piste (avec le JWT) et la place dans le lecteur. */
  private selectTrack(id: string): void {
    this.selectedTrackId.set(id);
    this.revokeTrackUrl();
    if (!id) return;

    this.trackLoading.set(true);
    this.tracksError.set('');
    this.trackService.audio(id).subscribe({
      next: (blob) => {
        if (this.selectedTrackId() !== id) return;
        this.trackUrl.set(URL.createObjectURL(blob));
        this.trackLoading.set(false);
      },
      error: (error: unknown) => {
        console.error('[WamStudio] Lecture de la piste impossible', error);
        this.tracksError.set('Impossible de récupérer ce fichier audio.');
        this.trackLoading.set(false);
      },
    });
  }

  onVolumeInput(event: Event): void {
    const value = this.numberFrom(event);
    if (value === null) return;
    this.volume.set(value);
    if (this.output && this.context) this.output.gain.setTargetAtTime(value, this.context.currentTime, 0.02);
  }

  /** Sélectionne le signal original ou celui traité par l'effet. */
  selectAudioVersion(version: 'original' | 'processed'): void {
    this.effectEnabled.set(version === 'processed');
    this.applyEffectRouting();
    const player = this.connectedPlayer;
    if (this.trackUrl() && player?.paused) {
      void player.play().catch((error: unknown) => console.error('[WamStudio] Lecture refusée', error));
    }
  }

  onParameterInput(state: ParameterState, event: Event): void {
    const value = this.numberFrom(event);
    if (value !== null) this.session.set(state.info.id, value);
  }

  onBooleanParameter(state: ParameterState, event: Event): void {
    const checkbox = event.target;
    if (checkbox instanceof HTMLInputElement) this.session.set(state.info.id, checkbox.checked ? 1 : 0);
  }

  resetParameters(): void {
    this.session.reset();
  }

  playNote(note: number): void {
    this.sendMidi(noteOnBytes(note));
  }

  stopNote(note: number): void {
    this.sendMidi(noteOffBytes(note));
  }

  private sendMidi(bytes: number[]): void {
    if (!this.instance || !this.context) return;
    this.instance.audioNode.scheduleEvents({ type: 'wam-midi', time: this.context.currentTime, data: { bytes } });
  }

  /** Une balise <audio> ne peut être reliée qu'une seule fois au graphe Web Audio. */
  private connectPlayer(player: HTMLAudioElement): void {
    if (this.connectedPlayer === player || !this.context || !this.instance || !this.output) return;
    this.connectedPlayer = player;
    this.playerSource = this.context.createMediaElementSource(player);
    if (!this.sourceAnalyserNode) return;
    this.playerSource.connect(this.sourceAnalyserNode);
    this.playerSource.connect(this.instance.audioNode);
  }

  private applyEffectRouting(): void {
    if (!this.context) return;
    const enabled = this.effectEnabled();
    const now = this.context.currentTime;
    this.wet?.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.02);
    this.dry?.gain.setTargetAtTime(enabled ? 0 : 1, now, 0.02);
  }

  private revokeTrackUrl(): void {
    const url = this.trackUrl();
    if (url) URL.revokeObjectURL(url);
    this.trackUrl.set('');
    this.trackLoading.set(false);
  }

  private numberFrom(event: Event): number | null {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return null;
    const value = Number(target.value);
    return Number.isFinite(value) ? value : null;
  }

  private fail(message: string): void {
    this.error.set(message);
    this.status.set('error');
  }
}
