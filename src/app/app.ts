import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar" [class.lp-nav]="isLanding()">
      <div class="topbar-inner">
        <a [routerLink]="brandRoute()" class="brand">
          <svg class="brand-mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <rect x="1.5" y="1.5" width="33" height="33" rx="9" fill="#15171e" stroke="rgba(245,243,237,0.22)" stroke-width="1.5" />
            <path d="M9 11a2 2 0 0 1 2-2h9" stroke="#f5f3ed" stroke-width="2.6" stroke-linecap="round" />
            <path d="M27 25a2 2 0 0 1-2 2h-9" stroke="#e2c799" stroke-width="2.6" stroke-linecap="round" />
            <path d="M14.5 13.2 23.5 18l-9 4.8V13.2Z" fill="#ff4a2b" />
          </svg>
          <span>Framora</span>
        </a>

        @if (isReview()) {
          <span class="pill warn">Client Review Room</span>
        }

        <span class="spacer"></span>

        @if (auth.isLoggedIn && !isReview()) {
          <nav class="top-nav">
            @if (auth.role === 'ADMIN') {
              <a routerLink="/admin" routerLinkActive="active" class="nav-link">Administration</a>
            } @else {
              <a routerLink="/projects" routerLinkActive="active" class="nav-link">Projects</a>
              <a routerLink="/settings" routerLinkActive="active" class="nav-link">Settings</a>
            }
          </nav>
          <div class="user-chip">
            <span class="avatar">{{ initials() }}</span>
            <span class="user-name">{{ auth.user?.name }}</span>
            @if (auth.role === 'EDITOR') {
              <span class="plan-badge free">Free</span>
            }
          </div>
          <button type="button" class="btn ghost sm" (click)="auth.logout()">Log out</button>
        } @else if (!isReview() && !isLogin()) {
          <a routerLink="/login" class="btn ghost nav-cta">Sign in</a>
          <a routerLink="/login" [queryParams]="{ mode: 'register' }" class="btn primary nav-cta">Get started</a>
        }
      </div>
    </header>
    <router-outlet />
  `,
})
export class App {
  auth = inject(AuthService);
  private router = inject(Router);

  brandRoute(): string | null {
    if (this.isReview()) return null;
    if (this.auth.isLoggedIn) {
      return this.auth.role === 'ADMIN' ? '/admin' : '/projects';
    }
    return '/';
  }

  isLanding(): boolean {
    const u = this.router.url.split('?')[0].split('#')[0];
    return u === '' || u === '/';
  }

  isReview(): boolean {
    return this.router.url.startsWith('/review/');
  }

  isLogin(): boolean {
    return this.router.url.startsWith('/login');
  }

  initials(): string {
    const name = this.auth.user?.name?.trim() ?? '';
    if (!name) return '?';
    const parts = name.split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase();
  }
}
