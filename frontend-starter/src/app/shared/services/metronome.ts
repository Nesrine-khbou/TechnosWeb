import { signal } from '@angular/core';
import { beatDuration, clampBpm, DEFAULT_BPM, isAccent } from '../utils/metronome';

/** Fréquence de vérification du programmateur (ms). */
const TICK_MS = 25;
/** On programme les clics jusqu'à 0,12 s à l'avance sur l'horloge audio. */
const LOOKAHEAD_S = 0.12;
/** Durée d'un clic (s). */
const CLICK_S = 0.05;

/**
 * Métronome précis : les clics sont programmés à l'avance sur l'horloge audio
 * (`AudioContext.currentTime`, précise à l'échantillon près) au lieu d'être joués
 * par un `setInterval`, qui dérive dès que la page est occupée.
 * Le minuteur sert seulement à programmer la suite et à allumer le bon voyant.
 */
export class Metronome {
  readonly running = signal(false);
  /** Temps en cours dans la mesure (0 = premier temps), -1 à l'arrêt. */
  readonly beat = signal(-1);

  private bpm = DEFAULT_BPM;
  private beatsPerBar = 4;
  private volume = 0.7;
  private context?: AudioContext;
  private output?: GainNode;
  private timer?: ReturnType<typeof setInterval>;
  private nextTime = 0;
  private nextBeat = 0;
  /** Clics programmés mais pas encore entendus : pour allumer le voyant au bon moment. */
  private queue: { beat: number; time: number }[] = [];

  /** Démarre au premier temps ; le son part vers `target` (sortie du studio ou haut-parleurs). */
  start(context: AudioContext, target: AudioNode): void {
    this.stop();
    this.context = context;
    this.output = new GainNode(context, { gain: this.volume });
    this.output.connect(target);
    this.nextTime = context.currentTime + 0.06;
    this.nextBeat = 0;
    this.running.set(true);
    this.schedule();
    this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    // Le gain débranché coupe aussi les clics déjà programmés.
    this.output?.disconnect();
    this.output = undefined;
    this.queue = [];
    this.running.set(false);
    this.beat.set(-1);
  }

  /** Change la destination du son sans s'arrêter (dans l'enregistrement ou non). */
  retarget(target: AudioNode): void {
    if (!this.output) return;
    this.output.disconnect();
    this.output.connect(target);
  }

  /** Le nouveau tempo s'applique dès le clic suivant. */
  setBpm(bpm: number): void {
    this.bpm = clampBpm(bpm);
  }

  setBeatsPerBar(beats: number): void {
    this.beatsPerBar = beats;
    this.nextBeat %= beats;
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.output && this.context) this.output.gain.setTargetAtTime(volume, this.context.currentTime, 0.02);
  }

  private schedule(): void {
    const context = this.context;
    if (!context || !this.output) return;
    // Page restée longtemps en arrière-plan : on repart du présent au lieu de rattraper le retard.
    if (this.nextTime < context.currentTime - 0.2) this.nextTime = context.currentTime + 0.05;

    while (this.nextTime < context.currentTime + LOOKAHEAD_S) {
      this.click(this.nextTime, isAccent(this.nextBeat, this.beatsPerBar));
      this.queue.push({ beat: this.nextBeat, time: this.nextTime });
      this.nextTime += beatDuration(this.bpm);
      this.nextBeat = (this.nextBeat + 1) % this.beatsPerBar;
    }

    // Voyant : le dernier clic réellement entendu.
    let heard: number | undefined;
    while (this.queue.length > 0 && this.queue[0].time <= context.currentTime) heard = this.queue.shift()?.beat;
    if (heard !== undefined) this.beat.set(heard);
  }

  /** Un clic court : plus aigu et plus fort sur le premier temps. */
  private click(time: number, accent: boolean): void {
    const context = this.context;
    if (!context || !this.output) return;
    const oscillator = new OscillatorNode(context, { type: 'square', frequency: accent ? 1760 : 1100 });
    const envelope = new GainNode(context, { gain: 0 });
    const peak = accent ? 0.5 : 0.3;
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(peak, time + 0.002);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + CLICK_S);
    oscillator.connect(envelope).connect(this.output);
    oscillator.start(time);
    oscillator.stop(time + CLICK_S + 0.01);
    oscillator.onended = () => envelope.disconnect();
  }
}
