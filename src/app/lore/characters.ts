import { Component, inject, input, resource } from '@angular/core';
import { LoreNav } from './lore-nav';
import { comicFill } from '../shared/comic-fill';
import { httpsImageUrl } from '../media/image-optimize.data';
import { SITE } from '../site/site.port';
import { FallbackPanel } from '../shared/fallback-panel';

@Component({
  selector: 'app-characters',
  imports: [LoreNav, FallbackPanel],
  template: `
    <div class="container page stack">
      <h1 class="page-title">{{ section() === 'groups' ? 'Grupos organizados' : 'El elenco estelar' }} <small>(es un decir)</small></h1>
      <app-lore-nav />
      @if (data.isLoading()) {
        <app-fallback-panel kind="loading" title="Cargando el elenco" message="Estoy leyendo personajes y grupos." />
      } @else if (data.error()) {
        <app-fallback-panel kind="error" title="No se pudo cargar el elenco" message="Revisa la conexión e inténtalo otra vez." />
      }
      @if (section() !== 'groups' && !characters().length && !data.isLoading()) {
        <app-fallback-panel kind="empty" title="Todavía no hay elenco" message="Los personajes se cargan desde el lore del sitio." />
      }
      @if (section() !== 'groups') {
      <ul class="grid grid--4 chars">
        @for (c of characters(); track c.id; let i = $index) {
          <li class="card char" [id]="c.id" [class.tilt-l]="i % 2 === 0" [class.tilt-r]="i % 2 === 1">
            @if (photo(c.image); as src) {
              <img class="char__avatar" [src]="src" [alt]="'Retrato de ' + c.name">
            } @else {
              <span class="char__avatar" aria-hidden="true" [style.background-image]="portrait(i)">{{ c.name.charAt(0) }}</span>
            }
            <h2 class="char__name">{{ c.name }}</h2>
            <p>{{ c.bio }}</p>
          </li>
        }
      </ul>
      }
      @if (section() !== 'cast' && !factions().length && !data.isLoading()) {
        <app-fallback-panel kind="empty" title="Todavía no hay grupos" message="Los grupos organizados se cargan desde el lore del sitio." />
      }
      @if (section() !== 'cast') {
      <section aria-labelledby="facciones">
        <h2 id="facciones" class="section-title center">Grupos organizados <small>(es un decir)</small></h2>
        <ul class="factions">
          @for (f of factions(); track f.name) {
            <li class="card faction" [style.border-left-color]="f.color">
              <h3>{{ f.name }}</h3><p>{{ f.text }}</p>
            </li>
          }
        </ul>
      </section>
      }
    </div>
  `,
  styles: `
    small { font-size: .5em; display: block; font-family: var(--f-body); letter-spacing: 0; }
    .chars, .factions { list-style: none; padding: 0; margin: 0; }
    .char { padding: 2.4rem; text-align: center; }
    .char__avatar { width: 9.6rem; height: 9.6rem; margin: 0 auto 1.6rem; display: grid; place-items: center; border-radius: 50%;
      border: var(--bw) solid #000; box-shadow: var(--sh-sm); font-family: var(--f-display); font-size: 4.8rem; color: #000;
      text-shadow: 2px 2px 0 #fff, -1px -1px 0 #fff; background-color: var(--c-page); object-fit: cover; }
    .char__name { font-size: 3rem; margin-bottom: .8rem; }
    .char p { margin: 0; }
    .factions { display: flex; flex-direction: column; gap: 2rem; max-width: 90rem; margin: 0 auto; }
    .faction { padding: 1.6rem 2.4rem; border-left: 14px solid; }
    .faction h3 { font-size: 2.6rem; margin-bottom: .4rem; }
    .faction p { margin: 0; }
  `,
})
export class CharactersPage {
  readonly section = input<'cast' | 'groups' | 'all'>('all');
  private readonly site = inject(SITE);
  private readonly data = resource({ loader: () => this.site.getLoreCast() });
  protected characters() {
    return (this.data.value()?.characters ?? []).filter(c => c.visible !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  protected factions() { return this.data.value()?.factions ?? []; }
  protected portrait(index: number) { return comicFill(index); }
  protected photo(url: string | null | undefined) { return httpsImageUrl(url); }
}
