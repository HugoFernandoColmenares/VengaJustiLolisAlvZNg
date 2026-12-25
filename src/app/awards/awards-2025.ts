import { afterNextRender, Component, inject, input, resource } from '@angular/core';
import { InkStamp } from '../shared/ink-stamp';
import { comicFill, comicHero } from '../shared/comic-fill';
import { BarChart } from './bar-chart';
import { WinnerSlab } from './winner-slab';
import { SITE } from '../site/site.port';
import { FallbackPanel } from '../shared/fallback-panel';

/** Enlace a la misma ruta. Un "#id" suelto, con `<base href>`, abre la portada. */
export function awardFragmentHref(pathname: string, id: string): string {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return `${path}#${id}`;
}

/** El ancla tiene que existir ya en el DOM. Lo llama quien acaba de pintarla. */
export function scrollToAwardFragment(id = location.hash.replace(/^#/, '')): void {
  if (!id || !document.getElementById(id)) return;
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
}

/**
 * Al abrir la URL, el navegador salta al ancla sin respetar el hueco del header.
 * Este segundo salto, ya con la sección pintada, lo corrige.
 */
export function settleAwardFragment(id = location.hash.replace(/^#/, '')): void {
  if (!id) return;
  const snap = () => document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' });
  snap();
  setTimeout(snap);
}

@Component({
  selector: 'app-awards-2025',
  imports: [BarChart, WinnerSlab, InkStamp, FallbackPanel],
  template: `
    <div class="stack">
      @if (data.isLoading()) {
        <app-fallback-panel kind="loading" [title]="'Cargando premios ' + year()" message="Estoy leyendo el archivo del año." />
      }
      @if (data.error()) {
        <app-fallback-panel kind="error" [title]="'No se pudieron cargar los premios ' + year()" message="Revisa la conexión e inténtalo otra vez." />
      }
      @if (!data.isLoading() && !data.error() && !awards().length) {
        <app-fallback-panel kind="empty" [title]="'Todavía no hay archivo de ' + year()" message="Los resultados de ese año se publican desde el panel, en Archivo." />
      }
      <nav [attr.aria-label]="'Categorías ' + year()" class="jump">
        @for (c of awards(); track c.id) {
          <a class="btn" [href]="fragmentHref(c.id)" (click)="go($event, c.id)">{{ c.title }}</a>
        }
      </nav>

      @for (c of awards(); track c.id; let i = $index) {
        <section class="card cat" [class.tilt-l]="i % 2 === 0" [class.tilt-r]="i % 2 === 1" [id]="c.id" [attr.aria-labelledby]="c.id + '-t'">
          <h2 class="cat__hero" [id]="c.id + '-t'" [style.background-image]="bg(c.image, i)">{{ c.title }}</h2>
          <div class="card__body cat__body">
            <p class="flavor">{{ c.flavor }}</p>
            <app-winner-slab [label]="c.tie ? 'Empate histórico' : 'Ganador indiscutible'" [name]="c.winner" [detail]="c.description" />
            <app-bar-chart [results]="c.results" [label]="'Votos de ' + c.title" />
          </div>
        </section>
      }

      <section id="la-voz-del-pueblo" aria-labelledby="voz">
        <h2 id="voz" class="section-title center stamped"><app-ink-stamp /> La voz del pueblo</h2>
        <div class="grid grid--2">
          @for (o of opinions(); track o.title) {
            <div class="card">
              <h3 class="card__head">{{ o.title }}</h3>
              <ul class="bubbles">
                @for (c of o.comments; track $index; let j = $index) {
                  <li class="dialog" [class.reverse]="j % 2 === 1">
                    <span class="avatar" aria-hidden="true" [style.background-image]="fill(j)">?</span>
                    <span class="bubble"><span class="sr-only">Anónimo: </span>{{ c }}</span>
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </section>
    </div>
  `,
  styles: `
    .jump { display: flex; flex-wrap: wrap; gap: 1rem; justify-content: center; }
    .jump .btn { font-size: 1.7rem; min-height: 4.4rem; padding: .4rem 1.4rem; }
    .cat { overflow: hidden; }
    .cat__hero { padding: clamp(5rem, 13vw, 9rem) 2rem; background-size: cover; background-position: center; color: #fff;
      font-size: clamp(3rem, 9vw, 6rem); text-transform: uppercase; text-shadow: 3px 3px 0 #000, 0 0 10px rgba(0,0,0,.6);
      border-bottom: var(--bw) solid #000; word-break: break-word; }
    .cat__body { display: flex; flex-direction: column; gap: 2rem; }
    .flavor { font-family: var(--f-retro); font-size: 2.2rem; line-height: 1.3; margin: 0; }
    .bubbles { list-style: none; margin: 0; padding: 2.4rem; display: flex; flex-direction: column; gap: 2.4rem;
      background-image: linear-gradient(#eee .1rem, transparent .1rem); background-size: 100% 2.4rem; }
    .dialog { display: flex; gap: 1.5rem; align-items: flex-start; }
    .dialog.reverse { flex-direction: row-reverse; }
    .avatar { width: 4.4rem; height: 4.4rem; flex-shrink: 0; border-radius: 12px; border: var(--bw) solid #000; display: grid; place-items: center;
      font-family: var(--f-display); font-size: 2.2rem; color: #000; box-shadow: 3px 3px 0 #000; background-color: var(--c-page); }
    .bubble { background: #fff; border: var(--bw) solid #000; padding: 1rem 1.6rem; border-radius: 15px; font-family: var(--f-retro);
      font-size: 2rem; line-height: 1.2; color: var(--c-text); box-shadow: 4px 4px 0 rgba(0,0,0,.1); word-break: break-word; }
  `,
})
export class Awards2025Page {
  readonly year = input(2025);
  private readonly site = inject(SITE);
  private readonly data = resource({
    params: () => this.year(),
    loader: ({ params }) => this.site.getAwardsArchive(params),
  });
  constructor() { afterNextRender(() => settleAwardFragment()); }
  protected awards() { return this.data.value()?.categories ?? []; }
  protected opinions() { return this.data.value()?.opinions ?? []; }
  protected fragmentHref(id: string): string {
    return awardFragmentHref(location.pathname, id);
  }
  protected bg(img: string | null, i: number) { return comicHero(img, i); }
  protected fill(j: number) { return comicFill(j); }
  protected go(e: Event, id: string) {
    e.preventDefault();
    scrollToAwardFragment(id);
    history.replaceState(null, '', `${location.pathname}#${id}`);
  }
}
