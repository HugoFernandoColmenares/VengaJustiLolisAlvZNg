import { Component, inject, input, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Category } from '../core/backend/models';
import { httpsImageUrl } from '../media/image-optimize.data';
import { ImageField } from '../media/image-field';
import { AWARDS } from './awards.port';
import { categoryWriteProblem, errorText } from './domain';

@Component({
  selector: 'app-category-form',
  imports: [FormsModule, ImageField],
  template: `
    <div class="stack">
      <form class="card card__body" (ngSubmit)="save()" #cf="ngForm">
        <h2 class="section-title">{{ editing() ? 'Editar categoría' : 'Categoría ' + year() }}</h2>
        @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
        @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
        <div class="field"><label for="ct">Título</label><input id="ct" name="ctitle" [(ngModel)]="cat.title" required></div>
        <div class="field"><label for="cd">Descripción</label><input id="cd" name="cdesc" [(ngModel)]="cat.description"></div>
        <div class="field">
          <label for="cn">Nominados (uno por línea)</label>
          <textarea id="cn" name="cnom" [(ngModel)]="cat.nominees" required></textarea>
          @if (problem(); as why) { <span class="hint notice notice--error" role="status">{{ why }}</span> }
        </div>
        <app-image-field label="Portada de la categoría" folder="categories" [url]="cat.image" (urlChange)="cat.image = $event" (busyChange)="onBusy($event)" />
        @for (n of nomineeNames(); track n) {
          <app-image-field [label]="'Foto de ' + n" folder="nominees" [url]="cat.nomineeImages[n] || ''"
                           (urlChange)="setNomineeImage(n, $event)" (busyChange)="onBusy($event)" />
        }
        <div class="field"><label for="co">Orden</label><input id="co" type="number" name="corder" [(ngModel)]="cat.order" required></div>
        <label class="check"><input type="checkbox" name="copen" [(ngModel)]="cat.open"> Votación abierta</label>
        <div class="actions">
          <button class="btn btn--yellow" type="submit" [disabled]="cf.invalid || uploads() > 0 || !!problem()">{{ editing() ? 'Guardar cambios' : 'Guardar categoría' }}</button>
          @if (editing()) { <button class="btn" type="button" (click)="cancel()">Cancelar</button> }
        </div>
      </form>

      <section class="card card__body" aria-labelledby="cats">
        <h2 id="cats" class="section-title">Categorías {{ year() }}</h2>
        <ul class="cat-list">
          @for (c of cats.value() ?? []; track c.id) {
            <li class="cat-row">
              <span><strong>{{ c.title }}</strong> · {{ c.open ? 'Abierta' : 'Cerrada' }}</span>
              <span class="actions">
                <button class="btn" type="button" (click)="edit(c)">Editar</button>
                <button class="btn" type="button" (click)="toggle(c)">{{ c.open ? 'Cerrar votación' : 'Abrir votación' }}</button>
                @if (armed() === c.id) {
                  <button class="btn btn--pink" type="button" (click)="remove(c)">Sí, borrar</button>
                  <button class="btn" type="button" (click)="armed.set(null)">No</button>
                } @else {
                  <button class="btn" type="button" (click)="armed.set(c.id)">Borrar</button>
                }
              </span>
            </li>
          } @empty { <li class="notice">Sin categorías para {{ year() }}.</li> }
        </ul>
      </section>
    </div>
  `,
  styles: `
    .hint { display: block; }
    .check { display: flex; align-items: center; gap: .8rem; font-weight: 700; margin: 0 0 1.6rem; }
    .cat-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1.2rem; }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
    .cat-row { display: flex; flex-wrap: wrap; gap: .8rem 1.2rem; align-items: center; justify-content: space-between; }
  `,
})
export class CategoryForm {
  readonly year = input.required<number>();
  private readonly awards = inject(AWARDS);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly uploads = signal(0);
  protected readonly editing = signal<string | null>(null);
  protected readonly armed = signal<string | null>(null);
  private readonly tick = signal(0);
  protected cat = blankCategory();
  protected readonly cats = resource({
    params: () => ({ tick: this.tick(), year: this.year() }),
    loader: ({ params }) => this.awards.listCategories(params.year),
  });

  protected nomineeNames(): string[] {
    return this.cat.nominees.split('\n').map(n => n.trim()).filter(Boolean);
  }
  protected problem(): string | null {
    const names = this.nomineeNames();
    if (!this.cat.title.trim() && names.length === 0) return null;
    const order = this.cat.order;
    if (order == null || !Number.isInteger(Number(order))) return 'El orden tiene que ser un número entero.';
    return categoryWriteProblem({
      title: this.cat.title,
      nominees: names,
      open: this.cat.open,
      order: Number(order),
      image: this.cat.image || null,
    });
  }
  protected setNomineeImage(name: string, url: string) {
    const next = { ...this.cat.nomineeImages };
    if (url) next[name] = url;
    else delete next[name];
    this.cat.nomineeImages = next;
  }
  protected onBusy(active: boolean) { this.uploads.update(n => Math.max(0, n + (active ? 1 : -1))); }

  protected async save() {
    this.err.set('');
    const why = this.problem();
    if (why) {
      this.err.set(why);
      return;
    }
    const names = this.nomineeNames();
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
        ...(image ? { image } : {}),
        ...(nomineeImages.length ? { nomineeImages } : {}),
      });
      this.msg.set(this.editing() ? 'Cambios guardados.' : `Categoría "${this.cat.title}" guardada.`);
      this.cancel();
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo guardar la categoría.'));
    }
  }

  protected edit(item: Category) {
    this.err.set('');
    this.msg.set('');
    this.armed.set(null);
    this.editing.set(item.id);
    this.cat = {
      title: item.title,
      description: item.description,
      nominees: item.nominees.join('\n'),
      order: item.order,
      image: item.image ?? '',
      open: item.open,
      nomineeImages: Object.fromEntries((item.nomineeImages ?? []).map(photo => [photo.name, photo.image])),
    };
  }
  protected cancel() {
    this.editing.set(null);
    this.cat = blankCategory();
  }
  protected async remove(item: Category) {
    this.err.set('');
    try {
      await this.awards.deleteCategory(item.year, item.id);
      if (this.editing() === item.id) this.cancel();
      this.armed.set(null);
      this.msg.set(`Se borró «${item.title}».`);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo borrar la categoría.'));
    }
  }
  protected async toggle(cat: Category) {
    this.err.set('');
    try {
      await this.awards.setCategoryOpen(cat.year, cat.id, !cat.open);
      this.msg.set(cat.open ? `Se cerró "${cat.title}".` : `Se abrió "${cat.title}".`);
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo actualizar la categoría.'));
    }
  }
}

function blankCategory() {
  return { title: '', description: '', nominees: '', order: 10, image: '', open: true, nomineeImages: {} as Record<string, string> };
}
