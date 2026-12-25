import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { canParticipate, errorText, hasNickname } from '../awards/domain';
import { AppUser } from '../core/backend/models';
import { IDENTITY } from '../identity/identity.port';
import { CardGrid, CardItem } from '../shared/card-grid';
import { DataTable, TableRow } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { matchesQuery, paginate } from '../shared/list-query';
import { Pagination } from '../shared/pagination';
import { ListView, ViewToggle } from '../shared/view-toggle';
import { FORUM } from './forum.port';
import { AlertService } from '../shared/alert.service';
import { FallbackPanel } from '../shared/fallback-panel';

function forumAccess(current: AppUser | null) {
  return {
    signedIn: !!current,
    canRead: canParticipate(current),
    canWrite: canParticipate(current) && hasNickname(current),
  };
}

@Component({
  selector: 'app-forum-index',
  imports: [RouterLink, FallbackPanel],
  template: `
    <div class="container page stack">
      <h1 class="page-title">Foro VJL</h1>
      <p class="kicker">Cibercafé de la Grieta</p>
      @if (!identity.user()) {
        <p class="notice">Entra y espera la aprobación para leer el foro. <a routerLink="/cuenta">Entrar</a></p>
      } @else if (!identity.user()?.isAdmin && identity.user()?.status !== 'approved') {
        <p class="notice">Tu cuenta tiene que estar aprobada para entrar al foro.</p>
      } @else {
        @if (boards.isLoading()) {
          <app-fallback-panel kind="loading" title="Cargando tableros" message="Estoy abriendo el cibercafé." />
        } @else if (boards.error()) {
          <app-fallback-panel kind="error" title="No se pudieron cargar los tableros" message="Revisa la conexión e inténtalo otra vez." />
        } @else if (!(boards.value() ?? []).length) {
          <app-fallback-panel kind="empty" title="Todavía no hay tableros" message="Un admin puede crearlos desde el panel." />
        }
        <ul class="boards">
          @for (b of boards.value() ?? []; track b.id) {
            <li class="card board">
              <a [routerLink]="['/foro', b.id]">
                <span class="board__name">{{ b.name }}</span>
                <span class="board__desc">{{ b.description }}</span>
              </a>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .boards { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1.2rem; }
    .board a { display: flex; flex-direction: column; gap: .4rem; padding: 1.6rem; color: inherit; text-decoration: none; min-height: 4.4rem; }
    .board__name { font-family: var(--f-display); font-size: 2.4rem; }
    .board__desc { font-size: 1.6rem; }
  `,
})
export class ForumIndexPage {
  protected readonly identity = inject(IDENTITY);
  private readonly forum = inject(FORUM);
  protected readonly boards = resource({
    params: () => this.identity.user()?.uid ?? null,
    loader: async ({ params }) => params ? this.forum.listBoards() : [],
  });
}

@Component({
  selector: 'app-forum-board',
  imports: [RouterLink, FormsModule, CardGrid, DataTable, FilterBar, Pagination, ViewToggle, FallbackPanel],
  providers: [DatePipe],
  template: `
    <div class="container page stack">
      <p class="crumbs"><a routerLink="/foro">Foro</a> » {{ boardName() }}</p>
      <h1 class="page-title">{{ boardName() }}</h1>
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!access().signedIn) {
        <p class="notice">Entra y espera la aprobación para leer el foro. <a routerLink="/cuenta">Entrar</a></p>
      } @else if (!access().canRead) {
        <p class="notice">Tu cuenta tiene que estar aprobada para entrar al foro.</p>
      } @else if (!boards.isLoading() && boards.value() && !boards.value()!.some(board => board.id === boardId())) {
        <app-fallback-panel kind="missing" title="Ese tablero no existe" message="Puede que lo hayan borrado o que el enlace esté mal."
                            actionLabel="Volver al foro" actionLink="/foro" />
      } @else {
        @if (access().canWrite) {
          <form class="card card__body" (ngSubmit)="create()">
            <h2 class="section-title">Nuevo tema</h2>
            <div class="field"><label for="tt">Título</label><input id="tt" name="tt" [(ngModel)]="title" maxlength="120"></div>
            <div class="field"><label for="tb">Mensaje</label><textarea id="tb" name="tb" [(ngModel)]="body" maxlength="5000"></textarea></div>
            <button class="btn btn--yellow" type="submit">Publicar tema</button>
          </form>
        } @else {
          <p class="notice">Guarda un apodo en <a routerLink="/cuenta">tu cuenta</a> para publicar.</p>
        }
        @if (threads.isLoading()) { <p class="notice" role="status">Cargando temas…</p> }
        @if (threads.error()) { <p class="notice notice--error" role="alert">No se pudieron cargar los temas.</p> }
        <app-filter-bar [query]="query()" [selected]="state()" [options]="stateOptions" searchId="foro-buscar" filterId="foro-estado"
                        placeholder="Título o etiqueta" (queryChange)="setQuery($event)" (selectedChange)="setState($event)" />
        <app-view-toggle [view]="view()" (viewChange)="view.set($event)" />
        @if (view() === 'cards') {
          <app-card-grid [items]="cards()" empty="No hay temas con ese filtro." />
        } @else {
          <app-data-table [columns]="columns" [rows]="rows()" [showActions]="false" empty="No hay temas con ese filtro." />
        }
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      }
    </div>
  `,
  styles: `
    .crumbs { font-family: var(--f-body); }
    .threads { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1rem; }
    .thread a { display: flex; flex-wrap: wrap; gap: .8rem; align-items: center; padding: 1.4rem; color: inherit; text-decoration: none; min-height: 4.4rem; }
    .meta { font-size: 1.5rem; color: var(--c-muted); }
  `,
})
export class ForumBoardPage {
  readonly boardId = input.required<string>();
  protected readonly identity = inject(IDENTITY);
  private readonly forum = inject(FORUM);
  private readonly alerts = inject(AlertService);
  private readonly router = inject(Router);
  protected title = '';
  protected body = '';
  protected readonly err = signal('');
  private readonly tick = signal(0);
  protected readonly access = () => forumAccess(this.identity.user());
  protected readonly threads = resource({
    params: () => ({ id: this.boardId(), tick: this.tick(), uid: this.identity.user()?.uid ?? null, canRead: this.access().canRead }),
    loader: ({ params }) => params.canRead ? this.forum.listThreads(params.id) : Promise.resolve([]),
  });
  protected readonly boards = resource({ loader: () => this.forum.listBoards() });
  private readonly dates = inject(DatePipe);
  protected readonly query = signal('');
  protected readonly state = signal('all');
  protected readonly view = signal<ListView>('cards');
  protected readonly page = signal(1);
  protected readonly stateOptions = [
    { id: 'all', label: 'Todos' },
    { id: 'pinned', label: 'Fijados' },
    { id: 'locked', label: 'Cerrados' },
    { id: 'open', label: 'Abiertos' },
  ];
  protected readonly columns = [
    { key: 'title', label: 'Tema' },
    { key: 'replies', label: 'Respuestas' },
    { key: 'state', label: 'Estado' },
    { key: 'updated', label: 'Actualizado' },
  ];
  protected readonly filtered = computed(() => (this.threads.value() ?? []).filter(thread => {
    const haystack = `${thread.title} ${thread.tags.join(' ')}`;
    const state = this.state();
    return matchesQuery(haystack, this.query())
      && (state === 'all' || (state === 'pinned' && thread.pinned) || (state === 'locked' && thread.locked) || (state === 'open' && !thread.locked));
  }));
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected cards(): CardItem[] {
    return this.slice().items.map(thread => ({
      id: thread.id,
      title: thread.title,
      meta: `${thread.replyCount} respuestas · ${this.dates.transform(thread.lastPostAt, 'short') ?? ''}`,
      badge: thread.pinned ? 'Fijado' : thread.locked ? 'Cerrado' : undefined,
      href: ['/foro', this.boardId(), thread.id],
    }));
  }
  protected rows(): TableRow[] {
    return this.slice().items.map(thread => ({
      id: thread.id,
      href: ['/foro', this.boardId(), thread.id],
      cells: {
        title: thread.title,
        replies: String(thread.replyCount),
        state: thread.pinned ? 'Fijado' : thread.locked ? 'Cerrado' : 'Abierto',
        updated: this.dates.transform(thread.lastPostAt, 'short') ?? '',
      },
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setState(value: string) { this.state.set(value); this.page.set(1); }
  protected boardName() {
    return this.boards.value()?.find(b => b.id === this.boardId())?.name ?? this.boardId();
  }
  protected async create() {
    this.err.set('');
    try {
      const id = await this.forum.createThread({ boardId: this.boardId(), title: this.title, body: this.body, tags: [] });
      this.alerts.success('El tema quedó publicado.');
      await this.router.navigate(['/foro', this.boardId(), id]);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo crear el tema.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
}

@Component({
  selector: 'app-forum-thread',
  imports: [RouterLink, FormsModule, DatePipe, FallbackPanel],
  template: `
    <div class="container page stack">
      <p class="crumbs"><a routerLink="/foro">Foro</a> » <a [routerLink]="['/foro', boardId()]">{{ boardId() }}</a> » Tema</p>
      @if (!access().signedIn) {
        <p class="notice">Entra y espera la aprobación para leer el foro. <a routerLink="/cuenta">Entrar</a></p>
      } @else if (!access().canRead) {
        <p class="notice">Tu cuenta tiene que estar aprobada para entrar al foro.</p>
      } @else if (!thread.isLoading() && !thread.value()) {
        <app-fallback-panel kind="missing" title="Ese tema no existe" message="Puede que esté oculto o que el enlace ya no sirva."
                            actionLabel="Volver al tablero" [actionLink]="['/foro', boardId()]" />
      } @else {
        @if (thread.value(); as t) {
          <h1 class="page-title">{{ t.title }}</h1>
          @if (identity.user()?.isStaff) {
            <div class="actions">
              <button class="btn" type="button" (click)="mod({ pinned: !t.pinned })">{{ t.pinned ? 'Desfijar' : 'Fijar' }}</button>
              <button class="btn" type="button" (click)="mod({ locked: !t.locked })">{{ t.locked ? 'Abrir' : 'Cerrar' }}</button>
              <button class="btn" type="button" (click)="mod({ hidden: !t.hidden })">{{ t.hidden ? 'Mostrar' : 'Ocultar' }}</button>
            </div>
          }
        }
        @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
        @if (posts.isLoading()) { <p class="notice" role="status">Cargando mensajes…</p> }
        @if (posts.error()) { <p class="notice notice--error" role="alert">No se pudieron cargar los mensajes.</p> }
        <ul class="posts">
          @for (p of posts.value() ?? []; track p.id; let i = $index) {
            <li class="card post">
              <div class="post__who">
                <strong>{{ names()[p.authorUid] || 'Habitante' }}</strong>
                <span class="meta">#{{ i + 1 }} · {{ p.createdAt | date: 'short' }}</span>
              </div>
              <div class="post__body">
                @if (p.quote) { <blockquote>{{ p.quote.author }} escribió: {{ p.quote.excerpt }}</blockquote> }
                <p>{{ p.body }}</p>
                @if (access().canWrite) {
                  <div class="actions">
                    <button class="btn" type="button" (click)="quote(p.authorUid, p.body)">Citar</button>
                    @if (p.authorUid === identity.user()?.uid) { <button class="btn" type="button" (click)="edit(p.id, p.body)">Editar</button> }
                    <button class="btn" type="button" (click)="report(p.id)">Reportar</button>
                  </div>
                }
              </div>
            </li>
          }
        </ul>
        @if (thread.value()?.locked) {
          <p class="notice">Este tema está cerrado.</p>
        } @else if (access().canWrite) {
          <form class="card card__body" (ngSubmit)="reply()">
            <div class="field"><label for="rb">Responder</label><textarea id="rb" name="rb" [(ngModel)]="replyBody" maxlength="5000"></textarea></div>
            <button class="btn btn--yellow" type="submit">Enviar</button>
          </form>
        } @else {
          <p class="notice">Guarda un apodo en <a routerLink="/cuenta">tu cuenta</a> para responder.</p>
        }
      }
    </div>
  `,
  styles: `
    .posts { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1.2rem; }
    .post { display: grid; gap: 1.2rem; padding: 1.6rem; }
    @media (min-width: 768px) { .post { grid-template-columns: 18rem 1fr; } }
    .post__who { display: flex; flex-direction: column; gap: .4rem; }
    .meta { font-size: 1.5rem; color: var(--c-muted); }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
    blockquote { margin: 0 0 1rem; padding: .8rem 1.2rem; border: 2px solid #000; background: #fff; }
    .post__body p { white-space: pre-line; }
  `,
})
export class ForumThreadPage {
  readonly boardId = input.required<string>();
  readonly threadId = input.required<string>();
  protected readonly identity = inject(IDENTITY);
  private readonly forum = inject(FORUM);
  private readonly alerts = inject(AlertService);
  protected replyBody = '';
  protected quoted: { author: string; excerpt: string } | null = null;
  protected readonly err = signal('');
  private readonly tick = signal(0);
  protected readonly access = () => forumAccess(this.identity.user());
  protected readonly thread = resource({
    params: () => ({ id: this.threadId(), tick: this.tick(), canRead: this.access().canRead }),
    loader: ({ params }) => params.canRead ? this.forum.getThread(params.id) : Promise.resolve(null),
  });
  protected readonly posts = resource({
    params: () => ({ id: this.threadId(), tick: this.tick(), canRead: this.access().canRead }),
    loader: ({ params }) => params.canRead ? this.forum.listThreadPosts(params.id) : Promise.resolve([]),
  });
  protected readonly names = signal<Record<string, string>>({});

  constructor() {
    effect(() => {
      const posts = this.posts.value();
      if (!posts?.length) return;
      const uids = [...new Set(posts.map(p => p.authorUid))];
      void Promise.all(uids.map(async uid => {
        const profile = await this.forum.getPublicProfile(uid);
        return [uid, profile?.nickname?.trim() || 'Habitante'] as const;
      })).then(pairs => this.names.set(Object.fromEntries(pairs)));
    });
  }

  protected async reply() {
    this.err.set('');
    try {
      await this.forum.reply(this.threadId(), this.replyBody, this.quoted);
      this.replyBody = '';
      this.quoted = null;
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo responder.'));
    }
  }
  protected quote(uid: string, body: string) {
    this.quoted = { author: this.names()[uid] || 'Habitante', excerpt: body.slice(0, 140) };
    this.replyBody = '';
  }
  protected async edit(id: string, body: string) {
    const next = await this.alerts.prompt({ title: 'Editar mensaje', message: 'Cambia el texto y guarda.', value: body, confirmLabel: 'Guardar' });
    if (next == null) return;
    try {
      await this.forum.editPost(id, next);
      this.alerts.success('El mensaje quedó actualizado.');
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo editar.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
  protected async report(postId: string) {
    const reason = await this.alerts.prompt({ title: 'Reportar mensaje', message: 'Cuenta el motivo del reporte.', placeholder: 'Motivo', confirmLabel: 'Enviar reporte' });
    if (!reason?.trim()) return;
    try {
      await this.forum.reportPost(postId, this.threadId(), reason);
      this.alerts.success('El reporte quedó enviado.');
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo reportar.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
  protected async mod(patch: { pinned?: boolean; locked?: boolean; hidden?: boolean }) {
    await this.forum.moderateThread(this.threadId(), patch);
    this.tick.update(n => n + 1);
  }
}
