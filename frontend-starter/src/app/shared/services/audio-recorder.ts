import { signal } from '@angular/core';
import { encodeWav, joinChunks, maxRecordingSeconds } from '../utils/wav';

const RECORD_CHANNELS = 2;

/**
 * Module exécuté dans le fil audio : recopie chaque bloc de son reçu (128 échantillons
 * par canal) et l'envoie à la page. Chargé depuis un Blob, une seule fois par contexte.
 */
const RECORDER_WORKLET = `
class GpcRecorder extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0) this.port.postMessage(input.map((channel) => channel.slice(0)));
    return true;
  }
}
registerProcessor('gpc-recorder', GpcRecorder);
`;
const recorderModules = new WeakMap<BaseAudioContext, Promise<void>>();

/**
 * Enregistre le son qui passe par un nœud audio (la sortie du studio ou du catalogue)
 * et produit un fichier WAV. Une instance par panneau d'enregistrement.
 */
export class AudioRecorder {
  readonly recording = signal(false);
  readonly seconds = signal(0);
  /** Durée maximale (secondes) pour que le fichier reste sous les 25 Mo de l'API. */
  readonly limit = signal(0);

  private chunks: Float32Array[][] = [];
  private frames = 0;
  private finish?: () => void;

  /**
   * Démarre l'enregistrement de `source`. La promesse est résolue à l'arrêt
   * (bouton, durée maximale ou `stop()`) avec le WAV, ou `null` si rien n'a été capté.
   */
  async start(source: AudioNode): Promise<Blob | null> {
    if (this.recording()) return null;
    const context = source.context;
    let loaded = recorderModules.get(context);
    if (!loaded) {
      const url = URL.createObjectURL(new Blob([RECORDER_WORKLET], { type: 'text/javascript' }));
      loaded = context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
      recorderModules.set(context, loaded);
    }
    await loaded;

    const limit = maxRecordingSeconds(context.sampleRate, RECORD_CHANNELS);
    const maxFrames = limit * context.sampleRate;
    this.chunks = [];
    this.frames = 0;
    this.seconds.set(0);
    this.limit.set(limit);

    // Toujours en stéréo : un son mono est recopié sur les deux canaux.
    const node = new AudioWorkletNode(context, 'gpc-recorder', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: RECORD_CHANNELS,
      channelCountMode: 'explicit',
      channelInterpretation: 'speakers',
    });
    // Sortie muette vers les haut-parleurs : garantit que le navigateur fait tourner le module.
    const sink = new GainNode(context, { gain: 0 });
    source.connect(node);
    node.connect(sink).connect(context.destination);
    this.recording.set(true);

    return new Promise<Blob | null>((resolve) => {
      this.finish = () => {
        node.port.onmessage = null;
        node.disconnect();
        sink.disconnect();
        try {
          source.disconnect(node);
        } catch {
          // La source a déjà été débranchée (son coupé pendant l'enregistrement).
        }
        this.finish = undefined;
        this.recording.set(false);
        const { frames, chunks } = this;
        this.chunks = [];
        if (frames === 0) {
          resolve(null);
          return;
        }
        const wav = encodeWav(joinChunks(chunks, RECORD_CHANNELS), context.sampleRate);
        console.debug('[AudioRecorder] Enregistrement terminé', (frames / context.sampleRate).toFixed(1), 's');
        resolve(new Blob([wav], { type: 'audio/wav' }));
      };

      node.port.onmessage = (event: MessageEvent<Float32Array[]>) => {
        const block = event.data;
        const length = block[0]?.length ?? 0;
        if (length === 0) return;
        this.chunks.push(block);
        this.frames += length;
        const seconds = Math.floor(this.frames / context.sampleRate);
        if (seconds !== this.seconds()) this.seconds.set(seconds);
        if (this.frames >= maxFrames) this.finish?.();
      };
    });
  }

  /** Arrête l'enregistrement : la promesse de `start()` reçoit le fichier. */
  stop(): void {
    this.finish?.();
  }
}
