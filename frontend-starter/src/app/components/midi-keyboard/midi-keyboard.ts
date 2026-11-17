import { Component, computed, DestroyRef, inject, output, signal } from '@angular/core';
import { buildKeys, noteForCode, noteName, shiftOctave } from '../../shared/utils/midi';

const KEY_COUNT = 17;

/** Petit clavier de piano : souris/tactile ou clavier d'ordinateur. Émet des notes MIDI. */
@Component({
  selector: 'app-midi-keyboard',
  templateUrl: './midi-keyboard.html',
  styleUrl: './midi-keyboard.css',
  host: {
    '(window:keydown)': 'onComputerKeyDown($event)',
    '(window:keyup)': 'onComputerKeyUp($event)',
    '(window:blur)': 'releaseAll()',
  },
})
export class MidiKeyboardComponent {
  readonly noteOn = output<number>();
  readonly noteOff = output<number>();

  readonly baseNote = signal(48);
  readonly pressed = signal<ReadonlySet<number>>(new Set());
  readonly keys = computed(() => buildKeys(this.baseNote(), KEY_COUNT));
  readonly rangeLabel = computed(() => `${noteName(this.baseNote())} – ${noteName(this.baseNote() + KEY_COUNT - 1)}`);
  /** Lettres affichées sur les touches, selon la disposition réelle du clavier si le navigateur la donne. */
  readonly keyLabels = signal<ReadonlyMap<string, string>>(new Map());

  constructor() {
    void this.loadKeyboardLayout();
    // Un output ne peut plus émettre après destruction : le studio coupe déjà le plugin à ce moment-là.
    inject(DestroyRef).onDestroy(() => this.pressed.set(new Set()));
  }

  press(note: number): void {
    if (this.pressed().has(note)) return;
    this.pressed.update((notes) => new Set(notes).add(note));
    this.noteOn.emit(note);
  }

  release(note: number): void {
    if (!this.pressed().has(note)) return;
    this.pressed.update((notes) => {
      const next = new Set(notes);
      next.delete(note);
      return next;
    });
    this.noteOff.emit(note);
  }

  releaseAll(): void {
    for (const note of this.pressed()) this.release(note);
  }

  changeOctave(direction: 1 | -1): void {
    this.releaseAll();
    this.baseNote.update((note) => shiftOctave(note, direction));
  }

  label(code: string | undefined): string {
    if (!code) return '';
    return this.keyLabels().get(code) ?? code.replace('Key', '');
  }

  onComputerKeyDown(event: KeyboardEvent): void {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || this.isTyping(event)) return;
    const note = noteForCode(event.code, this.baseNote());
    if (note === null) return;
    event.preventDefault();
    this.press(note);
  }

  onComputerKeyUp(event: KeyboardEvent): void {
    const note = noteForCode(event.code, this.baseNote());
    if (note !== null) this.release(note);
  }

  /** Ne pas jouer de note quand on écrit dans un champ (recherche, etc.). */
  private isTyping(event: KeyboardEvent): boolean {
    const target = event.target;
    return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
  }

  private async loadKeyboardLayout(): Promise<void> {
    const keyboard = (navigator as Navigator & {
      keyboard?: { getLayoutMap(): Promise<ReadonlyMap<string, string>> };
    }).keyboard;
    try {
      const layout = await keyboard?.getLayoutMap();
      if (layout) this.keyLabels.set(new Map([...layout].map(([code, key]) => [code, key.toUpperCase()])));
    } catch {
      // Disposition inconnue : on garde les lettres QWERTY par défaut.
    }
  }
}
