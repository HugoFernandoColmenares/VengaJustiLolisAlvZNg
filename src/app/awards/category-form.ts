import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Category, ChoiceMode } from '../core/backend/models';
import { httpsImageUrl } from '../media/image-optimize.data';
import { ImageField } from '../media/image-field';
import { DataTable, TableRow } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { matchesQuery, paginate } from '../shared/list-query';
import { Pagination } from '../shared/pagination';
import { AWARDS } from './awards.port';
import { categoryWriteProblem, errorText, fromDatetimeLocal, toDatetimeLocal } from './domain';
import { AlertService } from '../shared/alert.service';

@Component({
  selector: 'app-category-form',
  imports: [FormsModule, ImageField, DataTable, FilterBar, Pagination],
  template: `
    <div class="stack">
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (!formOpen()) {
        <div class="actions">
          <button class="btn btn--yellow" type="button" (click)="startCreate()">Crear pregunta</button>
        </div>
        <app-filter-bar [query]="query()" [selected]="state()" [options]="stateOptions" searchId="preg-buscar" filterId="preg-estado"
                        placeholder="Título de la pregunta" (queryChange)="setQuery($event)" (selectedChange)="setState($event)" />
        <app-data-table [columns]="columns" [rows]="rows()" (view)="open($event, true)" (edit)="open($event, false)" (remove)="removeId($event)" />
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      } @else {
        <form class="card card__body" (ngSubmit)="save()" #cf="ngForm">
          <h2 class="section-title">{{ editing() ? (viewOnly() ? 'Ver pregunta' : 'Editar pregunta') : 'Nueva pregunta ' + year() }}</h2>
          <div class="field"><label for="ct">Título de la pregunta</label><input id="ct" name="ctitle" [(ngModel)]="cat.title" required [readonly]="viewOnly()"></div>
          <div class="field"><label for="cd">Descripción</label><input id="cd" name="cdesc" [(ngModel)]="cat.description" [readonly]="viewOnly()"></div>
          <fieldset class="field" [disabled]="viewOnly()">
            <legend>Tipo de respuesta</legend>
            <label class="check"><input type="radio" name="cmode" value="single" [(ngModel)]="cat.choiceMode"> Selección única</label>
            <label class="check"><input type="radio" name="cmode" value="multiple" [(ngModel)]="cat.choiceMode"> Selección múltiple</label>
            <label class="check"><input type="radio" name="cmode" value="text" [(ngModel)]="cat.choiceMode"> Texto libre</label>
          </fieldset>
          @if (cat.choiceMode !== 'text') {
            <div class="field">
              <label for="cn">Opciones (una por línea)</label>
              <textarea id="cn" name="cnom" [(ngModel)]="cat.nominees" required [readonly]="viewOnly()"></textarea>
              @if (problem(); as why) { <span class="hint notice notice--error" role="status">{{ why }}</span> }
            </div>
          } @else if (problem(); as why) {
            <p class="hint notice notice--error" role="status">{{ why }}</p>
          }
          <div class="field"><label for="cstart">Inicio</label><input id="cstart" type="datetime-local" name="cstart" [(ngModel)]="cat.opensAt" [readonly]="viewOnly()"></div>
          <div class="field"><label for="cend">Fin</label><input id="cend" type="datetime-local" name="cend" [(ngModel)]="cat.closesAt" [readonly]="viewOnly()"></div>
          @if (!viewOnly()) {
            <app-image-field label="Portada de la categoría" folder="categories" [url]="cat.image" (urlChange)="cat.image = $event" (busyChange)="onBusy($event)" />
            @if (cat.choiceMode !== 'text') {
              @for (n of nomineeNames(); track n) {
                <app-image-field [label]="'Foto de ' + n" folder="nominees" [url]="cat.nomineeImages[n] || ''"
                                 (urlChange)="setNomineeImage(n, $event)" (busyChange)="onBusy($event)" />
              }
            }
          }
          <div class="field"><label for="co">Orden</label><input id="co" type="number" name="corder" [(ngModel)]="cat.order" required [readonly]="viewOnly()"></div>
          <label class="check"><input type="checkbox" name="copen" [(ngModel)]="cat.open" [disabled]="viewOnly()"> Votación abierta</label>
          <div class="actions">
            @if (!viewOnly()) {
              <button class="btn btn--yellow" type="submit" [disabled]="cf.invalid || uploads() > 0 || !!problem()">{{ editing() ? 'Guardar cambios' : 'Guardar pregunta' }}</button>
            }
            @if (editing(); as id) {
              <button class="btn" type="button" (click)="toggleId(id)">{{ cat.open ? 'Cerrar votación' : 'Abrir votación' }}</button>
            }
            <button class="btn" type="button" (click)="cancel()">Volver a la tabla</button>
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .hint { display: block; }
    .check { display: flex; align-items: center; gap: .8rem; font-weight: 700; margin: 0 0 .8rem; min-height: 4.4rem; }
    fieldset.field { border: 0; padding: 0; }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
  `,
})
export class CategoryForm {
  readonly year = input.required<number>();
  readonly pollId = input<string | null>(null);
  private readonly awards = inject(AWARDS);
  private readonly alerts = inject(AlertService);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly uploads = signal(0);
  protected readonly editing = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly viewOnly = signal(false);
  protected readonly query = signal('');
  protected readonly state = signal('all');
  protected readonly page = signal(1);
  private readonly tick = signal(0);
  protected cat = blankCategory();
  protected readonly cats = resource({
    params: () => ({ tick: this.tick(), year: this.year(), pollId: this.pollId() }),
    loader: async ({ params }) => {
      const list = await this.awards.listCategories(params.year);
      return params.pollId ? list.filter(item => !item.pollId || item.pollId === params.pollId) : list;
    },
  });
  protected readonly stateOptions = [
    { id: 'all', label: 'Todas' },
    { id: 'open', label: 'Abiertas' },
    { id: 'closed', label: 'Cerradas' },
  ];
  protected readonly columns = [
    { key: 'title', label: 'Pregunta' },
    { key: 'mode', label: 'Tipo' },
    { key: 'state', label: 'Estado' },
    { key: 'order', label: 'Orden' },
  ];
  protected readonly filtered = computed(() => (this.cats.value() ?? []).filter(item => {
    const state = this.state();
    return matchesQuery(`${item.title} ${item.description}`, this.query())
      && (state === 'all' || (state === 'open' && item.open) || (state === 'closed' && !item.open));
  }));
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected rows(): TableRow[] {
    return this.slice().items.map(item => ({
      id: item.id,
      cells: {
        title: item.title,
        mode: item.choiceMode === 'multiple' ? 'Múltiple' : item.choiceMode === 'text' ? 'Texto' : 'Única',
        state: item.open ? 'Abierta' : 'Cerrada',
        order: String(item.order),
      },
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setState(value: string) { this.state.set(value); this.page.set(1); }

  protected nomineeNames(): string[] {
    return this.cat.nominees.split('\n').map(n => n.trim()).filter(Boolean);
  }
  protected problem(): string | null {
    const names = this.cat.choiceMode === 'text' ? [] : this.nomineeNames();
    if (!this.cat.title.trim() && names.length === 0 && this.cat.choiceMode !== 'text') return null;
    const order = this.cat.order;
    if (order == null || !Number.isInteger(Number(order))) return 'El orden tiene que ser un número entero.';
    return categoryWriteProblem({
      title: this.cat.title,
      nominees: names,
      open: this.cat.open,
      order: Number(order),
      image: this.cat.image || null,
      choiceMode: this.cat.choiceMode,
      opensAt: fromDatetimeLocal(this.cat.opensAt),
      closesAt: fromDatetimeLocal(this.cat.closesAt),
    });
  }
  protected setNomineeImage(name: string, url: string) {
    const next = { ...this.cat.nomineeImages };
    if (url) next[name] = url;
    else delete next[name];
    this.cat.nomineeImages = next;
  }
  protected onBusy(active: boolean) { this.uploads.update(n => Math.max(0, n + (active ? 1 : -1))); }

  protected startCreate() {
    this.editing.set(null);
    this.viewOnly.set(false);
    this.cat = blankCategory();
    this.formOpen.set(true);
    this.err.set('');
  }
  protected open(id: string, viewOnly: boolean) {
    const item = (this.cats.value() ?? []).find(category => category.id === id);
    if (item) this.edit(item, viewOnly);
  }
  protected async save() {
    if (this.viewOnly()) return;
    this.err.set('');
    const why = this.problem();
    if (why) {
      this.err.set(why);
      this.alerts.warning(why);
      return;
    }
    if (this.editing()) {
      const ok = await this.alerts.confirm({
        title: 'Guardar pregunta',
        message: `¿Guardar los cambios de «${this.cat.title}»?`,
        tone: 'warning',
        confirmLabel: 'Guardar',
      });
      if (!ok) return;
    }
    const names = this.cat.choiceMode === 'text' ? [] : this.nomineeNames();
    const nomineeImages = names.flatMap(n => {
      const url = httpsImageUrl(this.cat.nomineeImages[n]);
      return url ? [{ name: n, image: url }] : [];
    });
    const image = httpsImageUrl(this.cat.image);
    try {
      await this.awards.saveCategory({
        ...(this.editing() ? { id: this.editing()! } : {}),
        year: this.year(),
        title: this.cat.title.trim(),
        description: this.cat.description.trim(),
        open: this.cat.open,
        order: Number(this.cat.order) || 0,
        nominees: names,
        choiceMode: this.cat.choiceMode,
        opensAt: fromDatetimeLocal(this.cat.opensAt),
        closesAt: fromDatetimeLocal(this.cat.closesAt),
        pollId: this.pollId(),
        ...(image ? { image } : {}),
        ...(nomineeImages.length ? { nomineeImages } : {}),
      });
      this.msg.set(this.editing() ? 'Cambios guardados.' : `Pregunta "${this.cat.title}" guardada.`);
      this.alerts.success(this.editing() ? 'Los cambios de la pregunta quedaron guardados.' : `Pregunta "${this.cat.title}" guardada.`);
      this.cancel();
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo guardar la categoría.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }

  protected edit(item: Category, viewOnly = false) {
    this.err.set('');
    this.msg.set('');
    this.editing.set(item.id);
    this.viewOnly.set(viewOnly);
    this.formOpen.set(true);
    this.cat = {
      title: item.title,
      description: item.description,
      nominees: item.nominees.join('\n'),
      order: item.order,
      image: item.image ?? '',
      open: item.open,
      choiceMode: item.choiceMode === 'multiple' || item.choiceMode === 'text' ? item.choiceMode : 'single',
      opensAt: toDatetimeLocal(item.opensAt),
      closesAt: toDatetimeLocal(item.closesAt),
      nomineeImages: Object.fromEntries((item.nomineeImages ?? []).map(photo => [photo.name, photo.image])),
    };
  }
  protected cancel() {
    this.editing.set(null);
    this.viewOnly.set(false);
    this.formOpen.set(false);
    this.cat = blankCategory();
  }
  protected async removeId(id: string) {
    const item = (this.cats.value() ?? []).find(category => category.id === id);
    if (!item) return;
    const ok = await this.alerts.confirm({
      title: 'Archivar pregunta',
      message: `¿Archivar «${item.title}»? Dejará de aparecer en la votación.`,
      tone: 'danger',
      confirmLabel: 'Archivar',
    });
    if (!ok) return;
    this.err.set('');
    try {
      await this.awards.deleteCategory(item.year, item.id);
      this.msg.set(`Se archivó «${item.title}».`);
      this.alerts.success(`Se archivó «${item.title}».`);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo archivar la categoría.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }
  protected async toggleId(id: string) {
    const item = (this.cats.value() ?? []).find(category => category.id === id);
    if (!item) return;
    this.err.set('');
    try {
      await this.awards.setCategoryOpen(item.year, item.id, !item.open);
      this.cat.open = !item.open;
      this.msg.set(item.open ? `Se cerró "${item.title}".` : `Se abrió "${item.title}".`);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo actualizar la categoría.'));
    }
  }
}

function blankCategory() {
  return {
    title: '', description: '', nominees: '', order: 10, image: '', open: true,
    choiceMode: 'single' as ChoiceMode, opensAt: '', closesAt: '', nomineeImages: {} as Record<string, string>,
  };
}
