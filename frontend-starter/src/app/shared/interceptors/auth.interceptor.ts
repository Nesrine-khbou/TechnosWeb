import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { resolveApiUrl } from '../utils/api-url';

/** Adds the bearer token to protected API requests. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token();
  const apiRequest = request.clone({
    url: resolveApiUrl(request.url, window.gpcConfig?.apiBaseUrl ?? ''),
  });

  const authenticatedRequest = token
    ? apiRequest.clone({
        setHeaders: { Authorization: `Bearer ${token}` },
      })
    : apiRequest;

  return next(authenticatedRequest).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !request.url.includes('/api/auth/')) {
        auth.logout();
        void router.navigateByUrl('/login');
      }

      return throwError(() => error);
    }),
  );
};
