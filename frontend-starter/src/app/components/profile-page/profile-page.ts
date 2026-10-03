import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../shared/services/auth.service';
import { extractApiErrorMessage } from '../../shared/utils/auth-error';

@Component({
  imports: [ReactiveFormsModule],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
})
export class ProfilePageComponent {
  readonly auth = inject(AuthService);
  readonly error = signal('');
  readonly success = signal('');
  readonly saving = signal(false);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2)] }),
  });

  // Le bouton n'est actif que si le nom saisi diffère du nom actuel.
  private readonly name = toSignal(this.form.controls.name.valueChanges, { initialValue: '' });
  readonly unchanged = computed(() => this.name().trim() === (this.auth.currentUser()?.name ?? ''));

  constructor() {
    this.load();
  }

  load(): void {
    this.auth.profile().subscribe({
      next: (user) => {
        console.debug('[ProfilePage] Profil chargé', user.id);
        this.error.set('');
        this.form.setValue({ name: user.name });
      },
      error: (error: unknown) => {
        console.error('[ProfilePage] Chargement impossible', error);
        this.error.set(extractApiErrorMessage(error, 'Impossible de charger votre profil.'));
      },
    });
  }

  save(): void {
    if (this.saving()) return;
    this.success.set('');

    if (this.form.invalid || !this.form.getRawValue().name.trim()) {
      this.error.set('Le nom doit contenir au moins 2 caractères.');
      this.form.markAllAsTouched();
      return;
    }

    const name = this.form.getRawValue().name.trim();
    this.saving.set(true);
    this.auth.update(name).subscribe({
      next: (user) => {
        console.debug('[ProfilePage] Profil enregistré', user.id);
        this.saving.set(false);
        this.error.set('');
        this.success.set('Votre nom a été mis à jour.');
        this.form.setValue({ name: user.name });
      },
      error: (error: unknown) => {
        console.error('[ProfilePage] Enregistrement impossible', error);
        this.saving.set(false);
        this.error.set(extractApiErrorMessage(error, 'Impossible de modifier votre profil.'));
      },
    });
  }
}
