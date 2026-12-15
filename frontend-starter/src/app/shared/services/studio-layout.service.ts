import { effect, Injectable, signal } from '@angular/core';
import { parseLayout, StudioItem } from '../utils/studio-layout';

const STORAGE_KEY = 'gpc_studio_layout';

function readStoredLayout(): StudioItem[] {
  try {
    return parseLayout(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Stockage bloqué (navigation privée…) : on part d'une table vide.
    return [];
  }
}

/**
 * Objets posés sur la table de studio. La disposition est gardée dans le
 * navigateur (localStorage) : on la retrouve en revenant sur la page.
 * L'ordre du tableau est l'ordre d'empilement (le dernier est au premier plan).
 */
@Injectable({ providedIn: 'root' })
export class StudioLayoutService {
  readonly items = signal<StudioItem[]>(readStoredLayout());

  constructor() {
    effect(() => {
      const items = this.items();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      } catch (error) {
        console.error('[StudioLayout] Sauvegarde impossible', error);
      }
    });
  }

  add(title: string, x: number, y: number): StudioItem {
    const item: StudioItem = { id: crypto.randomUUID(), title, x, y, scale: 1, rotation: 0, enabled: true };
    this.items.update((items) => [...items, item]);
    return item;
  }

  update(id: string, changes: Partial<Omit<StudioItem, 'id' | 'title'>>): void {
    this.items.update((items) => items.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  /** Place l'objet au premier plan (fin du tableau). */
  bringToFront(id: string): void {
    this.items.update((items) => {
      const item = items.find((entry) => entry.id === id);
      return item ? [...items.filter((entry) => entry.id !== id), item] : items;
    });
  }

  remove(id: string): void {
    this.items.update((items) => items.filter((item) => item.id !== id));
  }

  clear(): void {
    this.items.set([]);
  }
}
