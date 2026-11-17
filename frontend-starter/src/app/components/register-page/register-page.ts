import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IconComponent } from '../icon/icon';
import { AuthService } from '../../shared/services/auth.service';
import { extractApiErrorMessage } from '../../shared/utils/auth-error';
import { passwordStrength } from '../../shared/utils/password-strength';

@Component({
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './register-page.html',
  styleUrl: './register-page.css',
})
export class RegisterPageComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly error = signal('');
  readonly showPassword = signal(false);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }),
  });

  // toSignal transforme les frappes du champ en Signal ; computed recalcule la force à chaque changement.
  private readonly password = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });
  readonly strength = computed(() => passwordStrength(this.password()));

  submit(): void {
    if (this.form.invalid) {
      this.error.set('Veuillez vérifier les informations saisies.');
      this.form.markAllAsTouched();
      return;
    }

    const values = this.form.getRawValue();
    this.auth.register(values.name, values.email, values.password).subscribe({
      next: () => {
        console.debug('[RegisterPage] Inscription réussie');
        this.error.set('');
        void this.router.navigateByUrl('/profile');
      },
      error: (error: unknown) => {
        console.error('[RegisterPage] Échec de l’inscription', error);
        this.error.set(extractApiErrorMessage(error, 'Erreur d’inscription.'));
      },
    });
  }
}
