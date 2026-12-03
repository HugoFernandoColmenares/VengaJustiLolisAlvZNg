import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { errorText } from '../awards/domain';
import { httpsImageUrl } from '../media/image-optimize.data';
import { ImageField } from '../media/image-field';
import { EDITORIAL } from './editorial.port';

@Component({
  selector: 'app-post-form',
  imports: [FormsModule, ImageField],
  template: `
    <form class="card card__body" (ngSubmit)="save()" #pf="ngForm">
      <h2 class="section-title">Nuevo post</h2>
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      <div class="field"><label for="pt">Título</label><input id="pt" name="title" [(ngModel)]="post.title" required maxlength="140"></div>
      <div class="field"><label for="pb">Contenido</label><textarea id="pb" name="body" [(ngModel)]="post.body" required maxlength="20000"></textarea>
        <span class="hint">Texto plano, hasta 20 000 caracteres. Los saltos de línea se respetan.</span></div>
      <div class="field"><label for="pg">Etiquetas</label><input id="pg" name="tags" [(ngModel)]="post.tags" placeholder="lore, premios"></div>
      <div class="field">
        <label for="py">Año de premios (opcional)</label>
        <input id="py" name="pyear" type="number" min="2000" max="2100" [(ngModel)]="post.contestYear" placeholder="2026">
        <span class="hint">Si lo llenas, el post usa el id premios-AÑO, muestra las categorías de ese año y las rutas /votar y /premios/AÑO llegan ahí.</span>
      </div>
      <app-image-field label="Portada del post" folder="posts" [url]="post.image" (urlChange)="post.image = $event" (busyChange)="onBusy($event)" />
      <button class="btn btn--pink" type="submit" [disabled]="pf.invalid || uploads() > 0">Publicar</button>
    </form>
  `,
  styles: `.hint { display: block; }`,
})
export class PostForm {
  private readonly editorial = inject(EDITORIAL);
  private readonly router = inject(Router);
  protected readonly err = signal('');
  protected readonly uploads = signal(0);
  protected post = { title: '', body: '', tags: '', image: '', contestYear: null as number | null };

  protected onBusy(active: boolean) { this.uploads.update(n => Math.max(0, n + (active ? 1 : -1))); }

  protected async save() {
    this.err.set('');
    const image = httpsImageUrl(this.post.image);
    const contestYear = this.post.contestYear ? Number(this.post.contestYear) : null;
    try {
      const id = await this.editorial.createPost({
        title: this.post.title.trim(),
        body: this.post.body.trim(),
        tags: this.post.tags.split(',').map(t => t.trim()).filter(Boolean),
        ...(image ? { image } : {}),
        ...(contestYear ? { contestYear } : {}),
      });
      await this.router.navigate(['/posts', id]);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo publicar.'));
    }
  }
}
