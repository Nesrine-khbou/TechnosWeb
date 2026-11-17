import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IconComponent } from '../icon/icon';
import { AuthService } from '../../shared/services/auth.service';
import { extractApiErrorMessage } from '../../shared/utils/auth-error';

@Component({
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './login-page.html',
  styleUrl: './login-page.css',
})
export class LoginPageComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly error = signal('');
  readonly showPassword = signal(false);
  readonly form = new FormGroup({
    email: new FormControl('demo@example.com', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('Demo1234!', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  submit(): void {
    if (this.form.invalid) {
      this.error.set('Veuillez remplir correctement le formulaire.');
      this.form.markAllAsTouched();
      return;
    }

    const values = this.form.getRawValue();
    this.auth.login(values.email, values.password).subscribe({
      next: () => {
        console.debug('[LoginPage] Connexion réussie');
        this.error.set('');
        void this.router.navigateByUrl('/tracks');
      },
      error: (error: unknown) => {
        console.error('[LoginPage] Échec de connexion', error);
        this.error.set(extractApiErrorMessage(error, 'Erreur de connexion.'));
      },
    });
  }
}
