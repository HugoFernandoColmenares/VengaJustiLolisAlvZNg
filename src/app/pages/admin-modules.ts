import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountRoster } from '../identity/account-roster';
import { PostForm } from '../editorial/post-form';
import { CategoryForm } from '../awards/category-form';
import { SITE } from '../site/site.port';
import { FORUM } from '../forum/forum.port';
import { IDENTITY } from '../identity/identity.port';
import { errorText } from '../awards/domain';
import { AwardsArchive, ForumBoard, LoreCast, LoreWorld, SiteConfig } from '../core/backend/models';
import { DEFAULT_ARCHIVE_2025, DEFAULT_SITE } from '../site/site-defaults';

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
  imports: [FormsModule, CategoryForm],
  template: `
    <div class="field"><label for="anio">Año</label>
      <input id="anio" type="number" min="2000" max="2100" [ngModel]="year()" (ngModelChange)="year.set(+$event)"></div>
    <app-category-form [year]="year()" />
  `,
})
export class AdminVotesPage {
  private readonly site = inject(SITE);
  protected readonly year = signal(DEFAULT_SITE.activeAwardsYear);
  constructor() {
    void this.site.getSiteConfig().then(c => this.year.set(c.activeAwardsYear));
  }
}

@Component({
  selector: 'app-admin-archive',
  imports: [FormsModule],
  template: `
    <form class="card card__body stack" (ngSubmit)="save()">
      <h2 class="section-title">Archivo {{ year() }}</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      <div class="field"><label for="ay">Año</label><input id="ay" type="number" [ngModel]="year()" (ngModelChange)="load(+$event)" name="ay"></div>
      <div class="field"><label for="at">Título</label><input id="at" name="at" [(ngModel)]="title"></div>
      <p class="hint">Las categorías y opiniones se guardan como JSON del archivo histórico.</p>
      <div class="field"><label for="aj">Contenido</label><textarea id="aj" name="aj" [(ngModel)]="json"></textarea></div>
      <button class="btn btn--yellow" type="submit">Guardar archivo</button>
    </form>
  `,
})
export class AdminArchivePage {
  private readonly site = inject(SITE);
  protected readonly year = signal(2025);
  protected title = DEFAULT_ARCHIVE_2025.title;
  protected json = JSON.stringify({ categories: DEFAULT_ARCHIVE_2025.categories, opinions: DEFAULT_ARCHIVE_2025.opinions }, null, 2);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  constructor() { void this.load(2025); }
  protected async load(year: number) {
    this.year.set(year);
    const archive = await this.site.getAwardsArchive(year);
    this.title = archive?.title ?? `Premios ${year}`;
    this.json = JSON.stringify({ categories: archive?.categories ?? [], opinions: archive?.opinions ?? [] }, null, 2);
  }
  protected async save() {
    this.err.set('');
    try {
      const parsed = JSON.parse(this.json) as Pick<AwardsArchive, 'categories' | 'opinions'>;
      await this.site.saveAwardsArchive({
        year: this.year(), title: this.title, closedAt: Date.now(),
        categories: parsed.categories ?? [], opinions: parsed.opinions ?? [],
      });
      this.msg.set('Archivo guardado.');
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo guardar el archivo.'));
    }
  }
}

@Component({
  selector: 'app-admin-lore',
  imports: [FormsModule],
  template: `
    <form class="card card__body stack" (ngSubmit)="save()">
      <h2 class="section-title">Lore y elenco</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      <div class="field"><label for="lt">Lema</label><input id="lt" name="lt" [(ngModel)]="tagline"></div>
      <div class="field"><label for="ls">Sinopsis (un párrafo por línea)</label><textarea id="ls" name="ls" [(ngModel)]="synopsis"></textarea></div>
      <div class="field"><label for="lc">Elenco JSON</label><textarea id="lc" name="lc" [(ngModel)]="castJson"></textarea></div>
      <button class="btn btn--yellow" type="submit">Guardar lore</button>
    </form>
  `,
})
export class AdminLorePage {
  private readonly site = inject(SITE);
  protected tagline = '';
  protected synopsis = '';
  protected castJson = '';
  private world: LoreWorld | null = null;
  protected readonly msg = signal('');
  protected readonly err = signal('');
  constructor() {
    void Promise.all([this.site.getLoreWorld(), this.site.getLoreCast()]).then(([world, cast]) => {
      this.world = world;
      this.tagline = world.tagline;
      this.synopsis = world.synopsis.join('\n');
      this.castJson = JSON.stringify(cast, null, 2);
    });
  }
  protected async save() {
    this.err.set('');
    try {
      const world = this.world ?? await this.site.getLoreWorld();
      await this.site.saveLoreWorld({ ...world, tagline: this.tagline, synopsis: this.synopsis.split('\n').map(s => s.trim()).filter(Boolean) });
      await this.site.saveLoreCast(JSON.parse(this.castJson) as LoreCast);
      this.msg.set('Lore guardado.');
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo guardar el lore.'));
    }
  }
}

@Component({
  selector: 'app-admin-site',
  imports: [FormsModule],
  template: `
    <form class="card card__body stack" (ngSubmit)="save()">
      <h2 class="section-title">Configuración del sitio</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      <div class="field"><label for="sy">Año activo de premios</label><input id="sy" type="number" name="sy" [(ngModel)]="year"></div>
      <div class="field"><label for="sb">Etiqueta de portada</label><input id="sb" name="sb" [(ngModel)]="badge"></div>
      <div class="field"><label for="st">Lema</label><input id="st" name="st" [(ngModel)]="tagline"></div>
      <div class="field"><label for="si">Título de intro</label><input id="si" name="si" [(ngModel)]="introTitle"></div>
      <label class="check"><input type="checkbox" name="sban" [(ngModel)]="bannerOn"> Mostrar aviso</label>
      <div class="field"><label for="sbt">Texto del aviso</label><input id="sbt" name="sbt" [(ngModel)]="bannerText"></div>
      <button class="btn btn--yellow" type="submit">Guardar sitio</button>
    </form>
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
  protected readonly msg = signal('');
  protected readonly err = signal('');
  constructor() {
    void this.site.getSiteConfig().then(c => {
      this.config = c;
      this.year = c.activeAwardsYear;
      this.badge = c.home.badge;
      this.tagline = c.home.tagline;
      this.introTitle = c.home.introTitle;
      this.bannerOn = c.banner.enabled;
      this.bannerText = c.banner.text;
    });
  }
  protected async save() {
    this.err.set('');
    try {
      await this.site.saveSiteConfig({
        ...this.config,
        activeAwardsYear: Number(this.year),
        home: { ...this.config.home, badge: this.badge, tagline: this.tagline, introTitle: this.introTitle },
        banner: { ...this.config.banner, enabled: this.bannerOn, text: this.bannerText },
      });
      this.msg.set('Sitio guardado.');
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo guardar el sitio.'));
    }
  }
}

@Component({
  selector: 'app-admin-forum',
  imports: [FormsModule],
  template: `
    <section class="stack">
      <h2 class="section-title">Foro</h2>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (identity.user()?.isAdmin) {
        <form class="card card__body" (ngSubmit)="saveBoard()">
          <div class="field"><label for="bn">Nombre del tablero</label><input id="bn" name="bn" [(ngModel)]="boardName"></div>
          <div class="field"><label for="bd">Descripción</label><input id="bd" name="bd" [(ngModel)]="boardDesc"></div>
          <button class="btn btn--yellow" type="submit">Crear tablero</button>
        </form>
      }
      <ul class="rows">
        @for (b of boards.value() ?? []; track b.id) {
          <li class="card card__body"><strong>{{ b.name }}</strong> · {{ b.description }}</li>
        }
      </ul>
      <h3>Reportes</h3>
      <ul class="rows">
        @for (r of reports.value() ?? []; track r.id) {
          <li class="card card__body">{{ r.reason }} <button class="btn" type="button" (click)="resolve(r.id)">Marcar visto</button></li>
        } @empty { <li class="notice">No hay reportes abiertos.</li> }
      </ul>
    </section>
  `,
  styles: `.rows { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1.2rem; }`,
})
export class AdminForumPage {
  protected readonly identity = inject(IDENTITY);
  private readonly forum = inject(FORUM);
  protected boardName = '';
  protected boardDesc = '';
  protected readonly msg = signal('');
  protected readonly err = signal('');
  private readonly tick = signal(0);
  protected readonly boards = resource({ params: () => this.tick(), loader: () => this.forum.listBoards() });
  protected readonly reports = resource({ params: () => this.tick(), loader: () => this.forum.listReports() });
  protected async saveBoard() {
    this.err.set('');
    try {
      const id = this.boardName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `tablero-${Date.now()}`;
      const board: ForumBoard = { id, name: this.boardName.trim(), description: this.boardDesc.trim(), order: (this.boards.value()?.length ?? 0) + 1, tint: '#00BFFF' };
      await this.forum.saveBoard(board);
      this.boardName = '';
      this.boardDesc = '';
      this.msg.set('Tablero creado.');
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo crear el tablero.'));
    }
  }
  protected async resolve(id: string) {
    await this.forum.resolveReport(id);
    this.tick.update(n => n + 1);
  }
}
