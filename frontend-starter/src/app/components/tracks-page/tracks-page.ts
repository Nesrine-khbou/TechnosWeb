import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Track } from '../../shared/models/track.model';
import { TrackService } from '../../shared/services/track.service';
import { extractApiErrorMessage } from '../../shared/utils/auth-error';
import { formatLabel, formatSize, validateAudioFile } from '../../shared/utils/audio-file';
import { IconComponent } from '../icon/icon';

@Component({
  imports: [ReactiveFormsModule, DatePipe, IconComponent],
  templateUrl: './tracks-page.html',
  styleUrl: './tracks-page.css',
})
export class TracksPageComponent {
  private readonly service = inject(TrackService);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly player = viewChild<ElementRef<HTMLAudioElement>>('player');
  private loadSubscription?: Subscription;
  private playSubscription?: Subscription;
  // Piste à lancer quand la page suivante/précédente aura fini de charger.
  private pendingPlay?: 'first' | 'last';

  readonly limit = 5;
  readonly speeds = [0.75, 1, 1.25];

  // Bibliothèque paginée (état serveur).
  readonly tracks = signal<Track[]>([]);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');

  // Upload.
  readonly title = new FormControl('', { nonNullable: true });
  readonly file = signal<File | undefined>(undefined);
  readonly fileError = signal('');
  readonly uploading = signal(false);
  readonly uploadProgress = signal(0);
  readonly uploadError = signal('');
  readonly uploadSuccess = signal('');

  // Lecture audio.
  readonly audioUrl = signal('');
  readonly currentTrack = signal<Track | undefined>(undefined);
  readonly audioLoadingId = signal('');
  readonly audioError = signal('');
  readonly speed = signal(1);

  // Suppression.
  readonly deletingId = signal('');
  readonly deleteError = signal('');
  readonly deleteSuccess = signal('');

  /** Position du morceau en cours dans la page affichée (-1 s'il est sur une autre page). */
  private readonly currentIndex = computed(() =>
    this.tracks().findIndex((track) => track.id === this.currentTrack()?.id),
  );
  readonly hasPrevious = computed(() => this.currentIndex() > 0 || this.page() > 1);
  readonly hasNext = computed(() => {
    const index = this.currentIndex();
    return (index >= 0 && index < this.tracks().length - 1) || this.page() < this.pages();
  });

  readonly formatLabel = formatLabel;
  readonly formatSize = formatSize;

  constructor() {
    // Révoque l'ObjectURL finale quand on quitte la page.
    inject(DestroyRef).onDestroy(() => {
      this.loadSubscription?.unsubscribe();
      this.playSubscription?.unsubscribe();
      this.revokeAudioUrl();
    });
    this.load();
  }

  // ---------- Choix du fichier ----------

  choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.file.set(file);
    this.uploadError.set('');
    this.uploadSuccess.set('');
    this.fileError.set(file ? (validateAudioFile(file) ?? '') : '');
    console.debug('[TracksPage] Fichier sélectionné', file?.name);
  }

  // ---------- Bibliothèque paginée ----------

  /** Une requête HTTP par page : jamais de découpage local. */
  load(): void {
    // Annule une requête précédente pour éviter qu'une réponse lente écrase la page courante.
    this.loadSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.loadSubscription = this.service.list(this.page(), this.limit).subscribe({
      next: (response) => {
        console.debug('[TracksPage] Pistes chargées', response.items.length);
        this.tracks.set(response.items);
        this.pages.set(response.pages);
        this.total.set(response.total);
        this.loading.set(false);
        // Si la page courante n'existe plus (ex. après suppression), revenir à la dernière.
        if (this.page() > response.pages) {
          this.go(response.pages);
          return;
        }
        this.playPending();
      },
      error: (error) => {
        console.error('[TracksPage] Chargement impossible', error);
        this.pendingPlay = undefined;
        this.error.set(extractApiErrorMessage(error, 'Impossible de charger vos pistes.'));
        this.loading.set(false);
      },
    });
  }

  go(page: number): void {
    if (page < 1 || page > this.pages() || page === this.page()) return;
    this.page.set(page);
    this.load();
  }

  // ---------- Upload avec progression ----------

  upload(): void {
    if (this.uploading()) return;

    const file = this.file();
    const invalid = validateAudioFile(file);
    if (invalid || !file) {
      this.fileError.set(invalid ?? '');
      return;
    }

    this.uploading.set(true);
    this.uploadProgress.set(0);
    this.uploadError.set('');
    this.uploadSuccess.set('');

    const title = this.title.value.trim() || file.name;
    this.service.upload(file, title).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress) {
          // event.total = taille totale de la requête ; loaded = octets déjà envoyés.
          const total = event.total ?? file.size;
          this.uploadProgress.set(Math.round((100 * event.loaded) / total));
        } else if (event.type === HttpEventType.Response && event.body) {
          const track = event.body;
          console.debug('[TracksPage] Piste envoyée', track.id);
          this.uploading.set(false);
          this.uploadSuccess.set(`« ${track.title} » a été ajoutée.`);
          this.resetForm();
          this.page.set(1);
          this.load();
        }
      },
      error: (error) => {
        console.error('[TracksPage] Envoi impossible', error);
        this.uploading.set(false);
        this.uploadProgress.set(0);
        this.uploadError.set(extractApiErrorMessage(error, 'Envoi impossible. Réessayez.'));
      },
    });
  }

  // ---------- Lecture audio ----------

  play(track: Track): void {
    // Annule un chargement audio précédent si l'utilisateur enchaîne les clics.
    this.playSubscription?.unsubscribe();
    this.audioLoadingId.set(track.id);
    this.audioError.set('');
    // L'intercepteur ajoute le JWT à cette requête ; un simple <audio src="/api/..."> ne l'aurait pas.
    this.playSubscription = this.service.audio(track.id).subscribe({
      next: (blob) => {
        console.debug('[TracksPage] Audio chargé', track.id);
        this.revokeAudioUrl();
        this.audioUrl.set(URL.createObjectURL(blob));
        this.currentTrack.set(track);
        this.audioLoadingId.set('');
      },
      error: (error) => {
        console.error('[TracksPage] Lecture impossible', error);
        this.audioLoadingId.set('');
        this.audioError.set(
          error?.status === 404
            ? 'Ce morceau est introuvable ou ne vous appartient pas.'
            : 'Impossible de charger ce morceau.',
        );
      },
    });
  }

  /** Piste précédente ; passe à la page précédente si on est sur la première de la page. */
  previous(): void {
    const index = this.currentIndex();
    if (index > 0) {
      this.play(this.tracks()[index - 1]);
    } else if (this.page() > 1) {
      this.pendingPlay = 'last';
      this.go(this.page() - 1);
    }
  }

  /** Piste suivante ; passe à la page suivante si on est sur la dernière de la page. */
  next(): void {
    const index = this.currentIndex();
    if (index >= 0 && index < this.tracks().length - 1) {
      this.play(this.tracks()[index + 1]);
    } else if (this.page() < this.pages()) {
      this.pendingPlay = 'first';
      this.go(this.page() + 1);
    }
  }

  /** Enchaîne automatiquement sur la piste suivante à la fin du morceau. */
  onEnded(): void {
    if (this.hasNext()) this.next();
  }

  setSpeed(speed: number): void {
    this.speed.set(speed);
    const audio = this.player()?.nativeElement;
    if (audio) audio.playbackRate = speed;
  }

  /** Changer de `src` remet la vitesse à 1 : on réapplique la vitesse choisie. */
  onAudioLoaded(): void {
    const audio = this.player()?.nativeElement;
    if (audio) audio.playbackRate = this.speed();
  }

  onAudioError(): void {
    this.audioError.set('Le navigateur ne parvient pas à lire ce fichier audio.');
  }

  private playPending(): void {
    const tracks = this.tracks();
    if (!this.pendingPlay || tracks.length === 0) return;
    const track = this.pendingPlay === 'first' ? tracks[0] : tracks[tracks.length - 1];
    this.pendingPlay = undefined;
    this.play(track);
  }

  // ---------- Suppression ----------

  remove(track: Track): void {
    if (this.deletingId()) return;
    if (!confirm(`Supprimer « ${track.title} » ? Cette action est définitive.`)) return;

    this.deletingId.set(track.id);
    this.deleteError.set('');
    this.deleteSuccess.set('');
    this.service.remove(track.id).subscribe({
      next: () => {
        console.debug('[TracksPage] Piste supprimée', track.id);
        // Arrêter la lecture si on supprime le morceau en cours.
        if (this.currentTrack()?.id === track.id) {
          this.revokeAudioUrl();
          this.audioUrl.set('');
          this.currentTrack.set(undefined);
        }
        this.deletingId.set('');
        this.deleteSuccess.set(`« ${track.title} » a été supprimée.`);
        // Recharge la page courante ; load() revient à la dernière page si celle-ci est devenue vide.
        this.load();
      },
      error: (error) => {
        console.error('[TracksPage] Suppression impossible', error);
        this.deletingId.set('');
        this.deleteError.set(extractApiErrorMessage(error, 'Suppression impossible. Réessayez.'));
      },
    });
  }

  private resetForm(): void {
    this.title.setValue('');
    this.file.set(undefined);
    this.fileError.set('');
    this.uploadProgress.set(0);
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
  }

  private revokeAudioUrl(): void {
    const url = this.audioUrl();
    if (url) URL.revokeObjectURL(url);
  }
}
