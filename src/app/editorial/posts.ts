import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { CardGrid, CardItem } from '../shared/card-grid';
import { DataTable, TableRow } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { matchesQuery, paginate } from '../shared/list-query';
import { Pagination } from '../shared/pagination';
import { FallbackPanel } from '../shared/fallback-panel';
import { ListView, ViewToggle } from '../shared/view-toggle';
import { httpsImageUrl } from '../media/image-optimize.data';
import { EDITORIAL } from './editorial.port';

@Component({
  selector: 'app-posts',
  imports: [CardGrid, DataTable, FilterBar, Pagination, ViewToggle, FallbackPanel],
  providers: [DatePipe],
  template: `
    <div class="container page stack">
      <h1 class="page-title">Posts del grupo</h1>
      <div class="toolbar">
        <app-filter-bar [query]="query()" [selected]="tag()" [options]="tagOptions()"
                        (queryChange)="setQuery($event)" (selectedChange)="setTag($event)" />
        <app-view-toggle [view]="view()" (viewChange)="view.set($event)" />
      </div>
      @if (posts.isLoading()) {
        <app-fallback-panel kind="loading" title="Cargando posts" message="Estoy sacando las publicaciones del grupo." />
      }
      @if (posts.error()) {
        <app-fallback-panel kind="error" title="No se pudieron cargar los posts" message="Revisa la conexión e inténtalo otra vez."
                            actionLabel="Volver al inicio" actionLink="/" />
      }
      @if (view() === 'cards') {
        <app-card-grid [items]="cards()" empty="No hay posts con ese filtro." />
      } @else {
        <app-data-table [columns]="columns" [rows]="rows()" [showActions]="false" empty="No hay posts con ese filtro." />
      }
      <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
    </div>
  `,
  styles: `.toolbar { display: flex; flex-direction: column; gap: 1.2rem; }`,
})
export class PostsPage {
  private readonly editorial = inject(EDITORIAL);
  private readonly dates = inject(DatePipe);
  protected readonly posts = resource({ loader: () => this.editorial.listPosts() });
  protected readonly query = signal('');
  protected readonly tag = signal('all');
  protected readonly view = signal<ListView>('cards');
  protected readonly page = signal(1);
  protected readonly columns = [
    { key: 'title', label: 'Título' },
    { key: 'author', label: 'Autor' },
    { key: 'date', label: 'Fecha' },
    { key: 'tags', label: 'Etiquetas' },
  ];

  protected readonly filtered = computed(() => {
    const tag = this.tag();
    return (this.posts.value() ?? []).filter(post => {
      const haystack = `${post.title} ${post.authorName} ${post.tags.join(' ')} ${post.body}`;
      return matchesQuery(haystack, this.query()) && (tag === 'all' || post.tags.includes(tag) || (tag === 'premios' && !!post.contestYear));
    });
  });
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 6));
  protected readonly tagOptions = computed(() => {
    const tags = new Set((this.posts.value() ?? []).flatMap(post => post.tags));
    return [{ id: 'all', label: 'Todas' }, { id: 'premios', label: 'Premios' }, ...[...tags].map(tag => ({ id: tag, label: tag }))];
  });
  protected cards(): CardItem[] {
    return this.slice().items.map(post => ({
      id: post.id,
      title: post.title,
      meta: `${this.dates.transform(post.createdAt, 'longDate') ?? ''} · ${post.authorName}`,
      excerpt: post.body.length > 180 ? `${post.body.slice(0, 180)}…` : post.body,
      badge: post.contestYear ? `Premios ${post.contestYear}` : undefined,
      href: ['/posts', post.id],
      image: httpsImageUrl(post.image),
    }));
  }
  protected rows(): TableRow[] {
    return this.slice().items.map(post => ({
      id: post.id,
      href: ['/posts', post.id],
      cells: {
        title: post.title,
        author: post.authorName,
        date: this.dates.transform(post.createdAt, 'shortDate') ?? '',
        tags: post.contestYear ? `Premios ${post.contestYear}` : post.tags.join(', '),
      },
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setTag(value: string) { this.tag.set(value); this.page.set(1); }
}
