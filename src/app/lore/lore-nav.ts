import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-lore-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="lore-nav" aria-label="Secciones del lore">
      <a class="btn" routerLink="/lore" routerLinkActive="btn--yellow" [routerLinkActiveOptions]="{ exact: true }">La Grieta</a>
      <a class="btn" routerLink="/lore/elenco" routerLinkActive="btn--yellow">Elenco</a>
      <a class="btn" routerLink="/lore/grupos" routerLinkActive="btn--yellow">Grupos</a>
    </nav>
  `,
  styles: `.lore-nav { display: flex; flex-wrap: wrap; gap: .8rem; justify-content: center; }`,
})
export class LoreNav {}
