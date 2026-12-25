import { Component, computed, inject, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { errorText } from '../awards/domain';
import { Post } from '../core/backend/models';
import { httpsImageUrl } from '../media/image-optimize.data';
import { ImageField } from '../media/image-field';
import { DataTable, TableRow } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { matchesQuery, paginate } from '../shared/list-query';
import { Pagination } from '../shared/pagination';
import { EDITORIAL } from './editorial.port';
import { IDENTITY } from '../identity/identity.port';

@Component({
  selector: 'app-post-form',
  imports: [FormsModule, ImageField, DataTable, FilterBar, Pagination],
  providers: [DatePipe],
  template: `
    <div class="stack">
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!formOpen()) {
        <div class="actions">
          <button class="btn btn--pink" type="button" (click)="startCreate()">Crear post</button>
        </div>
        <app-filter-bar [query]="query()" [selected]="tag()" [options]="tagOptions()" searchId="admin-posts-buscar" filterId="admin-posts-tag"
                        (queryChange)="setQuery($event)" (selectedChange)="setTag($event)" />
        <app-data-table [columns]="columns" [rows]="rows()" (view)="open($event)" (edit)="editId($event)" (remove)="removeId($event)" />
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      } @else {
        <form class="card card__body" (ngSubmit)="save()" #pf="ngForm">
          <h2 class="section-title">{{ editing() ? (viewOnly() ? 'Ver post' : 'Editar post') : 'Nuevo post' }}</h2>
          <div class="field"><label for="pt">Título</label><input id="pt" name="title" [(ngModel)]="post.title" required maxlength="140" [readonly]="viewOnly()"></div>
          <div class="field"><label for="pb">Contenido</label><textarea id="pb" name="body" [(ngModel)]="post.body" required maxlength="20000" [readonly]="viewOnly()"></textarea>
            <span class="hint">Texto plano, hasta 20 000 caracteres. Los saltos de línea se respetan.</span></div>
          <div class="field"><label for="pg">Etiquetas</label><input id="pg" name="tags" [(ngModel)]="post.tags" placeholder="lore, premios" [readonly]="viewOnly()"></div>
          <div class="field">
            <label for="py">Año de premios (opcional)</label>
            <input id="py" name="pyear" type="number" min="2000" max="2100" [(ngModel)]="post.contestYear" placeholder="2026" [readonly]="viewOnly()">
            <span class="hint">Si lo llenas, el post muestra la encuesta de ese año.</span>
          </div>
          @if (!viewOnly()) {
            <app-image-field label="Portada del post" folder="posts" [url]="post.image" (urlChange)="post.image = $event" (busyChange)="onBusy($event)" />
          }
          <div class="actions">
            @if (!viewOnly()) {
              <button class="btn btn--pink" type="submit" [disabled]="pf.invalid || uploads() > 0">{{ editing() ? 'Guardar cambios' : 'Publicar' }}</button>
            }
            <button class="btn" type="button" (click)="cancel()">Volver a la tabla</button>
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .hint { display: block; }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
  `,
})
export class PostForm {
  private readonly editorial = inject(EDITORIAL);
  protected readonly identity = inject(IDENTITY);
  private readonly router = inject(Router);
  private readonly dates = inject(DatePipe);
  protected readonly err = signal('');
  protected readonly msg = signal('');
  protected readonly uploads = signal(0);
  protected readonly editing = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly viewOnly = signal(false);
  protected readonly query = signal('');
  protected readonly tag = signal('all');
  protected readonly page = signal(1);
  private readonly tick = signal(0);
  protected post = blankPost();
  protected readonly posts = resource({
    params: () => this.tick(),
    loader: () => this.editorial.listPosts(),
  });
  protected readonly columns = [
    { key: 'title', label: 'Título' },
    { key: 'author', label: 'Autor' },
    { key: 'date', label: 'Fecha' },
    { key: 'tags', label: 'Etiquetas' },
  ];
  protected readonly filtered = computed(() => (this.posts.value() ?? []).filter(post => {
    const haystack = `${post.title} ${post.authorName} ${post.tags.join(' ')}`;
    return matchesQuery(haystack, this.query()) && (this.tag() === 'all' || post.tags.includes(this.tag()));
  }));
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected tagOptions() {
    const tags = new Set((this.posts.value() ?? []).flatMap(post => post.tags));
    return [{ id: 'all', label: 'Todas' }, ...[...tags].map(tag => ({ id: tag, label: tag }))];
  }
  protected rows(): TableRow[] {
    return this.slice().items.map(post => ({
      id: post.id,
      cells: {
        title: post.title,
        author: post.authorName,
        date: this.dates.transform(post.createdAt, 'shortDate') ?? '',
        tags: post.contestYear ? `Premios ${post.contestYear}` : post.tags.join(', '),
      },
      canDelete: this.identity.user()?.isAdmin === true,
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setTag(value: string) { this.tag.set(value); this.page.set(1); }
  protected onBusy(active: boolean) { this.uploads.update(n => Math.max(0, n + (active ? 1 : -1))); }

  protected startCreate() {
    this.editing.set(null);
    this.viewOnly.set(false);
    this.post = blankPost();
    this.formOpen.set(true);
    this.err.set('');
  }
  protected open(id: string) {
    const item = (this.posts.value() ?? []).find(post => post.id === id);
    if (!item) return;
    this.fill(item, true);
  }
  protected editId(id: string) {
    const item = (this.posts.value() ?? []).find(post => post.id === id);
    if (item) this.fill(item, false);
  }
  protected async removeId(id: string) {
    const item = (this.posts.value() ?? []).find(post => post.id === id);
    if (!item || !this.identity.user()?.isAdmin) return;
    if (!confirm(`¿Eliminar «${item.title}»?`)) return;
    this.err.set('');
    try {
      await this.editorial.deletePost(item.id);
      this.msg.set(`Se borró «${item.title}».`);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo borrar el post.'));
    }
  }
  private fill(item: Post, viewOnly: boolean) {
    this.err.set('');
    this.msg.set('');
    this.editing.set(item.id);
    this.viewOnly.set(viewOnly);
    this.formOpen.set(true);
    this.post = {
      title: item.title,
      body: item.body,
      tags: item.tags.join(', '),
      image: item.image ?? '',
      contestYear: item.contestYear ?? null,
    };
  }
  protected cancel() {
    this.editing.set(null);
    this.viewOnly.set(false);
    this.formOpen.set(false);
    this.post = blankPost();
    this.err.set('');
  }
  protected async save() {
    if (this.viewOnly()) return;
    this.err.set('');
    this.msg.set('');
    const image = httpsImageUrl(this.post.image);
    const contestYear = this.post.contestYear ? Number(this.post.contestYear) : null;
    const draft = {
      title: this.post.title.trim(),
      body: this.post.body.trim(),
      tags: this.post.tags.split(',').map(t => t.trim()).filter(Boolean),
      image,
      contestYear,
    };
    const id = this.editing();
    try {
      if (id) {
        await this.editorial.updatePost(id, draft);
        this.msg.set('Cambios guardados.');
        this.cancel();
        this.tick.update(n => n + 1);
      } else {
        const created = await this.editorial.createPost(draft);
        await this.router.navigate(['/posts', created]);
      }
    } catch (error: unknown) {
      this.err.set(errorText(error, id ? 'No se pudo guardar el post.' : 'No se pudo publicar.'));
    }
  }
}

function blankPost() {
  return { title: '', body: '', tags: '', image: '', contestYear: null as number | null };
}
