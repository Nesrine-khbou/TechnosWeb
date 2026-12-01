import { Routes } from '@angular/router';
import { authGuard } from './shared/guards/auth.guard';
import { LoginPageComponent } from './components/login-page/login-page';
import { ProfilePageComponent } from './components/profile-page/profile-page';
import { RegisterPageComponent } from './components/register-page/register-page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'catalogue' },
  { path: 'login', component: LoginPageComponent },
  { path: 'register', component: RegisterPageComponent },
  { path: 'profile', component: ProfilePageComponent, canActivate: [authGuard] },
  {
    path: 'catalogue',
    loadComponent: () =>
      import('./components/catalogue-page/catalogue-page').then((module) => module.CataloguePageComponent),
  },
  {
    path: 'studio',
    loadComponent: () =>
      import('./components/studio-page/studio-page').then((module) => module.StudioPageComponent),
  },
  {
    path: 'tracks',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./components/tracks-page/tracks-page').then((module) => module.TracksPageComponent),
  },
  { path: '**', redirectTo: 'catalogue' },
];
