import { Component } from '@angular/core';

/** Un solo sello de tinta. Sustituye el emoji de los títulos del fanzine. */
@Component({
  selector: 'app-ink-stamp',
  template: `
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path fill="currentColor" stroke="#000" stroke-width="3" stroke-linejoin="round"
            d="M32 3 L37 20 L54 10 L45 26 L62 32 L45 38 L54 54 L37 44 L32 61 L27 44 L10 54 L19 38 L2 32 L19 26 L10 10 L27 20 Z" />
    </svg>
  `,
  styles: `
    :host { display: inline-flex; width: 1.15em; height: 1.15em; color: var(--c-pink); flex: 0 0 auto; }
    svg { display: block; width: 100%; height: 100%; }
  `,
})
export class InkStamp {}
