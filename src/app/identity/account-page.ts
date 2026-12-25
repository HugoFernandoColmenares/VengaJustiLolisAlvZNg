import { Component, DestroyRef, effect, inject, resource, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { AccountStatus } from '../core/backend/models';
import { birthdayProblem, firestoreErrorText, formatBirthday, nicknameProblem } from '../awards/domain';
import { applyPageMeta, restorePageMeta } from '../shared/page-meta';
import { DemoSignIn } from './demo-sign-in';
import { IDENTITY } from './identity.port';
import { signInErrorText } from './sign-in-error';
import { FORUM } from '../forum/forum.port';
import { SITE } from '../site/site.port';
import { MedalService } from '../medals/medal.service';
import { MedalRack } from '../shared/medal-rack';

@Component({
  selector: 'app-account-page',
  imports: [DemoSignIn, MedalRack],
  template: `
    <div class="container page stack">
      <h1 class="page-title">Tu cuenta</h1>
      @if (!identity.user()) {
        <section class="card">
          <h2 class="card__head">Entra con Google</h2>
          <div class="card__body stack">
            <p>El grupo usa Google. No hay contraseña: entras y confirmas quién eres. El apodo es el nombre que ven los demás. El correo no se cambia.</p>
            @if (identity.kind === 'local') {
              <p>Modo demo: estas cuentas solo viven en este navegador.</p>
            } @else {
              <p class="speech">¡Identifícate, terrícola!</p>
            }
            @if (signInError()) { <p class="notice notice--error" role="alert">{{ signInError() }}</p> }
            <div class="actions">
              <button class="btn btn--pink" type="button" (click)="enter()" [disabled]="signingIn()">
                @if (identity.kind !== 'local') { <span class="g-mark" aria-hidden="true">G</span> }
                {{ identity.kind === 'local' ? 'Entrar como admin de prueba' : 'Iniciar sesión con Google' }}
              </button>
              <app-demo-sign-in />
            </div>
          </div>
        </section>
      } @else if (identity.user(); as u) {
        <section class="card carnet" aria-labelledby="perfil">
          <h2 id="perfil" class="card__head pink">{{ u.nickname.trim() || 'Sin apodo' }}</h2>
          <div class="card__body">
            @if (u.registrationError) {
              <p class="notice notice--error" role="alert">{{ u.registrationError }}</p>
              <button class="btn" type="button" (click)="retry()">Reintentar registro</button>
            }
            <div class="layout">
              <div class="who">
                @if (u.photoURL && !photoFailed()) {
                  <img [src]="u.photoURL" alt="" width="72" height="72" (error)="photoFailed.set(true)">
                } @else {
                  <span class="letter" aria-hidden="true">{{ initial(u) }}</span>
                }
                <div>
                  <p><span class="badge">{{ statusLabel(u.status) }}</span></p>
                  <p>{{ u.email || 'Sin correo' }}</p>
                  <p>{{ formatBirthday(u.birthday) }}</p>
                  <app-medal-rack [medals]="medals()" />
                </div>
              </div>
              <form class="fields" (submit)="save($event)">
                @if (!u.nickname.trim()) {
                  <p class="notice">Guarda un apodo para terminar el registro. Sin apodo no se puede votar. La aprobación de un admin sigue siendo aparte.</p>
                }
                @if (notice()) { <p class="notice notice--ok" role="status">{{ notice() }}</p> }
                @if (error()) { <p class="notice notice--error" role="alert">{{ error() }}</p> }
                <div class="field">
                  <label for="apodo">Apodo</label>
                  <input id="apodo" name="nickname" required maxlength="40" autocomplete="nickname" [value]="nickname()"
                         [attr.aria-invalid]="nameError() ? 'true' : null" (input)="nickname.set(text($event))">
                  @if (nameError()) { <span class="hint">{{ nameError() }}</span> }
                </div>
                <div class="field">
                  <label for="cumple">Cumpleaños <span class="hint">opcional</span></label>
                  <input id="cumple" name="birthday" type="date" [value]="birthday()"
                         [attr.aria-invalid]="dateError() ? 'true' : null" (input)="birthday.set(text($event))">
                  @if (dateError()) { <span class="hint">{{ dateError() }}</span> }
                </div>
                <div class="field">
                  <label for="grupo">Grupo organizado</label>
                  <select id="grupo" (change)="groupId.set(text($event))">
                    <option value="" [selected]="!groupId()">Sin grupo</option>
                    @for (group of groups(); track group.id) {
                      <option [value]="group.id" [selected]="group.id === groupId()">{{ group.name }}</option>
                    }
                  </select>
                </div>
                <div class="field field--wide">
                  <label for="firma">Firma del foro <span class="hint">opcional, hasta 200 caracteres</span></label>
                  <textarea id="firma" maxlength="200" [value]="signature()" (input)="signature.set(text($event))"></textarea>
                </div>
                <div class="actions field--wide">
                  <button class="btn btn--yellow" type="submit" [disabled]="busy() || !nickname().trim()">Guardar</button>
                  <button class="btn" type="button" (click)="identity.signOut()">Cerrar sesión</button>
                </div>
              </form>
            </div>
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .actions { display: flex; flex-wrap: wrap; gap: 1rem; }
    @media (max-width: 599px) { .actions { flex-direction: column; align-items: stretch; } }
    .speech { font-family: var(--f-body); font-size: 1.7rem; background: var(--c-yellow); border: var(--bw) solid #000; box-shadow: var(--sh-sm); padding: .6rem 1.2rem; margin: 0; display: inline-block; }
    .g-mark { display: inline-grid; place-items: center; width: 2.4rem; height: 2.4rem; border: 2px solid #000; background: #fff; font-family: var(--f-display); font-size: 1.8rem; line-height: 1; }
    .layout { display: grid; gap: 1.6rem; }
    @media (min-width: 768px) { .layout { grid-template-columns: minmax(18rem, 24rem) 1fr; align-items: start; } }
    .who { display: flex; gap: 1.2rem; align-items: start; flex-wrap: wrap; }
    .who p { margin: 0 0 .4rem; overflow-wrap: anywhere; }
    .who img, .letter { width: 7.2rem; height: 7.2rem; border: var(--bw) solid #000; object-fit: cover; flex: 0 0 auto; }
    .letter { display: grid; place-items: center; background: var(--c-yellow); font-family: var(--f-display); font-size: 3.2rem; }
    .fields { display: grid; gap: 1rem; margin: 0; }
    @media (min-width: 768px) { .fields { grid-template-columns: 1fr 1fr; } .field--wide { grid-column: 1 / -1; } }
    .carnet { max-width: 96rem; margin: 0 auto; }
  `,
})
export class AccountPage {
  protected readonly identity = inject(IDENTITY);
  private readonly forum = inject(FORUM);
  private readonly site = inject(SITE);
  private readonly medalsApi = inject(MedalService);
  protected readonly nickname = signal('');
  protected readonly birthday = signal('');
  protected readonly signature = signal('');
  protected readonly groupId = signal('');
  protected readonly notice = signal('');
  protected readonly error = signal('');
  protected readonly signInError = signal('');
  protected readonly busy = signal(false);
  protected readonly signingIn = signal(false);
  protected readonly photoFailed = signal(false);
  protected readonly formatBirthday = formatBirthday;
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private seen = '';
  private readonly cast = resource({ loader: () => this.site.getLoreCast() });

  constructor() {
    applyPageMeta(this.title, this.meta, {
      title: 'Tu cuenta — VengaJustiLolis',
      description: 'Tu apodo, tu correo y el estado de tu cuenta en VengaJustiLolis.',
      path: '/cuenta',
    });
    inject(DestroyRef).onDestroy(() => restorePageMeta(this.title, this.meta));
    effect(() => {
      const u = this.identity.user();
      const key = u ? `${u.uid}:${u.nickname}:${u.birthday ?? ''}` : '';
      if (key === this.seen) return;
      this.seen = key;
      this.photoFailed.set(false);
      const google = (u?.displayName ?? '').slice(0, 40);
      this.nickname.set(u?.nickname.trim() ? u.nickname : google);
      this.birthday.set(u?.birthday ?? '');
      if (u) {
        void this.forum.getPublicProfile(u.uid).then(profile => {
          this.signature.set(profile?.signature ?? '');
          this.groupId.set(profile?.groupId ?? '');
        }).catch(() => undefined);
      }
    });
  }

  protected groups() {
    return (this.cast.value()?.factions ?? []).map(faction => ({
      id: faction.name.toLocaleLowerCase('es').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      name: faction.name,
    }));
  }
  protected medals() {
    const user = this.identity.user();
    if (!user) return [];
    const group = this.groups().find(item => item.id === this.groupId());
    return this.medalsApi.medalsFor({ role: user.role, groupId: this.groupId() || null, groupName: group?.name ?? null });
  }
  protected text(event: Event) {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }
  protected initial(user: { nickname: string; displayName: string }) {
    const source = user.nickname.trim() || user.displayName;
    return source.slice(0, 1).toUpperCase();
  }
  protected statusLabel(status: AccountStatus) {
    if (status === 'approved') return 'Aprobada';
    if (status === 'rejected') return 'Rechazada';
    return 'Pendiente';
  }
  protected nameError() { return this.nickname().trim() ? nicknameProblem(this.nickname()) : null; }
  protected dateError() { return birthdayProblem(this.birthday() || null); }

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
  protected retry() {
    this.identity.retryRegistration().catch((error: unknown) => this.error.set(firestoreErrorText(error, 'No se pudo reintentar el registro.')));
  }

  protected async save(event: Event) {
    event.preventDefault();
    this.notice.set('');
    this.error.set('');
    const name = nicknameProblem(this.nickname());
    if (name) {
      this.error.set(name);
      return;
    }
    const date = birthdayProblem(this.birthday() || null);
    if (date) {
      this.error.set(date);
      return;
    }
    this.busy.set(true);
    try {
      await this.identity.updateProfile({ nickname: this.nickname(), birthday: this.birthday() || null });
      const u = this.identity.user();
      if (u && (u.isAdmin || u.status === 'approved')) {
        await this.forum.savePublicProfile({
          signature: this.signature(),
          birthdayMD: this.birthday() ? this.birthday().slice(5) : null,
          groupId: this.groupId() || null,
        }).catch(() => undefined);
      }
      this.notice.set('Cambios guardados.');
    } catch (error: unknown) {
      this.error.set(firestoreErrorText(error, 'No se pudo guardar la cuenta.'));
    } finally {
      this.busy.set(false);
    }
  }
}
