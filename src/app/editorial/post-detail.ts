import { Component, DestroyRef, effect, inject, input, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { contestYearFromId, fallbackContestPost } from '../awards/domain';
import { YearContest } from '../awards/year-contest';
import { EDITORIAL } from './editorial.port';
import { httpsImageUrl } from '../media/image-optimize.data';

@Component({
  selector: 'app-post-detail',
  imports: [RouterLink, DatePipe, YearContest],
  template: `
    <div class="container page stack">
      <p><a routerLink="/posts">← Volver a posts</a></p>
      @if (post.isLoading()) { <p class="notice" role="status">Cargando…</p> }
      @else if (post.value(); as p) {
        <article class="card card__body art">
          @if (cover(p.image); as src) { <img class="cover" [src]="src" [alt]="'Portada: ' + p.title"> }
          <p class="meta">{{ p.createdAt | date: 'longDate' }} · {{ p.authorName }}</p>
          <h1>{{ p.title }}</h1>
          <div class="body">{{ p.body }}</div>
          @if (p.tags.length) { <p class="tags">@for (t of p.tags; track t) { <span class="badge">#{{ t }}</span> }</p> }
        </article>
        @if (p.contestYear) {
          <app-year-contest [year]="p.contestYear" />
        }
      } @else { <p class="notice notice--error">Este post se lo tragó la Grieta.</p> }
    </div>
  `,
  styles: `
    .art { max-width: 80rem; margin: 2rem auto 0; }
    .cover { width: 100%; max-height: 36rem; object-fit: cover; border: var(--bw) solid #000; margin-bottom: 1.6rem; }
    h1 { font-size: clamp(3.2rem, 7vw, 5rem); margin-bottom: 2rem; overflow-wrap: anywhere; }
    .meta { font-family: var(--f-retro); font-size: 2rem; color: var(--c-muted); }
    .body { white-space: pre-line; font-size: 1.8rem; }
    .tags { display: flex; gap: .8rem; flex-wrap: wrap; margin-top: 2rem; }
  `,
})
export class PostDetailPage {
  private readonly editorial = inject(EDITORIAL);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly defaultTitle = 'VengaJustiLolis Alv Z — Premios, lore y caos de la Grieta';
  readonly id = input.required<string>();
  protected readonly post = resource({
    params: () => this.id(),
    loader: async ({ params }) => {
      const found = await this.editorial.getPost(params);
      if (found) return found;
      const year = contestYearFromId(params);
      return year == null ? null : fallbackContestPost(params, year);
    },
  });
  protected cover(url: string | null | undefined) { return httpsImageUrl(url); }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.title.setTitle(this.defaultTitle));
    effect((onCleanup) => {
      if (this.post.isLoading()) return;
      const ready = this.post.value();
      this.title.setTitle(ready ? `${ready.title} — VengaJustiLolis` : 'Te perdiste en la Grieta');
      const fragment = this.route.snapshot.fragment;
      if (!ready || !fragment) return;
      const timer = setTimeout(() => document.getElementById(fragment)?.scrollIntoView(), 0);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
