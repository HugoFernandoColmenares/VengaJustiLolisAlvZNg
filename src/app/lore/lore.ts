import { Component, DestroyRef, inject, resource } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { applyPageMeta, restorePageMeta } from '../shared/page-meta';
import { LoreNav } from './lore-nav';
import { InkStamp } from '../shared/ink-stamp';
import { SITE } from '../site/site.port';
import { DEFAULT_LORE_WORLD } from '../site/site-defaults';
import { FallbackPanel } from '../shared/fallback-panel';

@Component({
  selector: 'app-lore',
  imports: [InkStamp, LoreNav, FallbackPanel, RouterLink],
  template: `
    <div class="container page stack">
      <header>
        <h1 class="page-title">La Grieta</h1>
        <p class="kicker">{{ world().tagline }}</p>
        <app-lore-nav />
      </header>

      @if (data.isLoading()) {
        <app-fallback-panel kind="loading" title="Cargando el lore" message="Estoy leyendo La Grieta desde el backend." />
      } @else if (data.error()) {
        <app-fallback-panel kind="error" title="No se pudo cargar el lore" message="Revisa la conexión e inténtalo otra vez."
                            actionLabel="Volver al inicio" actionLink="/" />
      } @else if (!world().synopsis.length) {
        <app-fallback-panel kind="empty" title="El lore todavía no está publicado" message="Un editor puede cargarlo desde el panel de administración." />
      } @else {
      <section class="card tilt-l narrow" aria-labelledby="sinopsis">
        <h2 id="sinopsis" class="card__head">¿De qué va esto? (Sinopsis)</h2>
        <div class="card__body">@for (p of world().synopsis; track $index) { <p [innerHTML]="p"></p> }</div>
      </section>

      <section class="card tilt-r narrow" aria-labelledby="gameplay">
        <h2 id="gameplay" class="card__head pink">¿Cómo se juega a esto?</h2>
        <div class="card__body">
          <h3 class="sub">{{ world().gameplay.title }}</h3>
          @for (p of world().gameplay.paragraphs; track $index) { <p [innerHTML]="p"></p> }
          <ul class="bullets">@for (b of world().gameplay.bullets; track $index) { <li>{{ b }}</li> }</ul>
          <p class="notice stamped"><app-ink-stamp /> {{ world().gameStatus }}</p>
        </div>
      </section>

      @for (l of world().locations; track l.id) {
        <section class="card tilt-l narrow" [attr.aria-labelledby]="l.id">
          <h2 [id]="l.id" class="card__head green">¿Dónde ocurre el desastre? — {{ l.name }}</h2>
          <div class="card__body">
            @for (p of l.paragraphs; track $index) { <p [innerHTML]="p"></p> }
            <blockquote class="highlight">{{ l.quote }}</blockquote>
          </div>
        </section>
      }

      <p class="center"><a class="btn btn--yellow" routerLink="/lore/elenco">Conoce al elenco estelar →</a></p>
      }
    </div>
  `,
  styles: `
    .narrow { max-width: 90rem; width: 100%; margin: 0 auto; }
    .card__head.pink { background: var(--c-pink); } .card__head.green { background: var(--c-green); }
    .sub { font-size: 2.6rem; color: var(--c-blue-ink); margin-bottom: 1.2rem; }
    .bullets { padding-left: 2.4rem; margin: 0 0 2rem; } .bullets li { margin-bottom: .6rem; }
    .bullets li::marker { content: '★ '; color: var(--c-pink-ink); }
    .center { text-align: center; }
    :host ::ng-deep strong { background: linear-gradient(transparent 60%, rgba(255,204,0,.7) 60%); }
  `,
})
export class LorePage {
  private readonly site = inject(SITE);
  private readonly data = resource({ loader: () => this.site.getLoreWorld() });
  protected world() {
    return this.data.value() ?? {
      ...DEFAULT_LORE_WORLD,
      tagline: '',
      synopsis: [],
      gameplay: { title: '', paragraphs: [], bullets: [] },
      locations: [],
    };
  }
  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    applyPageMeta(title, meta, {
      title: 'La Grieta — Lore de VengaJustiLolis',
      description: 'Lore de La Grieta, leído desde el backend del sitio.',
      path: '/lore',
    });
    inject(DestroyRef).onDestroy(() => restorePageMeta(title, meta));
  }
}
