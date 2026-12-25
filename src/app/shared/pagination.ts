import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  template: `
    @if (pages() > 1) {
      <nav class="pager" aria-label="Paginación">
        <button class="btn" type="button" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">Anterior</button>
        <p class="pager__status">Página {{ page() }} de {{ pages() }} · {{ total() }} elementos</p>
        <button class="btn" type="button" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">Siguiente</button>
      </nav>
    } @else if (total() > 0) {
      <p class="pager__status">{{ total() }} elementos</p>
    }
  `,
  styles: `
    .pager { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; justify-content: center; }
    .pager__status { margin: 0; font-family: var(--f-retro); font-size: 1.8rem; }
  `,
})
export class Pagination {
  readonly page = input.required<number>();
  readonly pages = input.required<number>();
  readonly total = input.required<number>();
  readonly pageChange = output<number>();
}
