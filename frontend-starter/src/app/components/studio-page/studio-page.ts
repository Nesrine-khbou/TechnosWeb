import { Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { WamPreset } from '../../shared/models/wam-catalogue.model';
import { WamPluginKind } from '../../shared/models/wam-plugin.model';
import { StudioAudioEntry, StudioAudioService } from '../../shared/services/studio-audio.service';
import { WamControlHost } from '../../shared/services/wam-control-host';
import { StudioLayoutService } from '../../shared/services/studio-layout.service';
import { WamCatalogueService } from '../../shared/services/wam-catalogue.service';
import {
  clampPosition,
  defaultPlacement,
  GRID_STEP,
  itemSize,
  MAX_SCALE,
  MIN_SCALE,
  nextRotation,
  nextScale,
  Size,
  snap,
  StudioItem,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from '../../shared/utils/studio-layout';
import { Box, chainCables, OUTPUT_JACK, signalChain, TRACK_JACK } from '../../shared/utils/studio-chain';
import { fromNormalized, pluginKind, toNormalized } from '../../shared/utils/wam-plugin';
import { IconComponent } from '../icon/icon';
import { StudioConsoleComponent } from '../studio-console/studio-console';
import { StudioInspectorComponent } from '../studio-inspector/studio-inspector';
import { WamPadComponent } from '../wam-pad/wam-pad';

type KindFilter = 'all' | 'effect' | 'instrument';

/** Objet posé sur la table, avec son préréglage et sa taille calculée. */
interface PlacedItem {
  item: StudioItem;
  preset: WamPreset;
  size: Size;
}

const KIND_LABELS: Record<WamPluginKind, string> = { effect: 'Effet', instrument: 'Instrument', other: 'Générateur' };
/** Type de données transporté pendant un glisser-déposer depuis l'étagère. */
const DRAG_TYPE = 'application/x-wam-preset';

/**
 * Page Studio : on choisit des objets du catalogue et on les dispose sur une table,
 * comme du matériel dans un vrai studio (déplacer, agrandir, pivoter, empiler).
 */
@Component({
  selector: 'app-studio-page',
  imports: [IconComponent, WamPadComponent, StudioConsoleComponent, StudioInspectorComponent],
  templateUrl: './studio-page.html',
  styleUrl: './studio-page.css',
  providers: [StudioAudioService],
})
export class StudioPageComponent {
  private readonly catalogueService = inject(WamCatalogueService);
  readonly layout = inject(StudioLayoutService);
  readonly engine = inject(StudioAudioService);
  private readonly table = viewChild<ElementRef<HTMLElement>>('table');

  readonly presets = signal<WamPreset[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly search = signal('');
  readonly kindFilter = signal<KindFilter>('all');
  readonly snapEnabled = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly draggingId = signal<string | null>(null);
  readonly dropActive = signal(false);

  readonly kindOptions: { value: KindFilter; label: string }[] = [
    { value: 'all', label: 'Tous' },
    { value: 'effect', label: 'Effets' },
    { value: 'instrument', label: 'Instruments' },
  ];

  private readonly presetsByTitle = computed(() => new Map(this.presets().map((preset) => [preset.title, preset])));

  readonly filteredPresets = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const kind = this.kindFilter();
    return this.presets().filter(
      (preset) =>
        preset.title.toLocaleLowerCase().includes(query) &&
        (kind === 'all' || pluginKind(preset.descriptor) === kind),
    );
  });

  /** Objets de la table dont le préréglage existe encore dans le catalogue. */
  readonly placed = computed<PlacedItem[]>(() =>
    this.layout.items().flatMap((item) => {
      const preset = this.presetsByTitle().get(item.title);
      return preset ? [{ item, preset, size: itemSize(preset.descriptor, item.scale) }] : [];
    }),
  );

  readonly selected = computed(() => this.placed().find((entry) => entry.item.id === this.selectedId()) ?? null);
  readonly countOnTable = computed(() => {
    const counts = { effect: 0, instrument: 0 };
    for (const { preset } of this.placed()) {
      const kind = pluginKind(preset.descriptor);
      if (kind !== 'other') counts[kind] += 1;
    }
    return counts;
  });

  /** Chaîne du signal : effets triés de gauche à droite d'après le centre de l'objet. */
  readonly chain = computed(() =>
    signalChain(
      this.placed().map(({ item, preset, size }) => ({
        id: item.id,
        kind: pluginKind(preset.descriptor),
        centerX: item.x + size.width / 2,
      })),
    ),
  );

  /** Câbles dessinés sur la table (repère 1600 × 1000, comme les objets). */
  readonly cables = computed(() => {
    const boxes = new Map<string, Box>(
      this.placed().map(({ item, size }) => [item.id, { x: item.x, y: item.y, width: size.width, height: size.height }]),
    );
    return chainCables(this.chain(), boxes);
  });

  readonly hasInstruments = computed(() => this.chain().sources.length > 0);
  readonly tableWidth = TABLE_WIDTH;
  readonly tableHeight = TABLE_HEIGHT;
  readonly trackJack = TRACK_JACK;
  readonly outputJack = OUTPUT_JACK;

  /**
   * Ce que le moteur audio doit savoir. L'égalité personnalisée évite de recâbler
   * à chaque pixel de déplacement : seuls un ajout, un retrait, un on/off ou un
   * changement d'ordre des effets déclenchent une synchronisation.
   */
  private readonly audioPlan = computed(
    () => ({
      entries: this.placed().map<StudioAudioEntry>(({ item, preset }) => ({
        id: item.id,
        kind: pluginKind(preset.descriptor),
        url: preset.descriptor.wam_url,
        descriptor: preset.descriptor,
        enabled: item.enabled,
      })),
      order: this.chain().effects,
    }),
    {
      equal: (a, b) =>
        a.order.join() === b.order.join() &&
        a.entries.map((e) => `${e.id}:${e.enabled}`).join() === b.entries.map((e) => `${e.id}:${e.enabled}`).join(),
    },
  );

  readonly minScale = MIN_SCALE;
  readonly maxScale = MAX_SCALE;

  /** Point de l'objet saisi par la souris, pour qu'il ne « saute » pas sous le curseur. */
  private grabOffset = { x: 0, y: 0 };

  constructor() {
    // Studio allumé : le graphe audio suit la table (ajouts, retraits, on/off, ordre).
    effect(() => {
      const plan = this.audioPlan();
      if (this.engine.powered()) untracked(() => this.engine.sync(plan.entries, plan.order));
    });
    inject(DestroyRef).onDestroy(() => this.engine.powerOff());

    this.catalogueService.load().subscribe({
      next: (presets) => {
        this.presets.set(presets);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        console.error('[StudioPage] Chargement du catalogue impossible', error);
        this.loadError.set(
          error instanceof HttpErrorResponse && (error.status === 0 || error.status === 502)
            ? 'Le catalogue est inaccessible. Vérifiez que le backend est démarré.'
            : 'Impossible de charger le catalogue.',
        );
        this.loading.set(false);
      },
    });
  }

  kindOf(preset: WamPreset): WamPluginKind {
    return pluginKind(preset.descriptor);
  }

  kindLabel(preset: WamPreset): string {
    return KIND_LABELS[this.kindOf(preset)];
  }

  onSearchInput(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) this.search.set(input.value);
  }

  /** Style d'un objet sur la table : positions en % du repère fixe de la table. */
  itemStyle({ item, size }: PlacedItem): Record<string, string> {
    return {
      left: `${(item.x / TABLE_WIDTH) * 100}%`,
      top: `${(item.y / TABLE_HEIGHT) * 100}%`,
      width: `${(size.width / TABLE_WIDTH) * 100}%`,
      transform: `rotate(${item.rotation}deg)`,
    };
  }

  // ---------- Ajout depuis l'étagère ----------

  /** Bouton « + » : pose l'objet en cascade en haut à gauche de la table. */
  addPreset(preset: WamPreset): void {
    const size = itemSize(preset.descriptor);
    const { x, y } = defaultPlacement(this.layout.items().length, size);
    this.select(this.layout.add(preset.title, x, y).id);
  }

  onPaletteDragStart(event: DragEvent, preset: WamPreset): void {
    event.dataTransfer?.setData(DRAG_TYPE, preset.title);
    event.dataTransfer?.setData('text/plain', preset.title);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
  }

  onTableDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.dropActive.set(true);
  }

  onTableDragLeave(event: DragEvent): void {
    // Ignorer les sorties vers un élément enfant de la table.
    if (event.relatedTarget instanceof Node && this.table()?.nativeElement.contains(event.relatedTarget)) return;
    this.dropActive.set(false);
  }

  /** Dépôt sur la table : l'objet est centré sous le curseur. */
  onTableDrop(event: DragEvent): void {
    this.dropActive.set(false);
    const title = event.dataTransfer?.getData(DRAG_TYPE);
    const preset = title ? this.presetsByTitle().get(title) : undefined;
    const point = this.toTableUnits(event.clientX, event.clientY);
    if (!preset || !point) return;
    event.preventDefault();

    const size = itemSize(preset.descriptor);
    const { x, y } = this.place(point.x - size.width / 2, point.y - size.height / 2, size);
    this.select(this.layout.add(preset.title, x, y).id);
  }

  // ---------- Déplacement des objets posés ----------

  onItemPointerDown(event: PointerEvent, placed: PlacedItem): void {
    if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return;
    const point = this.toTableUnits(event.clientX, event.clientY);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    this.grabOffset = { x: point.x - placed.item.x, y: point.y - placed.item.y };
    this.select(placed.item.id);
    this.draggingId.set(placed.item.id);
  }

  onItemPointerMove(event: PointerEvent, placed: PlacedItem): void {
    if (this.draggingId() !== placed.item.id) return;
    const point = this.toTableUnits(event.clientX, event.clientY);
    if (!point) return;
    const { x, y } = this.place(point.x - this.grabOffset.x, point.y - this.grabOffset.y, placed.size);
    this.layout.update(placed.item.id, { x, y });
  }

  onItemPointerUp(event: PointerEvent): void {
    this.draggingId.set(null);
    if (event.currentTarget instanceof HTMLElement && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  /** Clavier sur un objet : flèches = déplacer, +/− = taille, R = pivoter, Suppr = retirer. */
  onItemKeyDown(event: KeyboardEvent, placed: PlacedItem): void {
    const step = event.shiftKey ? GRID_STEP * 4 : GRID_STEP;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      const { x, y } = clampPosition(placed.item.x + move[0], placed.item.y + move[1], placed.size);
      this.layout.update(placed.item.id, { x, y });
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      this.remove(placed);
    } else if (event.key === '+' || event.key === '=') {
      this.resize(placed, 1);
    } else if (event.key === '-') {
      this.resize(placed, -1);
    } else if (event.key.toLowerCase() === 'r') {
      this.rotate(placed, event.shiftKey ? -1 : 1);
    }
  }

  // ---------- Barre d'outils de l'objet sélectionné ----------

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  resize(placed: PlacedItem, direction: 1 | -1): void {
    const scale = nextScale(placed.item.scale, direction);
    const size = itemSize(placed.preset.descriptor, scale);
    // Agrandir autour du centre de l'objet, sans sortir de la table.
    const centerX = placed.item.x + placed.size.width / 2;
    const centerY = placed.item.y + placed.size.height / 2;
    const { x, y } = clampPosition(centerX - size.width / 2, centerY - size.height / 2, size);
    this.layout.update(placed.item.id, { scale, x, y });
  }

  rotate(placed: PlacedItem, direction: 1 | -1): void {
    this.layout.update(placed.item.id, { rotation: nextRotation(placed.item.rotation, direction) });
  }

  bringToFront(placed: PlacedItem): void {
    this.layout.bringToFront(placed.item.id);
  }

  remove(placed: PlacedItem): void {
    this.layout.remove(placed.item.id);
    if (this.selectedId() === placed.item.id) this.select(null);
  }

  clearTable(): void {
    if (this.layout.items().length === 0) return;
    if (!confirm('Retirer tous les objets de la table ?')) return;
    this.layout.clear();
    this.select(null);
  }

  /** Un hôte par objet de la table, créé une seule fois (les gabarits le relisent souvent). */
  private readonly controlHosts = new Map<string, WamControlHost>();

  /**
   * Relie les boutons dessinés d'un objet à son plugin : glisser un bouton règle le son,
   * le toucher sélectionne l'objet, allume le studio si besoin et fait sonner l'objet.
   */
  controlHost(id: string): WamControlHost {
    let host = this.controlHosts.get(id);
    if (host) return host;
    const engine = this.engine;
    const parameters = computed(() => engine.states()[id]?.parameters ?? []);
    host = {
      parameters,
      positions: computed(() => new Map(parameters().map(({ info, value }) => [info.id, toNormalized(info, value)]))),
      setPosition: (parameterId: string, position: number) => {
        const state = parameters().find((item) => item.info.id === parameterId);
        if (state) engine.setParameter(id, parameterId, fromNormalized(state.info, position));
      },
      press: () => {
        this.select(id);
        // Premier toucher, studio éteint : on l'allume (le geste autorise le son).
        if (!engine.powered()) void engine.powerOn();
        engine.pressItem(id, this.audioPlan().entries.find((entry) => entry.id === id)?.kind ?? 'other');
      },
      release: () => engine.releaseItem(),
    };
    this.controlHosts.set(id, host);
    return host;
  }

  /** Position d'un effet dans la chaîne (1 = premier traversé), 0 sinon. */
  chainPosition(id: string): number {
    return this.chain().effects.indexOf(id) + 1;
  }

  /** État du plugin d'un objet, pour le voyant (chargement tant que le moteur ne l'a pas vu). */
  unitStatus(id: string): string {
    const states: Partial<Record<string, { status: string }>> = this.engine.states();
    return states[id]?.status ?? 'loading';
  }

  setEnabled(id: string, enabled: boolean): void {
    this.layout.update(id, { enabled });
  }

  // ---------- Conversions ----------

  /** Position écran (pixels) → position dans le repère de la table (unités). */
  private toTableUnits(clientX: number, clientY: number): { x: number; y: number } | null {
    const element = this.table()?.nativeElement;
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * TABLE_WIDTH,
      y: ((clientY - rect.top) / rect.height) * TABLE_HEIGHT,
    };
  }

  /** Applique la grille magnétique (si activée) puis garde l'objet sur la table. */
  private place(x: number, y: number, size: Size): { x: number; y: number } {
    return this.snapEnabled() ? clampPosition(snap(x), snap(y), size) : clampPosition(x, y, size);
  }
}
