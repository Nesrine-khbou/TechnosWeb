import { computed, Directive, inject, input, signal } from '@angular/core';
import { WamControl } from '../models/wam-catalogue.model';
import { WamControlHost } from '../services/wam-control-host';
import { WamSessionService } from '../services/wam-session.service';
import { dragNormalized, knobAngle, parameterLabel, formatParameter } from '../utils/wam-plugin';

const KEY_STEP = 0.05;
const WHEEL_STEP = 0.03;

/**
 * Bouton dessiné de l'objet que l'on peut toucher :
 * - toucher le bouton prévient la session (le studio produit alors le son) ;
 * - une fois le plugin prêt, glisser vers le haut/bas, la molette ou les flèches modifient le réglage.
 * Expose la position (0 → 1) en variable CSS `--value` et l'angle en `--angle`.
 */
@Directive({
  selector: '[appWamControl]',
  host: {
    '[class.interactive]': 'touchable()',
    '[class.dragging]': 'held()',
    '[style.--value]': 'position()',
    '[style.--angle]': 'angle()',
    '[attr.tabindex]': 'touchable() ? 0 : null',
    '[attr.role]': 'active() ? "slider" : touchable() ? "button" : null',
    '[attr.aria-label]': 'touchable() ? label() : null',
    '[attr.aria-valuemin]': 'active() ? 0 : null',
    '[attr.aria-valuemax]': 'active() ? 100 : null',
    '[attr.aria-valuenow]': 'active() ? percent() : null',
    '[attr.aria-valuetext]': 'active() ? valueText() : null',
    '[attr.title]': 'touchable() ? (active() ? label() + " : " + valueText() : "Toucher pour entendre l’objet") : null',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerEnd($event)',
    '(pointercancel)': 'onPointerEnd($event)',
    '(wheel)': 'onWheel($event)',
    '(keydown)': 'onKeyDown($event)',
    '(keyup)': 'onKeyUp($event)',
  },
})
export class WamControlDirective {
  /** Hôte donné par le gabarit (studio : un par objet de la table)… */
  readonly hostInput = input<WamControlHost | null>(null, { alias: 'appWamControlHost' });
  /** …sinon celui fourni par la page (catalogue : `WamSessionService`). */
  private readonly injectedHost: WamControlHost | null =
    inject(WamControlHost, { optional: true }) ?? inject(WamSessionService, { optional: true });
  private readonly session = computed(() => this.hostInput() ?? this.injectedHost);
  readonly control = input.required<WamControl>({ alias: 'appWamControl' });

  readonly target = computed(() => {
    const target = this.control().values['Target'];
    return typeof target === 'string' ? target.trim() : '';
  });
  /** Bouton relié à un réglage du plugin : on peut le toucher, même avant le chargement. */
  readonly touchable = computed(() => this.target() !== '' && this.session() !== null);
  private readonly state = computed(() => this.session()?.parameters().find((item) => item.info.id === this.target()));
  readonly position = computed(() => this.session()?.positions().get(this.target()) ?? null);
  /** Plugin chargé et réglage trouvé : le bouton peut tourner. */
  readonly active = computed(() => this.position() !== null);
  readonly angle = computed(() => {
    const position = this.position();
    return position === null ? null : `${knobAngle(position)}deg`;
  });
  readonly percent = computed(() => Math.round((this.position() ?? 0) * 100));
  readonly label = computed(() => {
    const state = this.state();
    return state ? parameterLabel(state.info) : parameterLabel({ id: this.target() });
  });
  readonly valueText = computed(() => {
    const state = this.state();
    return state ? formatParameter(state.info, state.value) : '';
  });
  readonly held = signal(false);

  private dragStartY = 0;
  /** `null` tant que le plugin charge : le glissement démarre dès qu'il est prêt. */
  private dragStartPosition: number | null = null;

  onPointerDown(event: PointerEvent): void {
    if (!this.touchable() || !(event.currentTarget instanceof HTMLElement)) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    this.dragStartY = event.clientY;
    this.dragStartPosition = this.position();
    this.held.set(true);
    this.session()?.press();
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.held()) return;
    if (this.dragStartPosition === null) {
      // Le plugin vient d'être prêt pendant que le doigt est posé : on part d'ici.
      this.dragStartPosition = this.position();
      this.dragStartY = event.clientY;
      return;
    }
    this.session()?.setPosition(this.target(), dragNormalized(this.dragStartPosition, this.dragStartY - event.clientY));
  }

  onPointerEnd(event: PointerEvent): void {
    if (!this.held()) return;
    this.held.set(false);
    this.session()?.release();
    if (event.currentTarget instanceof HTMLElement && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  onWheel(event: WheelEvent): void {
    const position = this.position();
    if (position === null) return;
    event.preventDefault();
    event.stopPropagation();
    this.move(position, event.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!this.touchable()) return;
    // Entrée / Espace = toucher le bouton au clavier.
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) this.session()?.press();
      return;
    }
    const position = this.position();
    if (position === null) return;
    const steps: Record<string, number> = {
      ArrowUp: KEY_STEP, ArrowRight: KEY_STEP, ArrowDown: -KEY_STEP, ArrowLeft: -KEY_STEP,
      PageUp: 0.2, PageDown: -0.2, Home: -1, End: 1,
    };
    const step = steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    this.move(position, step);
  }

  onKeyUp(event: KeyboardEvent): void {
    if (this.touchable() && (event.key === 'Enter' || event.key === ' ')) this.session()?.release();
  }

  private move(position: number, delta: number): void {
    this.session()?.setPosition(this.target(), Math.min(1, Math.max(0, position + delta)));
  }
}
