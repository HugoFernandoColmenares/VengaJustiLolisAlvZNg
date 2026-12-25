import { Component, input, output } from '@angular/core';

export interface FilterOption { id: string; label: string }

@Component({
  selector: 'app-filter-bar',
  template: `
    <div class="filters">
      <div class="field">
        <label [for]="searchId()">{{ searchLabel() }}</label>
        <input [id]="searchId()" type="search" [value]="query()" (input)="queryChange.emit(text($event))" [placeholder]="placeholder()">
      </div>
      @if (options().length) {
        <div class="field">
          <label [for]="filterId()">{{ filterLabel() }}</label>
          <select [id]="filterId()" [value]="selected()" (change)="selectedChange.emit(text($event))">
            @for (option of options(); track option.id) {
              <option [value]="option.id">{{ option.label }}</option>
            }
          </select>
        </div>
      }
    </div>
  `,
  styles: `
    .filters { display: grid; gap: 1.2rem; grid-template-columns: 1fr; }
    @media (min-width: 768px) { .filters { grid-template-columns: 2fr 1fr; align-items: end; } }
    .field { margin: 0; }
  `,
})
export class FilterBar {
  readonly query = input('');
  readonly selected = input('all');
  readonly options = input<FilterOption[]>([]);
  readonly searchLabel = input('Buscar');
  readonly filterLabel = input('Filtrar');
  readonly placeholder = input('Título, autor o etiqueta');
  readonly searchId = input('filtro-buscar');
  readonly filterId = input('filtro-opcion');
  readonly queryChange = output<string>();
  readonly selectedChange = output<string>();

  protected text(event: Event) {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
