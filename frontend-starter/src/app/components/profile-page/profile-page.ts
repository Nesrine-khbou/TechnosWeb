import { Component, inject, signal } from '@angular/core';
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

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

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
    if (this.form.invalid) {
      this.error.set('Le nom ne peut pas être vide.');
      this.form.markAllAsTouched();
      return;
    }

    const name = this.form.getRawValue().name.trim();
    this.auth.update(name).subscribe({
      next: (user) => {
        console.debug('[ProfilePage] Profil enregistré', user.id);
        this.error.set('');
      },
      error: (error: unknown) => {
        console.error('[ProfilePage] Enregistrement impossible', error);
        this.error.set(extractApiErrorMessage(error, 'Impossible de modifier votre profil.'));
      },
    });
  }
}
