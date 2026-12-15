import { Component, DestroyRef, DOCUMENT, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { HttpEventType } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { AudioRecorder } from '../../shared/services/audio-recorder';
import { AuthService } from '../../shared/services/auth.service';
import { TrackService } from '../../shared/services/track.service';
import { validateAudioFile } from '../../shared/utils/audio-file';
import { formatDuration } from '../../shared/utils/wav';
import { AudioPlayerComponent } from '../audio-player/audio-player';
import { IconComponent } from '../icon/icon';

/**
 * Panneau d'enregistrement réutilisable (studio et catalogue) : ● Enregistrer / ■ Arrêter,
 * écoute, titre, téléchargement en WAV et ajout à la bibliothèque.
 * `source` est le nœud audio qui porte le son entendu (sortie finale de la page).
 */
@Component({
  selector: 'app-recording-panel',
  imports: [RouterLink, AudioPlayerComponent, IconComponent],
  templateUrl: './recording-panel.html',
  styleUrl: './recording-panel.css',
})
export class RecordingPanelComponent {
  private readonly trackService = inject(TrackService);
  readonly auth = inject(AuthService);
  readonly recorder = new AudioRecorder();
  private readonly document = inject(DOCUMENT);
  /** Lecteur d'écoute de l'enregistrement (présent seulement quand un enregistrement existe). */
  private readonly preview = viewChild(AudioPlayerComponent);
  /** Musiques mises en pause par l'écoute, à relancer quand l'écoute s'arrête. */
  private pausedByPreview: HTMLMediaElement[] = [];

  /** Nœud à enregistrer ; `null` quand le son est coupé (l'enregistrement s'arrête alors). */
  readonly source = input<AudioNode | null>(null);
  /** Texte affiché quand on ne peut pas encore enregistrer. */
  readonly disabledHint = input('Activez le son pour enregistrer.');
  /** Préfixe du titre proposé (« Studio », « Big Muff »…). */
  readonly namePrefix = input('Enregistrement');
  /** Émis au démarrage : la page peut lancer sa piste, réveiller le son… */
  readonly started = output<void>();
  /** Émis après l'ajout à la bibliothèque (pour recharger une liste de pistes). */
  readonly saved = output<void>();
  /** Vrai pendant l'écoute de l'enregistrement : les autres sons (métronome…) se mettent en pause. */
  readonly listening = output<boolean>();

  readonly recordingUrl = signal('');
  readonly recordingName = signal('');
  readonly recordingSize = signal(0);
  readonly saving = signal(false);
  readonly saveProgress = signal(0);
  readonly saveMessage = signal('');
  readonly saveError = signal('');
  readonly formatDuration = formatDuration;
  private recordingBlob?: Blob;

  constructor() {
    // Son coupé pendant l'enregistrement : on arrête et on garde ce qui a été capté.
    effect(() => {
      if (!this.source()) untracked(() => this.recorder.stop());
    });

    // Un seul son à la fois : écouter l'enregistrement met la musique en pause,
    // arrêter l'écoute (pause, fin, suppression) la relance là où elle était.
    effect(() => {
      const listening = this.preview()?.playing() ?? false;
      untracked(() => {
        if (listening) this.pauseOtherMedia();
        else this.resumeOtherMedia();
        this.listening.emit(listening);
      });
    });
    // Et inversement : relancer la musique pendant l'écoute met l'écoute en pause.
    const onPlay = (event: Event) => this.onMediaPlay(event);
    this.document.addEventListener('play', onPlay, true);

    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('play', onPlay, true);
      this.recorder.stop();
      this.discard();
    });
  }

  async start(): Promise<void> {
    const source = this.source();
    if (!source) return;
    this.discard();
    this.saveError.set('');
    this.started.emit();

    try {
      const blob = await this.recorder.start(source);
      if (!blob) {
        this.saveError.set('Enregistrement vide : aucun son n’a été capté.');
        return;
      }
      this.recordingBlob = blob;
      this.recordingSize.set(blob.size);
      this.recordingUrl.set(URL.createObjectURL(blob));
      const date = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
      this.recordingName.set(`${this.namePrefix()} ${date}`);
    } catch (error: unknown) {
      console.error('[RecordingPanel] Enregistrement impossible', error);
      this.saveError.set('Ce navigateur ne permet pas d’enregistrer le son.');
    }
  }

  stop(): void {
    this.recorder.stop();
  }

  onNameInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) this.recordingName.set(target.value);
  }

  /** Nom du fichier téléchargé : le titre, sans caractères interdits dans un nom de fichier. */
  downloadName(): string {
    const base = this.recordingName().trim().replace(/[\\/:*?"<>|]+/g, '-') || 'enregistrement';
    return `${base}.wav`;
  }

  /** Envoie l'enregistrement dans la bibliothèque (même API que la page Bibliothèque). */
  saveToLibrary(): void {
    const blob = this.recordingBlob;
    if (!blob || this.saving()) return;
    const title = this.recordingName().trim() || 'Enregistrement';
    const file = new File([blob], this.downloadName(), { type: 'audio/wav' });
    const invalid = validateAudioFile(file);
    if (invalid) {
      this.saveError.set(invalid);
      return;
    }

    this.saving.set(true);
    this.saveProgress.set(0);
    this.saveError.set('');
    this.saveMessage.set('');
    this.trackService.upload(file, title).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.saveProgress.set(Math.round((event.loaded / event.total) * 100));
        } else if (event.type === HttpEventType.Response) {
          this.saving.set(false);
          this.saveMessage.set(`« ${title} » a été ajouté à votre bibliothèque.`);
          this.saved.emit();
        }
      },
      error: (error: unknown) => {
        console.error('[RecordingPanel] Envoi de l’enregistrement impossible', error);
        this.saving.set(false);
        this.saveError.set('L’envoi vers la bibliothèque a échoué.');
      },
    });
  }

  /** Met en pause tout autre son de la page (piste du studio ou du catalogue) et s'en souvient. */
  private pauseOtherMedia(): void {
    const preview = this.preview()?.audioElement;
    const playing = [...this.document.querySelectorAll<HTMLMediaElement>('audio, video')].filter(
      (media) => media !== preview && !media.paused,
    );
    for (const media of playing) media.pause();
    this.pausedByPreview = playing;
  }

  private resumeOtherMedia(): void {
    const toResume = this.pausedByPreview;
    this.pausedByPreview = [];
    for (const media of toResume) {
      if (media.isConnected && media.paused) void media.play().catch(() => undefined);
    }
  }

  private onMediaPlay(event: Event): void {
    const preview = this.preview()?.audioElement;
    const media = event.target;
    if (!preview || preview.paused || !(media instanceof HTMLMediaElement) || media === preview) return;
    // L'utilisateur a choisi la musique : on ne la relancera pas une seconde fois.
    this.pausedByPreview = [];
    preview.pause();
  }

  discard(): void {
    const url = this.recordingUrl();
    if (url) URL.revokeObjectURL(url);
    this.recordingUrl.set('');
    this.recordingBlob = undefined;
    this.recordingSize.set(0);
    this.saveMessage.set('');
    this.saveProgress.set(0);
  }
}
