import { Component, effect, inject, resource, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IDENTITY } from './identity/identity.port';
import { AlertHost } from './shared/alert-host';
import { SITE } from './site/site.port';
import { DEFAULT_SITE } from './site/site-defaults';

@Component({
  selector: 'app-root',
  host: { '(document:keydown.escape)': 'closeMenu()' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AlertHost],
  template: `
    <a class="btn btn--dark skip-link" href="#contenido" (click)="skipToContent($event)">Saltar al contenido</a>
    <header class="site-header">
      <a routerLink="/" class="logo" (click)="menuOpen.set(false)">VengaJustiLolis <span>Alv Z</span></a>
      <button class="menu-toggle" type="button" [attr.aria-expanded]="menuOpen()" aria-controls="menu-principal"
              (click)="menuOpen.update(v => !v)">
        <span class="sr-only">Menú</span>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22"><path fill="currentColor" d="M3 5h16v2H3zm0 5h16v2H3zm0 5h16v2H3z"/></svg>
      </button>
      <nav id="menu-principal" class="nav" [class.is-open]="menuOpen()" aria-label="Principal">
        @for (l of links(); track l.path) {
          <a class="btn" [routerLink]="l.path" routerLinkActive="is-active" ariaCurrentWhenActive="page"
             [routerLinkActiveOptions]="{ exact: l.path === '/' }" (click)="menuOpen.set(false)">{{ l.label }}</a>
        }
        @if (identity.user(); as u) {
          <a class="btn" routerLink="/cuenta" (click)="menuOpen.set(false)">{{ u.nickname.trim() || 'Tu cuenta' }}</a>
          @if (u.isStaff) { <a class="btn" routerLink="/admin" (click)="menuOpen.set(false)">Admin</a> }
        } @else {
          <a class="btn btn--pink" routerLink="/cuenta" (click)="menuOpen.set(false)">Entrar</a>
        }
      </nav>
    </header>
    @if (identity.kind === 'local') {
      <p class="demo-bar" role="status">Modo demo: votos y posts se guardan solo en este navegador.</p>
    }
    @if (site.value()?.banner?.enabled && site.value()?.banner?.text) {
      <p class="pending-bar" role="status">{{ site.value()!.banner.text }}</p>
    }
    @if (identity.user(); as u) {
      @if (u.registrationError) {
        <p class="pending-bar" role="alert">{{ u.registrationError }}
          <button class="btn" type="button" (click)="retry()">Reintentar registro</button>
        </p>
      } @else if (!u.isAdmin && u.status === 'rejected') {
        <p class="pending-bar" role="status">Tu solicitud fue rechazada. Puedes leer; votar sigue bloqueado.</p>
      } @else if (!u.isAdmin && u.status !== 'approved') {
        <p class="pending-bar" role="status">Tu cuenta está pendiente de aprobación. Puedes leer; votar sigue bloqueado.</p>
      }
    }
    <main id="contenido" tabindex="-1"><router-outlet /></main>
    <app-alert-host />
    <footer class="site-footer">
      <p class="copyright">© {{ year }} {{ site.value()?.siteName || 'VengaJustiLolis Alv Z' }}</p>
      <p class="credits">{{ site.value()?.footer?.credit || 'Desarrollado con amor y caos por' }}
        <a [href]="site.value()?.footer?.github || 'https://github.com/FeithNoir'">FeithNoir</a></p>
      <p class="quote">{{ site.value()?.footer?.quote || '"Pinches calenturientos, como los quiero"' }}</p>
    </footer>
  `,
  styles: `
    .site-header { position: sticky; top: 0; z-index: 1000; background: var(--c-yellow); border-bottom: var(--bw) solid var(--c-ink);
      padding: 1rem 1.2rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
    @media (min-width: 768px) { .site-header { padding: 1rem 2rem; } }
    .logo { text-decoration: none; font-family: var(--f-display); font-size: clamp(2.2rem, 5vw, 2.8rem); color: #000; letter-spacing: .06rem;
      transform: skew(-5deg) rotate(-2deg); line-height: .95; min-width: 0; }
    .logo span { color: #000; text-decoration: underline; text-decoration-thickness: 3px; }
    .menu-toggle { background: #000; color: var(--c-yellow); border: 0; min-width: 4.8rem; min-height: 4.8rem; cursor: pointer; display: grid; place-items: center; }
    .nav { display: none; flex-direction: column; gap: 1.2rem; position: absolute; top: 100%; left: 0; right: 0; padding: 2rem;
      background: var(--c-yellow); border-bottom: var(--bw) solid #000; }
    .nav.is-open { display: flex; }
    .nav .btn { font-size: 1.9rem; padding: .6rem 1.6rem; min-height: 4.4rem; }
    .nav .btn.is-active { background: var(--c-pink); color: #000; }
    @media (min-width: 1024px) {
      .menu-toggle { display: none; }
      .nav { display: flex; flex-direction: row; flex-wrap: wrap; position: static; padding: 0; background: none; border: 0; }
    }
    .demo-bar, .pending-bar { margin: 0; line-height: 1.2; text-align: center; font-family: var(--f-body); font-size: 1.6rem; padding: .8rem 1rem; overflow-wrap: anywhere; }
    .demo-bar { background: #000; color: var(--c-yellow); }
    .pending-bar { background: var(--c-pink); color: #000; }
    .pending-bar .btn { margin-left: .8rem; min-height: 4.4rem; }
    main { display: block; min-height: 60vh; outline: none; }
    .site-footer { margin-top: 8rem; background: var(--c-dark); color: #fff; padding: 6rem 2rem 3rem; text-align: center; border-top: var(--bw) solid #000; position: relative; }
    .site-footer::before { content: 'FINISH!'; position: absolute; top: -3.5rem; left: 50%; transform: translateX(-50%) rotate(-2deg);
      background: var(--c-pink); color: #000; font-family: var(--f-display); font-size: 3rem; padding: .5rem 3rem; border: var(--bw) solid #000; box-shadow: 4px 4px 0 #000; }
    .copyright { font-family: var(--f-display); font-size: 2.5rem; }
    .credits { font-family: var(--f-body); font-size: 1.6rem; color: #D1D5DB; }
    .credits a { color: var(--c-yellow); font-weight: 700; }
    .quote { font-size: 1.6rem; color: #D1D5DB; max-width: 50rem; margin: 2rem auto 0; border-top: 1px solid #374151; padding-top: 1.5rem; }
  `,
})
export class App {
  protected readonly identity = inject(IDENTITY);
  private readonly sitePort = inject(SITE);
  private readonly router = inject(Router);
  protected readonly menuOpen = signal(false);
  private accountPrompted = false;
  protected readonly site = resource({ loader: () => this.sitePort.getSiteConfig() });

  constructor() {
    effect(() => {
      const ready = this.identity.ready();
      const user = this.identity.user();
      if (!ready || !user) {
        if (!user) this.accountPrompted = false;
        return;
      }
      if (user.nickname.trim() || this.accountPrompted) return;
      this.accountPrompted = true;
      if (this.router.url.split('?')[0] === '/cuenta') return;
      void this.router.navigateByUrl('/cuenta');
    });
  }
  protected skipToContent(ev: Event) {
    ev.preventDefault();
    const main = document.getElementById('contenido');
    main?.focus();
    main?.scrollIntoView();
  }
  protected closeMenu() {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    document.querySelector<HTMLElement>('.menu-toggle')?.focus();
  }
  protected retry() {
    this.identity.retryRegistration().catch(() => undefined);
  }
  protected links() {
    const nav = this.site.value()?.nav ?? DEFAULT_SITE.nav;
    return nav.filter(item => item.path !== '/personajes' && (item.path !== '/foro' || this.site.value()?.sections.forum !== false));
  }
  protected readonly year = new Date().getFullYear();
}
