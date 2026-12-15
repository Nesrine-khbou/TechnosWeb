import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Metronome } from '../../shared/services/metronome';
import { StudioAudioService } from '../../shared/services/studio-audio.service';
import { BEATS_PER_BAR_OPTIONS, clampBpm, DEFAULT_BPM, MAX_BPM, MIN_BPM, recentTaps, tapTempo } from '../../shared/utils/metronome';
import { IconComponent } from '../icon/icon';

/**
 * Métronome de la console du Studio : tempo (curseur, −/+, « Taper le tempo »),
 * mesure, voyants des temps, volume du clic, et choix de l'entendre ou non dans l'enregistrement.
 */
@Component({
  selector: 'app-studio-metronome',
  imports: [IconComponent],
  templateUrl: './studio-metronome.html',
  styleUrl: './studio-metronome.css',
})
export class StudioMetronomeComponent {
  readonly engine = inject(StudioAudioService);
  readonly metronome = new Metronome();

  readonly minBpm = MIN_BPM;
  readonly maxBpm = MAX_BPM;
  readonly barOptions = BEATS_PER_BAR_OPTIONS;

  readonly bpm = signal(DEFAULT_BPM);
  readonly beatsPerBar = signal(4);
  readonly volume = signal(0.7);
  /** Faux par défaut : le clic sert au musicien, on ne le veut pas toujours dans l'enregistrement. */
  readonly inRecording = signal(false);
  readonly error = signal('');

  private taps: number[] = [];
  /** Vrai pendant l'écoute d'un enregistrement : le métronome se tait, puis repart. */
  readonly hold = input(false);
  /** Le métronome tournait quand l'écoute a commencé : il repartira à la fin. */
  private resumeAfterHold = false;

  constructor() {
    // Studio éteint : le métronome s'arrête avec lui.
    effect(() => {
      if (!this.engine.powered()) untracked(() => this.metronome.stop());
    });
    // Écoute de l'enregistrement : pause du métronome, reprise à la fin (s'il tournait).
    effect(() => {
      const hold = this.hold();
      untracked(() => {
        if (hold && this.metronome.running()) {
          this.metronome.stop();
          this.resumeAfterHold = true;
        } else if (!hold && this.resumeAfterHold) {
          this.resumeAfterHold = false;
          if (this.engine.powered()) this.startClicks();
        }
      });
    });
    inject(DestroyRef).onDestroy(() => this.metronome.stop());
  }

  /** ▶ / ■ : allume le studio si besoin (le clic de l'utilisateur autorise le son). */
  async toggle(): Promise<void> {
    // Un choix de l'utilisateur annule la reprise automatique prévue.
    this.resumeAfterHold = false;
    if (this.metronome.running()) {
      this.metronome.stop();
      return;
    }
    this.error.set('');
    this.engine.wake();
    try {
      if (!this.engine.powered()) await this.engine.powerOn();
    } catch (error: unknown) {
      console.error('[Metronome] Impossible d’allumer le studio', error);
      this.error.set('Impossible d’allumer le son dans ce navigateur.');
      return;
    }
    this.startClicks();
  }

  private startClicks(): void {
    const output = this.engine.metronomeTarget(this.inRecording());
    if (!output) return;
    this.metronome.setBpm(this.bpm());
    this.metronome.setBeatsPerBar(this.beatsPerBar());
    this.metronome.setVolume(this.volume());
    this.metronome.start(output.context, output.target);
  }

  setBpm(bpm: number): void {
    const value = clampBpm(bpm);
    this.bpm.set(value);
    this.metronome.setBpm(value);
  }

  onBpmInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.setBpm(Number(event.target.value));
  }

  /** Taper au moins 2 fois au rythme de la musique : le tempo se règle tout seul. */
  tap(): void {
    this.taps = recentTaps(this.taps, performance.now());
    const bpm = tapTempo(this.taps);
    if (bpm !== null) this.setBpm(bpm);
  }

  onBeatsChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) return;
    const beats = Number(event.target.value);
    this.beatsPerBar.set(beats);
    this.metronome.setBeatsPerBar(beats);
  }

  onVolumeInput(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const value = Number(event.target.value);
    this.volume.set(value);
    this.metronome.setVolume(value);
  }

  onRecordingToggle(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    this.inRecording.set(event.target.checked);
    const output = this.engine.metronomeTarget(event.target.checked);
    if (output) this.metronome.retarget(output.target);
  }

  beats(): number[] {
    return Array.from({ length: this.beatsPerBar() }, (_, index) => index);
  }
}
