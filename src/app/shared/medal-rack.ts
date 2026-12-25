import { Component, input } from '@angular/core';
import { Medal } from '../medals/medal.model';

@Component({
  selector: 'app-medal-rack',
  template: `
    <ul class="rack" aria-label="Medallas">
      @for (medal of medals(); track medal.id) {
        <li class="medal" [attr.data-tone]="medal.tone" [title]="medal.detail">
          <span class="medal__kind">{{ medal.kind === 'rank' ? 'Rango' : medal.kind === 'group' ? 'Grupo' : medal.kind }}</span>
          <strong>{{ medal.label }}</strong>
        </li>
      } @empty {
        <li class="hint">Sin medallas todavía.</li>
      }
    </ul>
  `,
  styles: `
    .rack { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .8rem; }
    .medal { border: var(--bw) solid #000; box-shadow: var(--sh-sm); padding: .4rem .8rem; background: var(--c-yellow); min-width: 8rem; }
    .medal[data-tone='pink'] { background: var(--c-pink); }
    .medal[data-tone='blue'] { background: var(--c-blue); }
    .medal[data-tone='green'] { background: var(--c-green); }
    .medal[data-tone='purple'] { background: var(--c-purple); }
    .medal[data-tone='orange'] { background: var(--c-orange); }
    .medal__kind { display: block; font-family: var(--f-retro); font-size: 1.5rem; }
    .medal strong { font-family: var(--f-display); font-size: 1.8rem; font-weight: 400; }
    .hint { margin: 0; }
  `,
})
export class MedalRack {
  readonly medals = input.required<Medal[]>();
}
