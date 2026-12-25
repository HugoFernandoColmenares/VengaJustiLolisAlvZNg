import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type FallbackKind = 'loading' | 'empty' | 'error' | 'missing';

@Component({
  selector: 'app-fallback-panel',
  imports: [RouterLink],
  template: `
    <section class="fallback card" [attr.data-kind]="kind()" [attr.role]="kind() === 'error' || kind() === 'missing' ? 'alert' : 'status'">
      <h2 class="fallback__title">{{ title() }}</h2>
      <p>{{ message() }}</p>
      @if (actionLabel() && actionLink()) {
        <a class="btn btn--yellow" [routerLink]="actionLink()">{{ actionLabel() }}</a>
      }
    </section>
  `,
  styles: `
    .fallback { padding: 2.4rem; text-align: center; }
    .fallback[data-kind='error'], .fallback[data-kind='missing'] { background: #FEE2E2; }
    .fallback[data-kind='empty'] { background: #fff; }
    .fallback[data-kind='loading'] { background: #E0F2FE; }
    .fallback__title { font-size: clamp(2.6rem, 5vw, 3.6rem); margin-bottom: 1rem; }
    .btn { margin-top: 1.2rem; }
  `,
})
export class FallbackPanel {
  readonly kind = input<FallbackKind>('empty');
  readonly title = input('Nada por aquí');
  readonly message = input('No hay contenido para mostrar.');
  readonly actionLabel = input('');
  readonly actionLink = input<string | string[]>('');
}
