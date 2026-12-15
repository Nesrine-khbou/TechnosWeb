import { Component, computed, inject, input, output } from '@angular/core';
import { ParameterState, WamPluginKind } from '../../shared/models/wam-plugin.model';
import { StudioAudioService } from '../../shared/services/studio-audio.service';
import { formatParameter, parameterLabel, parameterMax, parameterMin, parameterStep } from '../../shared/utils/wam-plugin';
import { IconComponent } from '../icon/icon';

/** Réglages de l'objet sélectionné sur la table : on/off et curseurs du plugin. */
@Component({
  selector: 'app-studio-inspector',
  imports: [IconComponent],
  templateUrl: './studio-inspector.html',
  styleUrl: './studio-inspector.css',
})
export class StudioInspectorComponent {
  readonly engine = inject(StudioAudioService);

  readonly itemId = input<string | null>(null);
  readonly title = input('');
  readonly kind = input<WamPluginKind>('effect');
  readonly enabled = input(true);
  /** Position de l'effet dans la chaîne (1 = premier traversé), 0 pour un instrument. */
  readonly position = input(0);
  readonly enabledChange = output<boolean>();

  readonly state = computed(() => {
    const id = this.itemId();
    return id ? (this.engine.states()[id] ?? null) : null;
  });

  readonly formatParameter = formatParameter;
  readonly parameterLabel = parameterLabel;
  readonly parameterMin = parameterMin;
  readonly parameterMax = parameterMax;
  readonly parameterStep = parameterStep;

  onToggle(event: Event): void {
    const checkbox = event.target;
    if (checkbox instanceof HTMLInputElement) this.enabledChange.emit(checkbox.checked);
  }

  onParameterInput(state: ParameterState, event: Event): void {
    const id = this.itemId();
    const target = event.target;
    if (!id || !(target instanceof HTMLInputElement)) return;
    const value = target.type === 'checkbox' ? (target.checked ? 1 : 0) : Number(target.value);
    if (Number.isFinite(value)) this.engine.setParameter(id, state.info.id, value);
  }

  reset(): void {
    const id = this.itemId();
    if (id) this.engine.resetParameters(id);
  }
}
