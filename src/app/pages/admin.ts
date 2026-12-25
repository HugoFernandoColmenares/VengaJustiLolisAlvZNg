import { Component, inject, signal } from '@angular/core';
import { CategoryForm } from '../awards/category-form';
import { PostForm } from '../editorial/post-form';
import { AccountRoster } from '../identity/account-roster';
import { DemoSignIn } from '../identity/demo-sign-in';
import { IDENTITY } from '../identity/identity.port';
import { signInErrorText } from '../identity/sign-in-error';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-admin',
  imports: [AccountRoster, PostForm, CategoryForm, DemoSignIn],
  template: `
    <div class="container page stack">
      <h1 class="page-title">Panel admin</h1>
      @if (!identity.user()) {
        <div class="card card__body center"><p>Inicia sesión para continuar.</p>
          @if (identity.kind !== 'local') { <p class="speech">¡Identifícate, terrícola!</p> }
          @if (signInError()) { <p class="notice notice--error" role="alert">{{ signInError() }}</p> }
          <div class="actions">
            <button class="btn btn--pink" type="button" (click)="enter()" [disabled]="signingIn()">
              @if (identity.kind !== 'local') { <span class="g-mark" aria-hidden="true">G</span> }
              {{ identity.kind === 'local' ? 'Entrar como admin de prueba' : 'Iniciar sesión con Google' }}
            </button>
            <app-demo-sign-in />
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
    @media (max-width: 520px) { .actions { flex-direction: column; align-items: stretch; } }
    .speech { font-family: var(--f-retro); font-size: 2.2rem; background: var(--c-yellow); border: var(--bw) solid #000; box-shadow: var(--sh-sm); padding: .6rem 1.2rem; margin: 1.2rem auto; display: inline-block; transform: rotate(-1deg); }
    .g-mark { display: inline-grid; place-items: center; width: 2.4rem; height: 2.4rem; border: 2px solid #000; background: #fff; font-family: var(--f-display); font-size: 1.8rem; line-height: 1; }
    .notice { text-align: left; margin: 1.2rem 0; }
  `,
})
export class AdminPage {
  protected readonly identity = inject(IDENTITY);
  protected readonly year = environment.votingYear;
  protected readonly signInError = signal('');
  protected readonly signingIn = signal(false);

  protected async enter() {
    this.signInError.set('');
    this.signingIn.set(true);
    try {
      await this.identity.signIn();
    } catch (error: unknown) {
      this.signInError.set(signInErrorText(error));
    } finally {
      this.signingIn.set(false);
    }
  }
}
