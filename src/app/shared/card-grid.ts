import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface CardItem {
  id: string;
  title: string;
  meta?: string;
  excerpt?: string;
  badge?: string;
  href: string | string[];
  image?: string | null;
}

@Component({
  selector: 'app-card-grid',
  imports: [RouterLink],
  template: `
    <ul class="grid grid--3 cards">
      @for (item of items(); track item.id; let i = $index) {
        <li class="card" [class.tilt-l]="i % 2 === 0" [class.tilt-r]="i % 2 === 1">
          <a class="card-link" [routerLink]="item.href">
            @if (item.image) { <img [src]="item.image" alt="" loading="lazy" decoding="async"> }
            @if (item.meta) { <span class="meta">{{ item.meta }}</span> }
            @if (item.badge) { <span class="badge">{{ item.badge }}</span> }
            <h2>{{ item.title }}</h2>
            @if (item.excerpt) { <p>{{ item.excerpt }}</p> }
            <span class="more">Abrir →</span>
          </a>
        </li>
      } @empty {
        <li class="notice">{{ empty() }}</li>
      }
    </ul>
  `,
  styles: `
    .cards { list-style: none; padding: 0; margin: 0; }
    .card-link { display: flex; flex-direction: column; gap: .6rem; padding: 1.8rem; color: inherit; text-decoration: none; height: 100%; }
    .card-link img { width: 100%; max-height: 16rem; object-fit: cover; border: var(--bw) solid #000; }
    .card-link h2 { font-size: 2.6rem; }
    .meta { font-family: var(--f-retro); font-size: 1.8rem; color: var(--c-muted); }
    .more { font-family: var(--f-display); font-size: 1.8rem; color: var(--c-pink-ink); }
  `,
})
export class CardGrid {
  readonly items = input.required<CardItem[]>();
  readonly empty = input('No hay elementos.');
}
