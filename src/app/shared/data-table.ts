import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface TableColumn { key: string; label: string }
export interface TableRow {
  id: string;
  cells: Record<string, string>;
  href?: string | string[];
  canEdit?: boolean;
  canDelete?: boolean;
}

@Component({
  selector: 'app-data-table',
  imports: [RouterLink],
  template: `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            @for (column of columns(); track column.key) { <th scope="col">{{ column.label }}</th> }
            @if (showActions()) { <th scope="col">Acciones</th> }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id) {
            <tr>
              @for (column of columns(); track column.key; let first = $first) {
                <td>
                  @if (first && row.href) { <a [routerLink]="row.href">{{ row.cells[column.key] || '—' }}</a> }
                  @else { {{ row.cells[column.key] || '—' }} }
                </td>
              }
              @if (showActions()) {
                <td class="actions">
                  <button class="btn" type="button" (click)="view.emit(row.id)">Ver</button>
                  @if (row.canEdit !== false) { <button class="btn" type="button" (click)="edit.emit(row.id)">Editar</button> }
                  @if (row.canDelete !== false) { <button class="btn btn--pink" type="button" (click)="remove.emit(row.id)">Eliminar</button> }
                </td>
              }
            </tr>
          } @empty {
            <tr><td [attr.colspan]="columns().length + (showActions() ? 1 : 0)">{{ empty() }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .table-wrap { overflow-x: auto; border: var(--bw) solid #000; background: #fff; box-shadow: var(--sh-sm); }
    table { width: 100%; border-collapse: collapse; min-width: 36rem; }
    th, td { text-align: left; padding: 1rem 1.2rem; border-bottom: 2px solid #000; vertical-align: top; }
    th { font-family: var(--f-display); font-size: 1.8rem; background: var(--c-yellow); }
    .actions { display: flex; flex-wrap: wrap; gap: .6rem; }
    .actions .btn { min-height: 4.4rem; font-size: 1.6rem; padding: .4rem 1rem; }
  `,
})
export class DataTable {
  readonly columns = input.required<TableColumn[]>();
  readonly rows = input.required<TableRow[]>();
  readonly empty = input('No hay elementos.');
  readonly showActions = input(true);
  readonly view = output<string>();
  readonly edit = output<string>();
  readonly remove = output<string>();
}
