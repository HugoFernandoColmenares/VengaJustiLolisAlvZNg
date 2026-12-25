import { Component, input, output } from '@angular/core';

export type ListView = 'cards' | 'table';

@Component({
  selector: 'app-view-toggle',
  template: `
    <div class="toggle" role="group" aria-label="Cambiar vista">
      <button class="btn" type="button" [class.btn--yellow]="view() === 'cards'" [attr.aria-pressed]="view() === 'cards'"
              (click)="viewChange.emit('cards')">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"><path fill="currentColor" d="M1 1h7v7H1zm9 0h7v7h-7zM1 10h7v7H1zm9 0h7v7h-7z"/></svg>
        Tarjetas
      </button>
      <button class="btn" type="button" [class.btn--yellow]="view() === 'table'" [attr.aria-pressed]="view() === 'table'"
              (click)="viewChange.emit('table')">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"><path fill="currentColor" d="M1 2h16v3H1zm0 5h16v3H1zm0 5h16v3H1z"/></svg>
        Tabla
      </button>
    </div>
  `,
  styles: `.toggle { display: flex; flex-wrap: wrap; gap: .8rem; }`,
})
export class ViewToggle {
  readonly view = input.required<ListView>();
  readonly viewChange = output<ListView>();
}
