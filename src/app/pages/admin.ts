import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DemoSignIn } from '../identity/demo-sign-in';
import { IDENTITY } from '../identity/identity.port';
import { signInErrorText } from '../identity/sign-in-error';
import { AWARDS } from '../awards/awards.port';
import { EDITORIAL } from '../editorial/editorial.port';
import { SITE } from '../site/site.port';
import { categoryIsOpen } from '../awards/domain';

export const ADMIN_MODULES = [
  { path: '/admin', label: 'Resumen', roles: ['admin', 'editor'] as const, exact: true },
  { path: '/admin/usuarios', label: 'Usuarios', roles: ['admin'] as const, exact: false },
  { path: '/admin/blog', label: 'Blog', roles: ['admin', 'editor'] as const, exact: false },
  { path: '/admin/votaciones', label: 'Votaciones', roles: ['admin'] as const, exact: false },
  { path: '/admin/archivo', label: 'Archivo', roles: ['admin'] as const, exact: false },
  { path: '/admin/lore', label: 'Lore', roles: ['admin', 'editor'] as const, exact: false },
  { path: '/admin/sitio', label: 'Sitio', roles: ['admin'] as const, exact: false },
  { path: '/admin/foro', label: 'Foro', roles: ['admin', 'editor'] as const, exact: false },
];

@Component({
  selector: 'app-admin',
  imports: [DemoSignIn, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="container page stack">
      <h1 class="page-title">Panel</h1>
      @if (!identity.user()) {
        <div class="card card__body center"><p>Inicia sesión para continuar.</p>
          @if (identity.kind !== 'local') { <p class="speech">¡Identifícate, terrícola!</p> }
          @if (signInError()) { <p class="notice notice--error" role="alert">{{ signInError() }}</p> }
          <div class="actions">
            <button class="btn btn--pink" type="button" (click)="enter()" [disabled]="signingIn()">
              @if (identity.kind !== 'local') { <span class="g-mark" aria-hidden="true">G</span> }
              {{ identity.kind === 'local' ? 'Entrar como admin de prueba' : 'Iniciar sesión con Google' }}
            </button>
            <app-demo-sign-in />
          </div>
        </div>
      } @else if (!identity.user()?.isStaff) {
        <p class="notice notice--error">Tu cuenta no tiene acceso al panel.</p>
        <p class="center"><button class="btn" type="button" (click)="identity.signOut()">Cerrar sesión</button></p>
      } @else {
        <nav class="modules" aria-label="Módulos del panel">
          @for (m of modules(); track m.path) {
            <a class="btn" [routerLink]="m.path" routerLinkActive="btn--yellow" [routerLinkActiveOptions]="{ exact: m.exact }">{{ m.label }}</a>
          }
        </nav>
        <router-outlet />
        <p class="center"><button class="btn" type="button" (click)="identity.signOut()">Cerrar sesión</button></p>
      }
    </div>
  `,
  styles: `
    .center { text-align: center; }
    .actions, .modules { display: flex; flex-wrap: wrap; gap: .8rem; }
    .center .actions { justify-content: center; }
    @media (max-width: 599px) { .actions, .modules { flex-direction: column; align-items: stretch; } }
    .speech { font-family: var(--f-body); font-size: 1.7rem; background: var(--c-yellow); border: var(--bw) solid #000; box-shadow: var(--sh-sm); padding: .6rem 1.2rem; margin: 1.2rem auto; display: inline-block; }
    .g-mark { display: inline-grid; place-items: center; width: 2.4rem; height: 2.4rem; border: 2px solid #000; background: #fff; font-family: var(--f-display); font-size: 1.8rem; line-height: 1; }
    .notice { text-align: left; margin: 1.2rem 0; }
  `,
})
export class AdminPage {
  protected readonly identity = inject(IDENTITY);
  protected readonly signInError = signal('');
  protected readonly signingIn = signal(false);
  protected modules() {
    const user = this.identity.user();
    if (!user) return [];
    return ADMIN_MODULES.filter(m => user.isAdmin || (m.roles as readonly string[]).includes(user.role));
  }
  protected async enter() {
    this.signInError.set('');
    this.signingIn.set(true);
    try {
      await this.identity.signIn();
    } catch (error: unknown) {
      this.signInError.set(signInErrorText(error));
    } finally {
      this.signingIn.set(false);
    }
  }
}

@Component({
  selector: 'app-admin-home',
  template: `
    <section class="grid grid--2">
      <article class="card card__body"><h2 class="section-title">Pendientes</h2><p>{{ pending() }}</p></article>
      <article class="card card__body"><h2 class="section-title">Posts</h2><p>{{ posts() }}</p></article>
      <article class="card card__body"><h2 class="section-title">Votaciones abiertas</h2><p>{{ openVotes() }}</p></article>
    </section>
  `,
})
export class AdminHomePage {
  private readonly identity = inject(IDENTITY);
  private readonly awards = inject(AWARDS);
  private readonly editorial = inject(EDITORIAL);
  private readonly site = inject(SITE);
  private readonly data = resource({
    loader: async () => {
      const year = (await this.site.getSiteConfig()).activeAwardsYear;
      const posts = await this.editorial.listPosts();
      const cats = this.identity.user()?.isAdmin ? await this.awards.listCategories(year) : [];
      const poll = this.identity.user()?.isAdmin ? await this.awards.getPoll(`premios-${year}`) : null;
      const users = this.identity.user()?.isAdmin ? await this.identity.listUsers() : [];
      return { posts: posts.length, open: cats.filter(c => categoryIsOpen(c, poll)).length, pending: users.filter(u => u.status === 'pending').length };
    },
  });
  protected pending = computed(() => this.data.value()?.pending ?? 0);
  protected posts = computed(() => this.data.value()?.posts ?? 0);
  protected openVotes = computed(() => this.data.value()?.open ?? 0);
}
