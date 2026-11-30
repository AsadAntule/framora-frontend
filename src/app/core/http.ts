import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Adds the identity to every API call: the review token on client pages, otherwise the editor JWT.
 * A 401 on an editor call sends the user back to the login page.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!req.url.startsWith('/api/')) return next(req);

  let headers = req.headers;
  const review = auth.review;
  if (review) {
    headers = headers.set('X-Review-Token', review);
  } else if (auth.token) {
    headers = headers.set('Authorization', 'Bearer ' + auth.token);
  }
  return next(req.clone({ headers })).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !review && auth.token && !req.url.includes('/api/auth/login')) {
        auth.sessionExpired();
      }
      return throwError(() => err);
    }),
  );
};

export interface ApiErrorInfo {
  message: string;
  fieldErrors: Record<string, string>;
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Project title',
  clientName: 'Client name',
  deadline: 'Delivery deadline',
  includedRevisions: 'Included revisions',
  agreedAmount: 'Agreed price',
  currency: 'Currency',
  name: 'Name',
  email: 'Email',
  password: 'Password',
  text: 'Text',
  timestampMs: 'Timestamp',
  reason: 'Reason',
  reference: 'Payment reference',
};

function sanitizeUserMessage(detail: unknown): string | null {
  if (typeof detail !== 'string' || !detail.trim()) return null;
  const trimmed = detail.trim();
  if (/no static resource|exception|stacktrace|servlet|request part|method '.*' is not supported/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/** Parses RFC 7807 ProblemDetail errors, including per-field validation errors. */
export function parseApiError(err: unknown): ApiErrorInfo {
  const e = err as HttpErrorResponse;
  if (e?.status === 0) {
    return { message: 'Cannot reach the server. Please check your connection and try again.', fieldErrors: {} };
  }
  if (e?.status === 413) {
    return { message: 'The file is too large.', fieldErrors: {} };
  }

  const rawErrors = e?.error?.errors;
  const fieldErrors: Record<string, string> = {};
  if (rawErrors && typeof rawErrors === 'object' && !Array.isArray(rawErrors)) {
    for (const [key, val] of Object.entries(rawErrors)) {
      if (typeof val === 'string' && val.trim()) {
        fieldErrors[key] = val.trim();
      }
    }
  }

  const detail = sanitizeUserMessage(e?.error?.detail);
  const entries = Object.entries(fieldErrors);
  if (entries.length > 0) {
    const firstLabel = FIELD_LABELS[entries[0][0]] ?? entries[0][0];
    const summary = entries.length === 1
      ? `${firstLabel}: ${entries[0][1]}`
      : 'Please check the highlighted fields.';
    return { message: summary, fieldErrors };
  }

  if (detail) {
    return { message: detail, fieldErrors };
  }
  return { message: 'Something went wrong. Please try again.', fieldErrors };
}

/** Pulls the plain-language message out of the server's problem document. */
export function errorMessage(err: unknown): string {
  return parseApiError(err).message;
}

export const editorGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  auth.setReviewToken(null);
  if (auth.isLoggedIn) return true;
  return router.createUrlTree(['/login']);
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  auth.setReviewToken(null);
  if (auth.isLoggedIn && auth.role === 'ADMIN') return true;
  return router.createUrlTree([auth.isLoggedIn ? '/projects' : '/login']);
};

export const landingGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isLoggedIn) {
    return router.createUrlTree([auth.role === 'ADMIN' ? '/admin' : '/projects']);
  }
  return true;
};
