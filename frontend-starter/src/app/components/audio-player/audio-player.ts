import { Component, computed, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { IconComponent } from '../icon/icon';

@Component({
  selector: 'app-audio-player',
  imports: [IconComponent],
  templateUrl: './audio-player.html',
  styleUrl: './audio-player.css',
})
export class AudioPlayerComponent {
  readonly src = input('');
  readonly autoplay = input(false);
  readonly loop = input(false);
  readonly playbackRate = input(1);
  readonly showVolume = input(true);

  readonly loaded = output<void>();
  readonly ended = output<void>();
  readonly playing = signal(false);
  readonly currentTime = signal(0);
  readonly duration = signal(0);
  readonly volume = signal(1);
  readonly playbackError = signal('');

  readonly progress = computed(() => this.duration() > 0 ? (this.currentTime() / this.duration()) * 100 : 0);

  private readonly media = viewChild<ElementRef<HTMLAudioElement>>('media');
  private lastVolume = 1;
  private currentSource = '';

  constructor() {
    effect(() => {
      const audio = this.audioElement;
      const source = this.src();
      if (!audio) return;

      audio.playbackRate = this.playbackRate();
      if (source !== this.currentSource) {
        this.currentSource = source;
        this.playing.set(false);
        this.currentTime.set(0);
        this.duration.set(0);
        this.playbackError.set('');
      }
    });
  }

  get audioElement(): HTMLAudioElement | undefined {
    return this.media()?.nativeElement;
  }

  async togglePlayback(): Promise<void> {
    const audio = this.audioElement;
    if (!audio || !this.src()) return;

    if (audio.paused) {
      try {
        await audio.play();
        this.playbackError.set('');
      } catch (error: unknown) {
        console.error('[AudioPlayer] Lecture impossible', error);
        this.playbackError.set('La lecture a échoué. Réessayez.');
      }
    } else {
      audio.pause();
    }
  }

  seek(event: Event): void {
    const target = event.target;
    const audio = this.audioElement;
    if (!(target instanceof HTMLInputElement) || !audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Number(target.value);
    this.currentTime.set(audio.currentTime);
  }

  setVolume(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.updateVolume(Number(target.value));
  }

  toggleMute(): void {
    this.updateVolume(this.volume() === 0 ? this.lastVolume : 0);
  }

  formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const wholeSeconds = Math.floor(seconds);
    return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
  }

  onLoaded(): void {
    this.syncTime();
    this.loaded.emit();
  }

  onTimeUpdate(): void {
    this.syncTime();
  }

  onEnded(): void {
    this.playing.set(false);
    this.currentTime.set(this.duration());
    this.ended.emit();
  }

  onError(): void {
    this.playing.set(false);
    this.playbackError.set('Le navigateur ne parvient pas à lire ce fichier audio.');
    console.error('[AudioPlayer] Lecture du média impossible', this.audioElement?.error);
  }

  private syncTime(): void {
    const audio = this.audioElement;
    if (!audio) return;
    this.currentTime.set(audio.currentTime);
    this.duration.set(Number.isFinite(audio.duration) ? audio.duration : 0);
  }

  private updateVolume(value: number): void {
    if (!Number.isFinite(value)) return;
    const volume = Math.min(1, Math.max(0, value));
    this.volume.set(volume);
    if (volume > 0) this.lastVolume = volume;
    const audio = this.audioElement;
    if (audio) audio.volume = volume;
  }
}
