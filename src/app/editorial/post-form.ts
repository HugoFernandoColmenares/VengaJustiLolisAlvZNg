import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CategoryForm } from '../awards/category-form';
import { errorText } from '../awards/domain';
import { Post } from '../core/backend/models';
import { httpsImageUrl } from '../media/image-optimize.data';
import { ImageField } from '../media/image-field';
import { EDITORIAL } from './editorial.port';
import { IDENTITY } from '../identity/identity.port';

@Component({
  selector: 'app-post-form',
  imports: [FormsModule, ImageField, CategoryForm],
  template: `
    <div class="stack">
      <form class="card card__body" (ngSubmit)="save()" #pf="ngForm">
        <h2 class="section-title">{{ editing() ? 'Editar post' : 'Nuevo post' }}</h2>
        @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
        @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
        <div class="field"><label for="pt">Título</label><input id="pt" name="title" [(ngModel)]="post.title" required maxlength="140"></div>
        <div class="field"><label for="pb">Contenido</label><textarea id="pb" name="body" [(ngModel)]="post.body" required maxlength="20000"></textarea>
          <span class="hint">Texto plano, hasta 20 000 caracteres. Los saltos de línea se respetan.</span></div>
        <div class="field"><label for="pg">Etiquetas</label><input id="pg" name="tags" [(ngModel)]="post.tags" placeholder="lore, premios"></div>
        <div class="field">
          <label for="py">Año de premios (opcional)</label>
          <input id="py" name="pyear" type="number" min="2000" max="2100" [(ngModel)]="post.contestYear" placeholder="2026">
          <span class="hint">Si lo llenas, el post muestra la encuesta de ese año. Al editar puedes cambiar el año, el tipo de pregunta y las fechas.</span>
        </div>
        <app-image-field label="Portada del post" folder="posts" [url]="post.image" (urlChange)="post.image = $event" (busyChange)="onBusy($event)" />
        <div class="actions">
          <button class="btn btn--pink" type="submit" [disabled]="pf.invalid || uploads() > 0">{{ editing() ? 'Guardar cambios' : 'Publicar' }}</button>
          @if (editing()) { <button class="btn" type="button" (click)="cancel()">Cancelar</button> }
        </div>
      </form>

      @if (surveyYear(); as year) {
        @if (identity.user()?.isAdmin) {
          <app-category-form [year]="year" />
        }
      }

      <section class="card card__body" aria-labelledby="posts-admin">
        <h2 id="posts-admin" class="section-title">Posts publicados</h2>
        <ul class="rows">
          @for (p of posts.value() ?? []; track p.id) {
            <li class="row">
              <span><strong>{{ p.title }}</strong>@if (p.contestYear) { · Premios {{ p.contestYear }} }</span>
              <span class="actions">
                <button class="btn" type="button" (click)="edit(p)">Editar</button>
                @if (identity.user()?.isAdmin) {
                  @if (armed() === p.id) {
                    <button class="btn btn--pink" type="button" (click)="remove(p)">Sí, borrar</button>
                    <button class="btn" type="button" (click)="armed.set(null)">No</button>
                  } @else {
                    <button class="btn" type="button" (click)="armed.set(p.id)">Borrar</button>
                  }
                }
              </span>
            </li>
          } @empty { <li class="notice">Todavía no hay posts.</li> }
        </ul>
      </section>
    </div>
  `,
  styles: `
    .hint { display: block; }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
    .rows { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1.2rem; }
    .row { display: flex; flex-wrap: wrap; gap: .8rem 1.2rem; align-items: center; justify-content: space-between; }
  `,
})
export class PostForm {
  private readonly editorial = inject(EDITORIAL);
  protected readonly identity = inject(IDENTITY);
  private readonly router = inject(Router);
  protected readonly err = signal('');
  protected readonly msg = signal('');
  protected readonly uploads = signal(0);
  protected readonly editing = signal<string | null>(null);
  protected readonly armed = signal<string | null>(null);
  private readonly tick = signal(0);
  protected post = blankPost();
  protected readonly posts = resource({
    params: () => this.tick(),
    loader: () => this.editorial.listPosts(),
  });

  protected surveyYear(): number | null {
    const year = this.post.contestYear ? Number(this.post.contestYear) : null;
    return year && year >= 2000 && year <= 2100 ? year : null;
  }
  protected onBusy(active: boolean) { this.uploads.update(n => Math.max(0, n + (active ? 1 : -1))); }

  protected edit(item: Post) {
    this.err.set('');
    this.msg.set('');
    this.armed.set(null);
    this.editing.set(item.id);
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
    this.post = blankPost();
    this.err.set('');
  }

  protected async save() {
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
        this.tick.update(n => n + 1);
      } else {
        const created = await this.editorial.createPost(draft);
        await this.router.navigate(['/posts', created]);
      }
    } catch (error: unknown) {
      this.err.set(errorText(error, id ? 'No se pudo guardar el post.' : 'No se pudo publicar.'));
    }
  }

  protected async remove(item: Post) {
    this.err.set('');
    try {
      await this.editorial.deletePost(item.id);
      if (this.editing() === item.id) this.cancel();
      this.armed.set(null);
      this.msg.set(`Se borró «${item.title}».`);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo borrar el post.'));
    }
  }
}

function blankPost() {
  return { title: '', body: '', tags: '', image: '', contestYear: null as number | null };
}
