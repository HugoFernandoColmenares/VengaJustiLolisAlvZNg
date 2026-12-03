import { Component, inject } from '@angular/core';
import { CategoryForm } from '../awards/category-form';
import { PostForm } from '../editorial/post-form';
import { AccountRoster } from '../identity/account-roster';
import { IDENTITY } from '../identity/identity.port';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-admin',
  imports: [AccountRoster, PostForm, CategoryForm],
  template: `
    <div class="container page stack">
      <h1 class="page-title">Panel admin</h1>
      @if (!identity.user()) {
        <div class="card card__body center"><p>Inicia sesión para continuar.</p>
          <div class="actions">
            <button class="btn btn--pink" type="button" (click)="identity.signIn()">
              {{ identity.kind === 'local' ? 'Entrar como admin de prueba' : 'Iniciar sesión con Google' }}
            </button>
            @if (identity.kind === 'local') {
              <button class="btn" type="button" (click)="enterPending()">Entrar como cuenta pendiente</button>
            }
          </div>
        </div>
      } @else if (!identity.user()?.isAdmin) {
        <p class="notice notice--error">Tu cuenta no es admin.</p>
        <p class="center"><button class="btn" type="button" (click)="identity.signOut()">Cerrar sesión</button></p>
      } @else {
        <app-account-roster />
        <div class="grid grid--2">
          <app-post-form />
          <app-category-form [year]="year" />
        </div>
        <p class="center"><button class="btn" type="button" (click)="identity.signOut()">Cerrar sesión</button></p>
      }
    </div>
  `,
  styles: `
    .center { text-align: center; }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
    .center .actions { justify-content: center; }
  `,
})
export class AdminPage {
  protected readonly identity = inject(IDENTITY);
  protected readonly year = environment.votingYear;
  protected enterPending() { return this.identity.signInPending?.(); }
}
