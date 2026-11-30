import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { AuthResponse, Role, User } from './models';

const TOKEN_KEY = 'framora.token';
const USER_KEY = 'framora.user';

/**
 * Keeps the two kinds of identity apart: an editor logs in and gets a JWT (kept in localStorage), a client
 * only has the review token from the link (kept in memory, so it never mixes with an editor login).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  private reviewToken: string | null = null;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (this.token) this.startRefresh();
  }

  get token(): string | null { return this.read(TOKEN_KEY); }
  get user(): User | null {
    const raw = this.read(USER_KEY);
    try { return raw ? (JSON.parse(raw) as User) : null; } catch { return null; }
  }
  get role(): Role | null { return this.user?.role ?? null; }
  get isLoggedIn(): boolean { return !!this.token; }
  get review(): string | null { return this.reviewToken; }

  setReviewToken(token: string | null): void { this.reviewToken = token; }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/login', { email, password }).pipe(tap(r => this.store(r)));
  }

  register(name: string, email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/register', { name, email, password }).pipe(tap(r => this.store(r)));
  }

  logout(): void {
    if (this.token) {
      // best effort: the server blacklists the token id
      this.http.post('/api/auth/logout', {}).subscribe({ error: () => {} });
    }
    this.clear();
    this.router.navigate(['/login']);
  }

  /** Called by the interceptor when the server says the session is gone. */
  sessionExpired(): void {
    if (!this.isLoggedIn) return;
    this.clear();
    this.router.navigate(['/login'], { queryParams: { expired: 1 } });
  }

  private store(r: AuthResponse): void {
    this.write(TOKEN_KEY, r.token);
    this.write(USER_KEY, JSON.stringify(r.user));
    this.startRefresh();
  }

  private clear(): void {
    try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); } catch { /* storage blocked */ }
    if (this.refreshTimer) { clearInterval(this.refreshTimer); this.refreshTimer = null; }
  }

  /** Sliding session: the server token lasts 30 minutes, so swap it for a fresh one every 10 minutes while the tab is open. */
  private startRefresh(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(() => {
      if (!this.token) return;
      this.http.post<AuthResponse>('/api/auth/refresh', {}).subscribe({ next: r => this.store(r), error: () => {} });
    }, 10 * 60 * 1000);
  }

  private read(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  private write(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
  }
}
