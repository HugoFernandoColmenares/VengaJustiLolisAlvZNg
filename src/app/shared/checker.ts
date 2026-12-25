import { Component, input, output } from '@angular/core';

/** Casilla reutilizable para preguntas y otros formularios. */
@Component({
  selector: 'app-checker',
  template: `
    <label class="checker" [class.checker--on]="checked()" [attr.for]="checkId()">
      <input [id]="checkId()" type="checkbox" [checked]="checked()" [disabled]="disabled()"
             (change)="checkedChange.emit(on($event))">
      <span>{{ label() }}</span>
    </label>
  `,
  styles: `
    .checker { display: flex; align-items: center; gap: 1rem; border: var(--bw) solid #000; padding: 1rem 1.4rem; background: #fff; cursor: pointer; font-weight: 700; min-height: 4.8rem; }
    .checker--on { background: var(--c-yellow); box-shadow: var(--sh-sm); }
    .checker input { width: 2rem; height: 2rem; accent-color: #000; flex: 0 0 auto; }
    .checker:has(input:disabled) { cursor: not-allowed; opacity: .7; }
  `,
})
export class Checker {
  readonly checkId = input('checker');
  readonly label = input.required<string>();
  readonly checked = input(false);
  readonly disabled = input(false);
  readonly checkedChange = output<boolean>();

  protected on(event: Event) {
    return (event.target as HTMLInputElement).checked;
  }
}
