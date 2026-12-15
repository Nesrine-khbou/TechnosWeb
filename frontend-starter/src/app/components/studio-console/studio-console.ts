import { Component, DestroyRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Track } from '../../shared/models/track.model';
import { AuthService } from '../../shared/services/auth.service';
import { StudioAudioService } from '../../shared/services/studio-audio.service';
import { TrackService } from '../../shared/services/track.service';
import { AudioPlayerComponent } from '../audio-player/audio-player';
import { AudioVisualizerComponent } from '../audio-visualizer/audio-visualizer';
import { IconComponent } from '../icon/icon';
import { MidiKeyboardComponent } from '../midi-keyboard/midi-keyboard';
import { RecordingPanelComponent } from '../recording-panel/recording-panel';
import { StudioMetronomeComponent } from '../studio-metronome/studio-metronome';

/** Nombre de pistes proposées (limite de l'API pour une page). */
const TRACK_LIMIT = 20;

/**
 * Console de la table de studio : allumer le son, choisir la piste qui entre dans
 * la chaîne d'effets, jouer les instruments au clavier, régler le volume de sortie.
 */
@Component({
  selector: 'app-studio-console',
  imports: [RouterLink, AudioPlayerComponent, AudioVisualizerComponent, IconComponent, MidiKeyboardComponent, RecordingPanelComponent, StudioMetronomeComponent],
  templateUrl: './studio-console.html',
  styleUrl: './studio-console.css',
})
export class StudioConsoleComponent {
  readonly engine = inject(StudioAudioService);
  readonly auth = inject(AuthService);
  private readonly trackService = inject(TrackService);

  /** Vrai si la table contient au moins un instrument (affiche le clavier). */
  readonly hasInstruments = input(false);
  readonly effectCount = input(0);

  private readonly player = viewChild(AudioPlayerComponent);

  readonly tracks = signal<Track[]>([]);
  readonly tracksLoading = signal(false);
  readonly tracksError = signal('');
  readonly selectedTrackId = signal('');
  readonly trackUrl = signal('');
  readonly trackLoading = signal(false);
  readonly volume = signal(0.8);
  readonly powerError = signal('');
  /** Écoute de l'enregistrement en cours : le métronome se tait le temps de l'écoute. */
  readonly listening = signal(false);


  constructor() {
    // Le lecteur apparaît avec la console : on le branche sur l'entrée de la chaîne.
    effect(() => {
      const element = this.player()?.audioElement;
      if (element) untracked(() => this.engine.connectPlayer(element));
    });

    if (this.auth.token()) this.loadTracks();
    inject(DestroyRef).onDestroy(() => this.revokeTrackUrl());
  }

  async togglePower(): Promise<void> {
    if (this.engine.powered()) {
      this.engine.powerOff();
      return;
    }
    this.powerError.set('');
    try {
      await this.engine.powerOn();
    } catch (error: unknown) {
      console.error('[StudioConsole] Impossible d’allumer le studio', error);
      this.powerError.set('Impossible d’allumer le son dans ce navigateur.');
    }
  }

  loadTracks(): void {
    this.tracksLoading.set(true);
    this.tracksError.set('');
    this.trackService.list(1, TRACK_LIMIT).subscribe({
      next: (page) => {
        this.tracks.set(page.items);
        this.tracksLoading.set(false);
        // Une piste prête d'avance : toucher un effet de la table la lance aussitôt (geste exigé par Safari).
        const first = page.items[0];
        if (!this.selectedTrackId() && first) this.selectTrack(first.id);
      },
      error: (error: unknown) => {
        console.error('[StudioConsole] Chargement des pistes impossible', error);
        this.tracksError.set('Impossible de charger vos pistes.');
        this.tracksLoading.set(false);
      },
    });
  }

  onTrackChange(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) return;
    this.selectTrack(select.value);
  }

  private selectTrack(id: string): void {
    this.selectedTrackId.set(id);
    this.engine.missingTrack.set(false);
    this.revokeTrackUrl();
    if (!id) return;

    this.trackLoading.set(true);
    this.trackService.audio(id).subscribe({
      next: (blob) => {
        if (this.selectedTrackId() !== id) return;
        this.trackUrl.set(URL.createObjectURL(blob));
        this.trackLoading.set(false);
      },
      error: (error: unknown) => {
        console.error('[StudioConsole] Lecture de la piste impossible', error);
        this.tracksError.set('Impossible de récupérer ce fichier audio.');
        this.trackLoading.set(false);
      },
    });
  }

  onVolumeInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const value = Number(target.value);
    this.volume.set(value);
    this.engine.setVolume(value);
  }

  /** Début d'un enregistrement : réveiller le son et lancer la piste choisie si elle est en pause. */
  onRecordingStarted(): void {
    this.engine.wake();
    const player = this.player()?.audioElement;
    if (player && this.trackUrl() && player.paused) void player.play().catch(() => undefined);
  }

  private revokeTrackUrl(): void {
    const url = this.trackUrl();
    if (url) URL.revokeObjectURL(url);
    this.trackUrl.set('');
    this.trackLoading.set(false);
  }
}
