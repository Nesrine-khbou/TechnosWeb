import { Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NgStyle } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { WamControl, WamDescriptor, WamPreset } from '../../shared/models/wam-catalogue.model';
import { WamCatalogueService } from '../../shared/services/wam-catalogue.service';
import { WamSceneRenderer } from '../../shared/services/wam-scene-renderer';

type PreviewMode = '2d' | '3d';

function colorValue(values: Record<string, unknown>, key: string, fallback: string): string {
  const value = values[key];
  return typeof value === 'string' ? value : fallback;
}

function valueText(values: Record<string, unknown>, key: string, fallback = ''): string {
  const value = values[key];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback;
}

function safeColor(value: string, fallback: string): string {
  return /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value) ? value : fallback;
}

function shapePath(shape: string | undefined, modifier: string | undefined, strength: number | undefined): string {
  const normalizedShape = (shape ?? 'rectangle').toLowerCase();
  if (normalizedShape === 'circle') return 'M50 3 A47 47 0 1 1 49.99 3 Z';

  const points = normalizedShape === 'hexagon'
    ? [[25, 3], [75, 3], [98, 50], [75, 97], [25, 97], [2, 50]]
    : normalizedShape === 'octagon'
      ? [[30, 2], [70, 2], [98, 30], [98, 70], [70, 98], [30, 98], [2, 70], [2, 30]]
      : [[2, 2], [98, 2], [98, 98], [2, 98]];

  const amount = Math.max(0, Math.min(0.5, strength ?? 0.25));
  const adjusted = points.map(([x, y]) => {
    if (modifier !== 'down_wide' && modifier !== 'up_wide') return `${x},${y}`;
    const direction = modifier === 'down_wide' ? 1 : -1;
    const horizontal = x < 50 ? -1 : 1;
    const offset = (y - 50) * amount * direction * horizontal;
    return `${x + offset},${y}`;
  });
  return `M${adjusted.map((point) => point.replace(',', ' ')).join(' L')} Z`;
}

@Component({
  selector: 'app-catalogue-page',
  imports: [NgStyle],
  templateUrl: './catalogue-page.html',
  styleUrl: './catalogue-page.css',
})
export class CataloguePageComponent {
  private readonly catalogueService = inject(WamCatalogueService);
  private readonly renderer = new WamSceneRenderer();
  private readonly sceneCanvas = viewChild<ElementRef<HTMLCanvasElement>>('sceneCanvas');

  readonly presets = signal<WamPreset[]>([]);
  readonly selectedTitle = signal('');
  readonly search = signal('');
  readonly mode = signal<PreviewMode>('2d');
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly renderError = signal('');
  readonly filteredPresets = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.presets().filter((preset) => preset.title.toLocaleLowerCase().includes(query));
  });
  readonly selectedPreset = computed(() => this.presets().find((preset) => preset.title === this.selectedTitle()));

  readonly controlValue = colorValue;
  readonly valueText = valueText;
  readonly safeColor = safeColor;

  constructor() {
    this.loadCatalogue();
    effect(() => {
      const mode = this.mode();
      const preset = this.selectedPreset();
      const canvas = this.sceneCanvas();
      this.renderer.dispose();
      this.renderError.set('');

      if (mode === '3d' && preset && canvas) {
        void this.renderer.render(canvas.nativeElement, preset.descriptor, (message) => {
          this.renderError.set(message);
        }).catch((error: unknown) => {
          console.error('[CataloguePage] Rendu 3D impossible', error);
          this.renderError.set(this.errorMessage(error, 'Impossible de générer la prévisualisation 3D.'));
        });
      }
    });
    inject(DestroyRef).onDestroy(() => this.renderer.dispose());
  }

  loadCatalogue(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.catalogueService.load().subscribe({
      next: (presets) => {
        this.presets.set(presets);
        this.selectedTitle.set(presets[0]?.title ?? '');
        this.loading.set(false);
        console.debug('[CataloguePage] Préréglages chargés', presets.length);
      },
      error: (error: unknown) => {
        console.error('[CataloguePage] Chargement du catalogue impossible', error);
        this.loadError.set(this.errorMessage(error, 'Impossible de charger le catalogue de préréglages.'));
        this.loading.set(false);
      },
    });
  }

  selectPreset(preset: WamPreset): void {
    this.selectedTitle.set(preset.title);
  }

  setMode(mode: PreviewMode): void {
    this.mode.set(mode);
  }

  onSearchInput(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) this.search.set(input.value);
  }

  controlStyle(control: WamControl): Record<string, string> {
    return {
      left: `${control.x * 100}%`,
      top: `${control.y * 100}%`,
      width: `${control.width * 100}%`,
      height: `${control.height * 100}%`,
      '--base-color': safeColor(colorValue(control.values, 'Base Color', '#303638'), '#303638'),
      '--accent-color': safeColor(
        colorValue(control.values, 'Color', colorValue(control.values, 'Cursor Color', '#e4c64f')),
        '#e4c64f',
      ),
      '--low-color': safeColor(colorValue(control.values, 'Low Color', '#303638'), '#303638'),
      '--high-color': safeColor(colorValue(control.values, 'High Color', '#e4c64f'), '#e4c64f'),
      '--shape-top': safeColor(colorValue(control.values, 'Shape/Top Color', '#aaaaaa'), '#aaaaaa'),
      '--shape-bottom': safeColor(colorValue(control.values, 'Shape/Bottom Color', '#888888'), '#888888'),
      '--shape-outline': safeColor(colorValue(control.values, 'Shape/Outline Color', '#222222'), '#222222'),
    };
  }

  isImageUrl(value: string | undefined): boolean {
    return !!value && /^https?:\/\//i.test(value);
  }

  padPath(descriptor: WamDescriptor): string {
    return shapePath(descriptor.shape, descriptor.modifier, descriptor.modifier_strength);
  }

  shapeForControl(control: WamControl, prefix = 'Shape/'): string {
    return shapePath(
      valueText(control.values, `${prefix}Shape`, 'circle'),
      valueText(control.values, `${prefix}Modifier`, 'normal'),
      Number(control.values[`${prefix}Modifier Strength`] ?? 0.25),
    );
  }

  outlineWidth(control: WamControl): number {
    const width = control.values['Shape/Outline Width'];
    return typeof width === 'number' && Number.isFinite(width) ? Math.max(0, width * 18) : 0;
  }

  onPadImageError(): void {
    this.renderError.set('L’image de face du préréglage n’a pas pu être chargée.');
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;
      if (
        typeof body === 'object' &&
        body !== null &&
        'message' in body &&
        typeof body.message === 'string'
      ) {
        return body.message;
      }
      if (error.status === 0 || error.status === 502) {
        return 'L’API est inaccessible. Vérifiez que le backend est démarré.';
      }
    }
    if (error instanceof Error && error.message) return error.message;
    return fallback;
  }
}
