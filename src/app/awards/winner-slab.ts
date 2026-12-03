import { Component, input } from '@angular/core';
import { InkStamp } from '../shared/ink-stamp';

/** El bloque amarillo de ganador. Lo usan la boleta cerrada y el archivo de 2025. */
@Component({
  selector: 'app-winner-slab',
  imports: [InkStamp],
  template: `
    <div class="winner">
      <span class="winner__label"><app-ink-stamp /> {{ label() }}</span>
      <span class="winner__name">{{ name() }}</span>
      @if (detail()) { <span>{{ detail() }}</span> }
    </div>
  `,
  styles: `
    .winner { display: flex; flex-direction: column; background: var(--c-yellow); border: var(--bw) solid #000; padding: 1.6rem 2rem; box-shadow: var(--sh-sm); }
    .winner__label { display: flex; align-items: center; gap: .6rem; font-family: var(--f-retro); font-size: 2rem; }
    .winner__name { font-family: var(--f-display); font-size: clamp(2.4rem, 6vw, 4rem); line-height: 1.1; overflow-wrap: anywhere; }
  `,
})
export class WinnerSlab {
  readonly label = input.required<string>();
  readonly name = input.required<string>();
  readonly detail = input<string | null>(null);
}
