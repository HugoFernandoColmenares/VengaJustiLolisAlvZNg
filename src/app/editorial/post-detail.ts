import { Component, DestroyRef, effect, inject, input, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { settleAwardFragment } from '../awards/awards-2025';
import { contestYearFromId, fallbackContestPost } from '../awards/domain';
import { YearContest } from '../awards/year-contest';
import { Awards2025Page } from '../awards/awards-2025';
import { EDITORIAL } from './editorial.port';
import { httpsImageUrl } from '../media/image-optimize.data';
import { FallbackPanel } from '../shared/fallback-panel';
import { applyPageMeta, postDescription, restorePageMeta } from '../shared/page-meta';

@Component({
  selector: 'app-post-detail',
  imports: [RouterLink, DatePipe, YearContest, Awards2025Page, FallbackPanel],
  template: `
    <div class="container page stack">
      <p><a routerLink="/posts">← Volver a posts</a></p>
      @if (post.isLoading()) {
        <app-fallback-panel kind="loading" title="Cargando el post" message="Estoy buscando esta publicación." />
      }
      @else if (post.value(); as p) {
        <article class="card card__body art">
          @if (cover(p.image); as src) { <img class="cover" [src]="src" [alt]="'Portada: ' + p.title"> }
          <p class="meta">{{ p.createdAt | date: 'longDate' }} · {{ p.authorName }}</p>
          <h1>{{ p.title }}</h1>
          <div class="body">{{ p.body }}</div>
          @if (p.tags.length) { <p class="tags">@for (t of p.tags; track t) { <span class="badge">#{{ t }}</span> }</p> }
        </article>
        @if (p.template === 'awards-results' && p.contestYear) {
          <app-awards-2025 [year]="p.contestYear" />
        } @else if (p.contestYear) {
          <app-year-contest [year]="p.contestYear" />
        }
      } @else {
        <app-fallback-panel kind="missing" title="Este post se lo tragó la Grieta"
                            message="No está publicado o el enlace ya no sirve."
                            actionLabel="Volver a posts" actionLink="/posts" />
      }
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
  private readonly meta = inject(Meta);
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
    inject(DestroyRef).onDestroy(() => restorePageMeta(this.title, this.meta));
    effect(() => {
      if (this.post.isLoading()) return;
      const ready = this.post.value();
      const path = `/posts/${this.id()}`;
      applyPageMeta(this.title, this.meta, ready
        ? { title: `${ready.title} — VengaJustiLolis`, description: postDescription(ready.body), path }
        : { title: 'Te perdiste en la Grieta', description: 'Este post no está en la Grieta.', path });
      const fragment = this.route.snapshot.fragment;
      if (!ready || !fragment) return;
      settleAwardFragment(fragment);
    });
  }
}
