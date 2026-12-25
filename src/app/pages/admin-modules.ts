import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountRoster } from '../identity/account-roster';
import { PostForm } from '../editorial/post-form';
import { CategoryForm } from '../awards/category-form';
import { SITE } from '../site/site.port';
import { FORUM } from '../forum/forum.port';
import { IDENTITY } from '../identity/identity.port';
import { AWARDS } from '../awards/awards.port';
import { errorText, fromDatetimeLocal, toDatetimeLocal } from '../awards/domain';
import { AwardsArchive, ForumBoard, LoreCast, LoreCharacter, LoreFaction, LoreWorld, Poll, PollStatus, SiteConfig } from '../core/backend/models';
import { DEFAULT_SITE } from '../site/site-defaults';
import { AlertService } from '../shared/alert.service';
import { DataTable, TableRow } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { daysUntil, matchesQuery, paginate } from '../shared/list-query';
import { Pagination } from '../shared/pagination';

@Component({
  selector: 'app-admin-users',
  imports: [AccountRoster],
  template: `<app-account-roster />`,
})
export class AdminUsersPage {}

@Component({
  selector: 'app-admin-blog',
  imports: [PostForm],
  template: `<app-post-form />`,
})
export class AdminBlogPage {}

@Component({
  selector: 'app-admin-votes',
  imports: [FormsModule, CategoryForm, DataTable, FilterBar, Pagination],
  template: `
    <section class="stack">
      <h2 class="section-title">Votaciones</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!formOpen() && !questionsFor()) {
        <div class="actions"><button class="btn btn--yellow" type="button" (click)="startCreate()">Crear votación</button></div>
        <app-filter-bar [query]="query()" [selected]="state()" [options]="stateOptions" searchId="poll-buscar" filterId="poll-estado"
                        placeholder="Título o año" (queryChange)="setQuery($event)" (selectedChange)="setState($event)" />
        <app-data-table [columns]="columns" [rows]="rows()" (view)="openPoll($event, true)" (edit)="openPoll($event, false)" (remove)="removePoll($event)" />
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      } @else if (formOpen()) {
        <form class="card card__body stack" (ngSubmit)="savePoll()">
          <h3 class="section-title">{{ editing() ? (viewOnly() ? 'Ver votación' : 'Editar votación') : 'Nueva votación' }}</h3>
          <div class="field"><label for="ptitle">Título</label><input id="ptitle" name="ptitle" [(ngModel)]="draft.title" required [readonly]="viewOnly()"></div>
          <div class="field"><label for="pdesc">Descripción</label><textarea id="pdesc" name="pdesc" [(ngModel)]="draft.description" [readonly]="viewOnly()"></textarea></div>
          <div class="field"><label for="pyear">Año</label><input id="pyear" type="number" name="pyear" [(ngModel)]="draft.year" required [readonly]="viewOnly()"></div>
          <div class="field"><label for="pstart">Inicio</label><input id="pstart" type="datetime-local" name="pstart" [(ngModel)]="draft.opensAt" [readonly]="viewOnly()"></div>
          <div class="field"><label for="pend">Fin</label><input id="pend" type="datetime-local" name="pend" [(ngModel)]="draft.closesAt" [readonly]="viewOnly()"></div>
          <div class="field">
            <label for="pstatus">Estado</label>
            <select id="pstatus" name="pstatus" [(ngModel)]="draft.status" [disabled]="viewOnly()">
              <option value="draft">Borrador</option>
              <option value="open">Abierta</option>
              <option value="closed">Cerrada</option>
              <option value="archived">Archivada</option>
            </select>
          </div>
          <p class="hint">Días para finalizar: {{ daysLeft() ?? 'sin fecha de fin' }}</p>
          <p class="hint">Preguntas: {{ draft.questions.length }}</p>
          <div class="actions">
            @if (!viewOnly()) { <button class="btn btn--yellow" type="submit">Guardar votación</button> }
            @if (editing()) { <button class="btn" type="button" (click)="showQuestions()">Ver preguntas</button> }
            <button class="btn" type="button" (click)="closeForm()">Volver a la tabla</button>
          </div>
        </form>
      } @else if (questionsFor(); as poll) {
        <p><button class="btn" type="button" (click)="questionsFor.set(null)">← Votaciones</button></p>
        <h3 class="section-title">Preguntas de {{ poll.title }}</h3>
        <app-category-form [year]="poll.year" [pollId]="poll.id" />
      }
    </section>
  `,
  styles: `.actions { display: flex; flex-wrap: wrap; gap: .8rem; } .hint { display: block; }`,
})
export class AdminVotesPage {
  private readonly awards = inject(AWARDS);
  private readonly alerts = inject(AlertService);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly query = signal('');
  protected readonly state = signal('all');
  protected readonly page = signal(1);
  protected readonly formOpen = signal(false);
  protected readonly viewOnly = signal(false);
  protected readonly editing = signal<string | null>(null);
  protected readonly questionsFor = signal<Poll | null>(null);
  private readonly tick = signal(0);
  protected draft = blankPoll();
  protected readonly polls = resource({ params: () => this.tick(), loader: () => this.awards.listPolls() });
  protected readonly stateOptions = [
    { id: 'all', label: 'Todas' },
    { id: 'draft', label: 'Borrador' },
    { id: 'open', label: 'Abiertas' },
    { id: 'closed', label: 'Cerradas' },
    { id: 'archived', label: 'Archivadas' },
  ];
  protected readonly columns = [
    { key: 'title', label: 'Título' },
    { key: 'year', label: 'Año' },
    { key: 'status', label: 'Estado' },
    { key: 'days', label: 'Días' },
    { key: 'questions', label: 'Preguntas' },
  ];
  protected readonly filtered = computed(() => (this.polls.value() ?? []).filter(poll => {
    return matchesQuery(`${poll.title} ${poll.year} ${poll.description}`, this.query())
      && (this.state() === 'all' || poll.status === this.state());
  }));
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected rows(): TableRow[] {
    return this.slice().items.map(poll => ({
      id: poll.id,
      cells: {
        title: poll.title,
        year: String(poll.year),
        status: poll.status === 'open' ? 'Abierta' : poll.status === 'closed' ? 'Cerrada' : poll.status === 'archived' ? 'Archivada' : 'Borrador',
        days: String(daysUntil(poll.closesAt) ?? '—'),
        questions: String(poll.questions.length),
      },
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setState(value: string) { this.state.set(value); this.page.set(1); }
  protected daysLeft() { return daysUntil(fromDatetimeLocal(this.draft.closesAt)); }
  protected startCreate() {
    this.editing.set(null);
    this.viewOnly.set(false);
    this.draft = blankPoll();
    this.formOpen.set(true);
  }
  protected openPoll(id: string, viewOnly: boolean) {
    const poll = (this.polls.value() ?? []).find(item => item.id === id);
    if (!poll) return;
    this.editing.set(poll.id);
    this.viewOnly.set(viewOnly);
    this.formOpen.set(true);
    this.draft = {
      title: poll.title,
      description: poll.description,
      year: poll.year,
      opensAt: toDatetimeLocal(poll.opensAt),
      closesAt: toDatetimeLocal(poll.closesAt),
      status: poll.status,
      questions: poll.questions,
    };
  }
  protected showQuestions() {
    const id = this.editing();
    const poll = (this.polls.value() ?? []).find(item => item.id === id);
    if (!poll) return;
    this.formOpen.set(false);
    this.questionsFor.set(poll);
  }
  protected closeForm() {
    this.formOpen.set(false);
    this.editing.set(null);
    this.viewOnly.set(false);
  }
  protected async savePoll() {
    if (this.viewOnly()) return;
    this.err.set('');
    try {
      const id = this.editing() || `premios-${this.draft.year}`;
      await this.awards.savePoll({
        id,
        title: this.draft.title,
        description: this.draft.description,
        year: Number(this.draft.year),
        opensAt: fromDatetimeLocal(this.draft.opensAt),
        closesAt: fromDatetimeLocal(this.draft.closesAt),
        status: this.draft.status,
        questions: this.draft.questions,
      });
      this.msg.set('Votación guardada.');
      this.alerts.success('La votación quedó guardada.');
      this.closeForm();
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo guardar la votación.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
  protected async removePoll(id: string) {
    const ok = await this.alerts.confirm({
      title: 'Archivar votación',
      message: '¿Archivar esta votación? Dejará de estar activa.',
      tone: 'danger',
      confirmLabel: 'Archivar',
    });
    if (!ok) return;
    try {
      await this.awards.deletePoll(id);
      this.msg.set('Votación archivada.');
      this.alerts.success('La votación quedó archivada.');
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo archivar la votación.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
}

@Component({
  selector: 'app-admin-archive',
  imports: [FormsModule, DataTable, FilterBar, Pagination],
  template: `
    <section class="stack">
      <h2 class="section-title">Archivo de premios</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!formOpen()) {
        <div class="actions"><button class="btn btn--yellow" type="button" (click)="startCreate()">Crear archivo</button></div>
        <app-filter-bar [query]="query()" [selected]="'all'" [options]="[]" searchId="archivo-buscar" placeholder="Año o título"
                        (queryChange)="setQuery($event)" />
        <app-data-table [columns]="columns" [rows]="rows()" (view)="openYear($event, true)" (edit)="openYear($event, false)" (remove)="removeYear($event)" />
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      } @else {
        <form class="card card__body stack" (ngSubmit)="save()">
          <h3 class="section-title">{{ viewOnly() ? 'Ver archivo' : 'Editar archivo' }} {{ year() }}</h3>
          <div class="field"><label for="ay">Año</label><input id="ay" type="number" [ngModel]="year()" (ngModelChange)="year.set(+$event)" name="ay" [readonly]="viewOnly() || !!editing()"></div>
          <div class="field"><label for="at">Título</label><input id="at" name="at" [(ngModel)]="title" [readonly]="viewOnly()"></div>
          <p class="hint">Las categorías y opiniones se leen del backend. El post premios-{{ year() }} muestra este archivo.</p>
          <div class="field"><label for="aj">Contenido</label><textarea id="aj" name="aj" [(ngModel)]="json" [readonly]="viewOnly()"></textarea></div>
          @if (!viewOnly()) { <button class="btn btn--yellow" type="submit">Guardar archivo</button> }
          <button class="btn" type="button" (click)="formOpen.set(false)">Volver a la tabla</button>
        </form>
      }
    </section>
  `,
  styles: `.actions { display: flex; flex-wrap: wrap; gap: .8rem; } .hint { display: block; }`,
})
export class AdminArchivePage {
  private readonly site = inject(SITE);
  protected readonly year = signal(2025);
  protected title = '';
  protected json = '';
  protected readonly query = signal('');
  protected readonly page = signal(1);
  protected readonly formOpen = signal(false);
  protected readonly viewOnly = signal(false);
  protected readonly editing = signal(false);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  private readonly tick = signal(0);
  protected readonly archives = resource({
    params: () => this.tick(),
    loader: async () => {
      const years = [2025, 2026, 2027];
      const found = await Promise.all(years.map(async year => this.site.getAwardsArchive(year)));
      return found.filter((item): item is AwardsArchive => !!item);
    },
  });
  protected readonly columns = [
    { key: 'year', label: 'Año' },
    { key: 'title', label: 'Título' },
    { key: 'cats', label: 'Categorías' },
  ];
  protected readonly filtered = computed(() => (this.archives.value() ?? []).filter(item => matchesQuery(`${item.year} ${item.title}`, this.query())));
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected rows(): TableRow[] {
    return this.slice().items.map(item => ({
      id: String(item.year),
      cells: { year: String(item.year), title: item.title, cats: String(item.categories.length) },
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected startCreate() {
    this.editing.set(false);
    this.viewOnly.set(false);
    this.year.set(2025);
    this.title = '';
    this.json = JSON.stringify({ categories: [], opinions: [] }, null, 2);
    this.formOpen.set(true);
  }
  protected async openYear(id: string, viewOnly: boolean) {
    await this.load(Number(id));
    this.editing.set(true);
    this.viewOnly.set(viewOnly);
    this.formOpen.set(true);
  }
  protected async load(year: number) {
    this.year.set(year);
    const archive = await this.site.getAwardsArchive(year);
    this.title = archive?.title ?? `Premios ${year}`;
    this.json = JSON.stringify({ categories: archive?.categories ?? [], opinions: archive?.opinions ?? [] }, null, 2);
  }
  protected async save() {
    if (this.viewOnly()) return;
    this.err.set('');
    try {
      const parsed = JSON.parse(this.json) as Pick<AwardsArchive, 'categories' | 'opinions'>;
      await this.site.saveAwardsArchive({
        year: this.year(), title: this.title, closedAt: Date.now(),
        categories: parsed.categories ?? [], opinions: parsed.opinions ?? [],
      });
      this.msg.set('Archivo guardado.');
      this.formOpen.set(false);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo guardar el archivo.'));
    }
  }
  protected async removeYear(id: string) {
    this.err.set('El archivo no se borra desde aquí: edítalo o déjalo vacío.');
    void id;
  }
}

@Component({
  selector: 'app-admin-lore',
  imports: [FormsModule, DataTable, FilterBar, Pagination],
  template: `
    <section class="stack">
      <h2 class="section-title">Lore y elenco</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!formOpen()) {
        <div class="actions">
          <button class="btn btn--yellow" type="button" (click)="startCharacter()">Crear personaje</button>
          <button class="btn" type="button" (click)="startFaction()">Crear grupo</button>
          <button class="btn" type="button" (click)="editWorld()">Editar mundo</button>
        </div>
        <app-filter-bar [query]="query()" [selected]="kind()" [options]="kindOptions" searchId="lore-buscar" filterId="lore-tipo"
                        placeholder="Nombre o texto" (queryChange)="setQuery($event)" (selectedChange)="setKind($event)" />
        <app-data-table [columns]="columns" [rows]="rows()" (view)="openRow($event, true)" (edit)="openRow($event, false)" (remove)="removeRow($event)" />
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      } @else if (mode() === 'world') {
        <form class="card card__body stack" (ngSubmit)="saveWorld()">
          <h3 class="section-title">Mundo</h3>
          <div class="field"><label for="lt">Lema</label><input id="lt" name="lt" [(ngModel)]="tagline" [readonly]="viewOnly()"></div>
          <div class="field"><label for="lg">Estado del juego</label><input id="lg" name="lg" [(ngModel)]="gameStatus" [readonly]="viewOnly()"></div>
          <div class="field"><label for="li">Título de intro</label><input id="li" name="li" [(ngModel)]="introTitle" [readonly]="viewOnly()"></div>
          <div class="field"><label for="lq">Cita</label><input id="lq" name="lq" [(ngModel)]="quote" [readonly]="viewOnly()"></div>
          <div class="field"><label for="ls">Sinopsis (un párrafo por línea)</label><textarea id="ls" name="ls" [(ngModel)]="synopsis" [readonly]="viewOnly()"></textarea></div>
          <div class="field"><label for="ln">Intro (un párrafo por línea)</label><textarea id="ln" name="ln" [(ngModel)]="intro" [readonly]="viewOnly()"></textarea></div>
          <div class="field"><label for="lw">Título de gameplay</label><input id="lw" name="lw" [(ngModel)]="gameplayTitle" [readonly]="viewOnly()"></div>
          <div class="field"><label for="lp">Gameplay (un párrafo por línea)</label><textarea id="lp" name="lp" [(ngModel)]="gameplayParagraphs" [readonly]="viewOnly()"></textarea></div>
          <div class="field"><label for="lb">Reglas (una por línea)</label><textarea id="lb" name="lb" [(ngModel)]="gameplayBullets" [readonly]="viewOnly()"></textarea></div>
          <div class="field"><label for="ll">Ubicaciones (JSON)</label><textarea id="ll" name="ll" [(ngModel)]="locationsJson" [readonly]="viewOnly()"></textarea></div>
          @if (!viewOnly()) { <button class="btn btn--yellow" type="submit">Guardar mundo</button> }
          <button class="btn" type="button" (click)="formOpen.set(false)">Volver a la tabla</button>
        </form>
      } @else if (mode() === 'character') {
        <form class="card card__body stack" (ngSubmit)="saveCharacter()">
          <h3 class="section-title">Personaje</h3>
          <div class="field"><label for="cn">Nombre</label><input id="cn" name="cn" [(ngModel)]="character.name" required [readonly]="viewOnly()"></div>
          <div class="field"><label for="cb">Bio</label><textarea id="cb" name="cb" [(ngModel)]="character.bio" [readonly]="viewOnly()"></textarea></div>
          <div class="field"><label for="cc">Color</label><input id="cc" name="cc" [(ngModel)]="character.color" [readonly]="viewOnly()"></div>
          <div class="field"><label for="ci">Imagen (URL https)</label><input id="ci" name="ci" [(ngModel)]="character.image" [readonly]="viewOnly()"></div>
          <div class="field"><label for="co">Orden</label><input id="co" type="number" name="co" [(ngModel)]="character.order" [readonly]="viewOnly()"></div>
          @if (!viewOnly()) { <button class="btn btn--yellow" type="submit">Guardar personaje</button> }
          <button class="btn" type="button" (click)="formOpen.set(false)">Volver a la tabla</button>
        </form>
      } @else {
        <form class="card card__body stack" (ngSubmit)="saveFaction()">
          <h3 class="section-title">Grupo</h3>
          <div class="field"><label for="fn">Nombre</label><input id="fn" name="fn" [(ngModel)]="faction.name" required [readonly]="viewOnly()"></div>
          <div class="field"><label for="ft">Texto</label><textarea id="ft" name="ft" [(ngModel)]="faction.text" [readonly]="viewOnly()"></textarea></div>
          <div class="field"><label for="fc">Color</label><input id="fc" name="fc" [(ngModel)]="faction.color" [readonly]="viewOnly()"></div>
          @if (!viewOnly()) { <button class="btn btn--yellow" type="submit">Guardar grupo</button> }
          <button class="btn" type="button" (click)="formOpen.set(false)">Volver a la tabla</button>
        </form>
      }
    </section>
  `,
  styles: `.actions { display: flex; flex-wrap: wrap; gap: .8rem; }`,
})
export class AdminLorePage {
  private readonly site = inject(SITE);
  private readonly alerts = inject(AlertService);
  protected tagline = '';
  protected synopsis = '';
  protected gameStatus = '';
  protected introTitle = '';
  protected quote = '';
  protected intro = '';
  protected gameplayTitle = '';
  protected gameplayParagraphs = '';
  protected gameplayBullets = '';
  protected locationsJson = '[]';
  protected character: LoreCharacter = blankCharacter();
  protected faction: LoreFaction = { name: '', color: '#00BFFF', text: '' };
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly query = signal('');
  protected readonly kind = signal('all');
  protected readonly page = signal(1);
  protected readonly formOpen = signal(false);
  protected readonly viewOnly = signal(false);
  protected readonly mode = signal<'world' | 'character' | 'faction'>('character');
  private world: LoreWorld | null = null;
  private cast: LoreCast = { characters: [], factions: [] };
  private readonly tick = signal(0);
  protected readonly data = resource({
    params: () => this.tick(),
    loader: async () => {
      const [world, cast] = await Promise.all([this.site.getLoreWorld(), this.site.getLoreCast()]);
      this.world = world;
      this.cast = cast;
      this.tagline = world.tagline;
      this.synopsis = world.synopsis.join('\n');
      this.gameStatus = world.gameStatus;
      this.introTitle = world.introTitle;
      this.quote = world.quote;
      this.intro = world.intro.join('\n');
      this.gameplayTitle = world.gameplay.title;
      this.gameplayParagraphs = world.gameplay.paragraphs.join('\n');
      this.gameplayBullets = world.gameplay.bullets.join('\n');
      this.locationsJson = JSON.stringify(world.locations, null, 2);
      return { world, cast };
    },
  });
  protected readonly kindOptions = [
    { id: 'all', label: 'Todo' },
    { id: 'character', label: 'Personajes' },
    { id: 'faction', label: 'Grupos' },
  ];
  protected readonly columns = [
    { key: 'name', label: 'Nombre' },
    { key: 'kind', label: 'Tipo' },
    { key: 'text', label: 'Texto' },
  ];
  protected readonly items = computed(() => {
    const cast = this.data.value()?.cast ?? { characters: [], factions: [] };
    const characters = cast.characters.map(item => ({ id: `c:${item.id}`, name: item.name, kind: 'Personaje', text: item.bio, type: 'character' as const }));
    const factions = cast.factions.map(item => ({ id: `f:${item.name}`, name: item.name, kind: 'Grupo', text: item.text, type: 'faction' as const }));
    return [...characters, ...factions];
  });
  protected readonly filtered = computed(() => this.items().filter(item => {
    return matchesQuery(`${item.name} ${item.text}`, this.query())
      && (this.kind() === 'all' || item.type === this.kind());
  }));
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected rows(): TableRow[] {
    return this.slice().items.map(item => ({
      id: item.id,
      cells: { name: item.name, kind: item.kind, text: item.text },
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setKind(value: string) { this.kind.set(value); this.page.set(1); }
  protected startCharacter() {
    this.mode.set('character');
    this.viewOnly.set(false);
    this.character = blankCharacter();
    this.formOpen.set(true);
  }
  protected startFaction() {
    this.mode.set('faction');
    this.viewOnly.set(false);
    this.faction = { name: '', color: '#00BFFF', text: '' };
    this.formOpen.set(true);
  }
  protected editWorld() {
    this.mode.set('world');
    this.viewOnly.set(false);
    this.formOpen.set(true);
  }
  protected openRow(id: string, viewOnly: boolean) {
    this.viewOnly.set(viewOnly);
    this.formOpen.set(true);
    if (id.startsWith('c:')) {
      const found = this.cast.characters.find(item => item.id === id.slice(2));
      if (found) {
        this.mode.set('character');
        this.character = { ...found };
      }
    } else {
      const found = this.cast.factions.find(item => item.name === id.slice(2));
      if (found) {
        this.mode.set('faction');
        this.faction = { ...found };
      }
    }
  }
  protected async removeRow(id: string) {
    const ok = await this.alerts.confirm({
      title: 'Eliminar del lore',
      message: '¿Eliminar este elemento del lore?',
      tone: 'danger',
      confirmLabel: 'Eliminar',
    });
    if (!ok) return;
    if (id.startsWith('c:')) this.cast = { ...this.cast, characters: this.cast.characters.filter(item => item.id !== id.slice(2)) };
    else this.cast = { ...this.cast, factions: this.cast.factions.filter(item => item.name !== id.slice(2)) };
    await this.persistCast();
  }
  protected async saveWorld() {
    if (this.viewOnly() || !this.world) return;
    this.err.set('');
    try {
      const locations = JSON.parse(this.locationsJson) as LoreWorld['locations'];
      if (!Array.isArray(locations)) throw new Error('Las ubicaciones tienen que ser una lista.');
      await this.site.saveLoreWorld({
        ...this.world,
        tagline: this.tagline,
        gameStatus: this.gameStatus,
        introTitle: this.introTitle,
        quote: this.quote,
        synopsis: this.synopsis.split('\n').map(s => s.trim()).filter(Boolean),
        intro: this.intro.split('\n').map(s => s.trim()).filter(Boolean),
        gameplay: {
          title: this.gameplayTitle,
          paragraphs: this.gameplayParagraphs.split('\n').map(s => s.trim()).filter(Boolean),
          bullets: this.gameplayBullets.split('\n').map(s => s.trim()).filter(Boolean),
        },
        locations,
      });
      this.msg.set('Mundo guardado.');
      this.alerts.success('El mundo del lore quedó guardado.');
      this.formOpen.set(false);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo guardar el mundo.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
  protected async saveCharacter() {
    if (this.viewOnly()) return;
    const id = this.character.id || this.character.name.toLocaleLowerCase('es').replace(/[^a-z0-9]+/g, '-');
    const next = { ...this.character, id, visible: this.character.visible !== false };
    this.cast = { ...this.cast, characters: [...this.cast.characters.filter(item => item.id !== id), next] };
    await this.persistCast();
  }
  protected async saveFaction() {
    if (this.viewOnly()) return;
    this.cast = { ...this.cast, factions: [...this.cast.factions.filter(item => item.name !== this.faction.name), this.faction] };
    await this.persistCast();
  }
  private async persistCast() {
    this.err.set('');
    try {
      await this.site.saveLoreCast(this.cast);
      this.msg.set('Lore guardado.');
      this.alerts.success('El elenco y los grupos quedaron guardados.');
      this.formOpen.set(false);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo guardar el lore.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
}

@Component({
  selector: 'app-admin-site',
  imports: [FormsModule, DataTable],
  template: `
    <section class="stack">
      <h2 class="section-title">Configuración del sitio</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!formOpen()) {
        <app-data-table [columns]="columns" [rows]="rows()" (view)="open(true)" (edit)="open(false)" (remove)="open(false)" />
      } @else {
        <form class="card card__body stack" (ngSubmit)="save()">
          <div class="field"><label for="sy">Año activo de premios</label><input id="sy" type="number" name="sy" [(ngModel)]="year" [readonly]="viewOnly()"></div>
          <div class="field"><label for="sb">Etiqueta de portada</label><input id="sb" name="sb" [(ngModel)]="badge" [readonly]="viewOnly()"></div>
          <div class="field"><label for="st">Lema</label><input id="st" name="st" [(ngModel)]="tagline" [readonly]="viewOnly()"></div>
          <div class="field"><label for="si">Título de intro</label><input id="si" name="si" [(ngModel)]="introTitle" [readonly]="viewOnly()"></div>
          <label class="check"><input type="checkbox" name="sban" [(ngModel)]="bannerOn" [disabled]="viewOnly()"> Mostrar aviso</label>
          <div class="field"><label for="sbt">Texto del aviso</label><input id="sbt" name="sbt" [(ngModel)]="bannerText" [readonly]="viewOnly()"></div>
          @if (!viewOnly()) { <button class="btn btn--yellow" type="submit">Guardar sitio</button> }
          <button class="btn" type="button" (click)="formOpen.set(false)">Volver a la tabla</button>
        </form>
      }
    </section>
  `,
  styles: `.check { display: flex; gap: .8rem; align-items: center; min-height: 4.4rem; font-weight: 700; }`,
})
export class AdminSitePage {
  private readonly site = inject(SITE);
  private config: SiteConfig = DEFAULT_SITE;
  protected year = DEFAULT_SITE.activeAwardsYear;
  protected badge = DEFAULT_SITE.home.badge;
  protected tagline = DEFAULT_SITE.home.tagline;
  protected introTitle = DEFAULT_SITE.home.introTitle;
  protected bannerOn = false;
  protected bannerText = '';
  protected readonly formOpen = signal(false);
  protected readonly viewOnly = signal(false);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly columns = [
    { key: 'field', label: 'Campo' },
    { key: 'value', label: 'Valor' },
  ];
  constructor() {
    void this.site.getSiteConfig().then(c => this.apply(c));
  }
  protected rows(): TableRow[] {
    return [
      { id: 'site', cells: { field: 'Año activo', value: String(this.year) }, canDelete: false },
      { id: 'badge', cells: { field: 'Portada', value: this.badge }, canDelete: false },
      { id: 'tagline', cells: { field: 'Lema', value: this.tagline }, canDelete: false },
    ];
  }
  protected open(viewOnly: boolean) {
    this.viewOnly.set(viewOnly);
    this.formOpen.set(true);
  }
  private apply(c: SiteConfig) {
    this.config = c;
    this.year = c.activeAwardsYear;
    this.badge = c.home.badge;
    this.tagline = c.home.tagline;
    this.introTitle = c.home.introTitle;
    this.bannerOn = c.banner.enabled;
    this.bannerText = c.banner.text;
  }
  protected async save() {
    if (this.viewOnly()) return;
    this.err.set('');
    try {
      await this.site.saveSiteConfig({
        ...this.config,
        activeAwardsYear: Number(this.year),
        home: { ...this.config.home, badge: this.badge, tagline: this.tagline, introTitle: this.introTitle },
        banner: { ...this.config.banner, enabled: this.bannerOn, text: this.bannerText },
      });
      this.msg.set('Sitio guardado.');
      this.formOpen.set(false);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo guardar el sitio.'));
    }
  }
}

@Component({
  selector: 'app-admin-forum',
  imports: [FormsModule, DataTable, FilterBar, Pagination],
  template: `
    <section class="stack">
      <h2 class="section-title">Foro</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!formOpen()) {
        @if (identity.user()?.isAdmin) {
          <div class="actions"><button class="btn btn--yellow" type="button" (click)="startBoard()">Crear tablero</button></div>
        }
        <app-filter-bar [query]="query()" [selected]="kind()" [options]="kindOptions" searchId="foro-admin-buscar" filterId="foro-admin-tipo"
                        placeholder="Tablero o reporte" (queryChange)="setQuery($event)" (selectedChange)="setKind($event)" />
        <app-data-table [columns]="columns" [rows]="rows()" (view)="openRow($event, true)" (edit)="openRow($event, false)" (remove)="removeRow($event)" />
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      } @else if (mode() === 'board') {
        <form class="card card__body stack" (ngSubmit)="saveBoard()">
          <h3 class="section-title">{{ editingId() ? 'Editar tablero' : 'Nuevo tablero' }}</h3>
          <div class="field"><label for="bn">Nombre del tablero</label><input id="bn" name="bn" [(ngModel)]="boardName" [readonly]="viewOnly()"></div>
          <div class="field"><label for="bd">Descripción</label><input id="bd" name="bd" [(ngModel)]="boardDesc" [readonly]="viewOnly()"></div>
          @if (!viewOnly() && identity.user()?.isAdmin) { <button class="btn btn--yellow" type="submit">Guardar tablero</button> }
          <button class="btn" type="button" (click)="formOpen.set(false)">Volver a la tabla</button>
        </form>
      } @else {
        <div class="card card__body stack">
          <h3 class="section-title">Reporte</h3>
          <p>{{ reportReason() }}</p>
          @if (!viewOnly()) { <button class="btn btn--yellow" type="button" (click)="resolve()">Marcar visto</button> }
          <button class="btn" type="button" (click)="formOpen.set(false)">Volver a la tabla</button>
        </div>
      }
    </section>
  `,
  styles: `.actions { display: flex; flex-wrap: wrap; gap: .8rem; }`,
})
export class AdminForumPage {
  private readonly alerts = inject(AlertService);
  protected readonly identity = inject(IDENTITY);
  private readonly forum = inject(FORUM);
  protected boardName = '';
  protected boardDesc = '';
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly query = signal('');
  protected readonly kind = signal('all');
  protected readonly page = signal(1);
  protected readonly formOpen = signal(false);
  protected readonly viewOnly = signal(false);
  protected readonly mode = signal<'board' | 'report'>('board');
  protected readonly editingId = signal<string | null>(null);
  protected readonly reportId = signal<string | null>(null);
  protected readonly reportReason = signal('');
  private readonly tick = signal(0);
  protected readonly boards = resource({ params: () => this.tick(), loader: () => this.forum.listBoards() });
  protected readonly reports = resource({ params: () => this.tick(), loader: () => this.forum.listReports() });
  protected readonly kindOptions = [
    { id: 'all', label: 'Todo' },
    { id: 'board', label: 'Tableros' },
    { id: 'report', label: 'Reportes' },
  ];
  protected readonly columns = [
    { key: 'name', label: 'Nombre' },
    { key: 'kind', label: 'Tipo' },
    { key: 'detail', label: 'Detalle' },
  ];
  protected readonly items = computed(() => {
    const boards = (this.boards.value() ?? []).map(board => ({ id: `b:${board.id}`, name: board.name, kind: 'Tablero', detail: board.description, type: 'board' as const }));
    const reports = (this.reports.value() ?? []).map(report => ({ id: `r:${report.id}`, name: report.reason, kind: 'Reporte', detail: report.threadId, type: 'report' as const }));
    return [...boards, ...reports];
  });
  protected readonly filtered = computed(() => this.items().filter(item => {
    return matchesQuery(`${item.name} ${item.detail}`, this.query()) && (this.kind() === 'all' || item.type === this.kind());
  }));
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected rows(): TableRow[] {
    return this.slice().items.map(item => ({
      id: item.id,
      cells: { name: item.name, kind: item.kind, detail: item.detail },
      canEdit: item.type === 'board' ? this.identity.user()?.isAdmin === true : true,
      canDelete: item.type === 'board' ? this.identity.user()?.isAdmin === true : true,
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setKind(value: string) { this.kind.set(value); this.page.set(1); }
  protected startBoard() {
    this.mode.set('board');
    this.viewOnly.set(false);
    this.editingId.set(null);
    this.boardName = '';
    this.boardDesc = '';
    this.formOpen.set(true);
  }
  protected openRow(id: string, viewOnly: boolean) {
    this.viewOnly.set(viewOnly);
    this.formOpen.set(true);
    if (id.startsWith('b:')) {
      const board = (this.boards.value() ?? []).find(item => item.id === id.slice(2));
      this.mode.set('board');
      this.editingId.set(board?.id ?? null);
      this.boardName = board?.name ?? '';
      this.boardDesc = board?.description ?? '';
    } else {
      const report = (this.reports.value() ?? []).find(item => item.id === id.slice(2));
      this.mode.set('report');
      this.reportId.set(report?.id ?? null);
      this.reportReason.set(report?.reason ?? '');
    }
  }
  protected async removeRow(id: string) {
    this.err.set('');
    try {
      if (id.startsWith('b:')) {
        const ok = await this.alerts.confirm({
          title: 'Eliminar tablero',
          message: '¿Eliminar este tablero? Los temas que tenga dejarán de verse en el foro.',
          tone: 'danger',
          confirmLabel: 'Eliminar',
        });
        if (!ok) return;
        await this.forum.deleteBoard(id.slice(2));
        this.msg.set('Tablero eliminado.');
        this.alerts.success('El tablero quedó eliminado.');
      } else {
        await this.forum.resolveReport(id.slice(2));
        this.msg.set('Reporte marcado como visto.');
        this.alerts.success('El reporte quedó marcado como visto.');
      }
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo completar la acción.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
  protected async saveBoard() {
    if (this.viewOnly()) return;
    this.err.set('');
    try {
      const id = this.editingId() || this.boardName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `tablero-${Date.now()}`;
      const current = (this.boards.value() ?? []).find(board => board.id === id);
      const board: ForumBoard = {
        id,
        name: this.boardName.trim(),
        description: this.boardDesc.trim(),
        order: current?.order ?? (this.boards.value()?.length ?? 0) + 1,
        tint: current?.tint ?? '#00BFFF',
      };
      await this.forum.saveBoard(board);
      this.msg.set(this.editingId() ? 'Tablero actualizado.' : 'Tablero creado.');
      this.formOpen.set(false);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo guardar el tablero.'));
    }
  }
  protected async resolve() {
    const id = this.reportId();
    if (!id) return;
    await this.forum.resolveReport(id);
    this.formOpen.set(false);
    this.tick.update(n => n + 1);
  }
}

function blankPoll() {
  return {
    title: '',
    description: '',
    year: DEFAULT_SITE.activeAwardsYear,
    opensAt: '',
    closesAt: '',
    status: 'draft' as PollStatus,
    questions: [] as Poll['questions'],
  };
}

function blankCharacter(): LoreCharacter {
  return { id: '', name: '', bio: '', color: '#00BFFF', image: null, order: 99, visible: true };
}
