import { Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InkStamp } from '../shared/ink-stamp';
import { SITE } from '../site/site.port';
import { DEFAULT_SITE } from '../site/site-defaults';

@Component({
  selector: 'app-home',
  imports: [RouterLink, InkStamp],
  template: `
    <section class="hero">
      <div class="container hero__inner">
        <p class="badge">{{ home().badge }}</p>
        <h1 class="hero__title">VengaJustiLolis <span>Alv Z</span></h1>
        <p class="hero__tag">{{ home().tagline }}</p>
        <div class="hero__cta">
          <a class="btn btn--pink" [routerLink]="votePath()">Votar Premios {{ year() }}</a>
          <a class="btn" routerLink="/posts/premios-2025">Ganadores 2025</a>
          <a class="btn btn--yellow" routerLink="/lore">Entrar al lore</a>
        </div>
      </div>
    </section>

    <div class="container page stack">
      <article class="card tilt-r intro">
        <div class="card__body">
          <h2 class="section-title center intro__title stamped"><app-ink-stamp /> {{ home().introTitle }}</h2>
          @for (p of home().intro; track $index) { <p [innerHTML]="p"></p> }
          <blockquote class="highlight">"{{ home().quote }}"</blockquote>
        </div>
      </article>

      <section aria-labelledby="ganadores">
        <h2 id="ganadores" class="section-title center stamped"><app-ink-stamp /> Ganadores 2025</h2>
        @if (!archive().categories.length) { <p class="notice">Los ganadores de 2025 se leen del archivo del sitio.</p> }
        <ul class="grid grid--3 winners">
          @for (c of archive().categories; track c.id) {
            <li class="card winner">
              <a [routerLink]="['/posts', 'premios-2025']" [fragment]="c.id">
                <span class="winner__cat">{{ c.title }}</span>
                <span class="winner__name">{{ c.winner }}</span>
              </a>
            </li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: `
    .hero { background: var(--c-blue); border-bottom: var(--bw) solid #000; padding: 6rem 0 7rem;
      background-image: radial-gradient(rgba(0,0,0,.18) 1.5px, transparent 1.5px); background-size: 14px 14px; }
    .hero__inner { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 2rem; }
    .hero__title { font-size: clamp(3.8rem, 12vw, 11rem); color: #000; transform: rotate(-2deg); max-width: 100%;
      padding-inline: .4rem; overflow-wrap: anywhere; }
    .hero__title span { color: #000; display: inline-block; text-decoration: underline; text-decoration-thickness: 6px; }
    .hero__tag { font-family: var(--f-body); line-height: 1.3; font-size: clamp(1.7rem, 3vw, 2.2rem); background: #fff; border: var(--bw) solid #000; padding: .8rem 1.6rem; box-shadow: var(--sh-sm); max-width: min(60rem, 100%); }
    .hero__cta { display: flex; flex-wrap: wrap; gap: 1.6rem; justify-content: center; width: 100%; }
    .hero__cta .btn { max-width: 100%; }
    @media (max-width: 599px) {
      .hero { padding: 4.4rem 0 5.2rem; }
      .hero__cta { flex-direction: column; align-items: stretch; }
    }
    .intro { max-width: 90rem; margin: 0 auto; }
    .intro__title { color: var(--c-pink-ink); }
    .winners { list-style: none; padding: 0; margin: 0; }
    .winner a { display: flex; flex-direction: column; padding: 2rem; text-decoration: none; color: inherit; height: 100%; }
    .winner:nth-child(3n+1) { background: var(--c-yellow); } .winner:nth-child(3n+2) { background: #fff; } .winner:nth-child(3n) { background: #FCE7F3; }
    .winner__cat { font-family: var(--f-body); font-size: 1.5rem; }
    .winner__name { font-family: var(--f-display); font-size: 3rem; line-height: 1.1; }
  `,
})
export class HomePage {
  private readonly site = inject(SITE);
  private readonly data = resource({
    loader: async () => ({
      config: await this.site.getSiteConfig(),
      archive: await this.site.getAwardsArchive(2025),
    }),
  });
  protected home() { return this.data.value()?.config.home ?? DEFAULT_SITE.home; }
  protected year() { return this.data.value()?.config.activeAwardsYear ?? DEFAULT_SITE.activeAwardsYear; }
  protected archive() { return this.data.value()?.archive ?? { categories: [] }; }
  protected votePath() { return `/posts/premios-${this.year()}`; }
}
