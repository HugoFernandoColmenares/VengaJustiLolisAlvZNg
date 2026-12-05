import { Component, inject, resource, signal } from '@angular/core';
import { AccountStatus } from '../core/backend/models';
import { errorText } from '../awards/domain';
import { IDENTITY } from './identity.port';

@Component({
  selector: 'app-account-roster',
  template: `
    <section class="stack" aria-labelledby="usuarios">
      <h2 id="usuarios" class="section-title">Usuarios</h2>
      <p class="hint">Quien entra con Google queda en pendiente. Aprueba, rechaza o revoca. Quien tiene doc en <code>admins</code> se trata como aprobada aunque aquí diga otra cosa.</p>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (roster.isLoading()) { <p class="notice" role="status">Cargando cuentas…</p> }
      @if (roster.error()) { <p class="notice notice--error" role="alert">No se pudieron cargar las cuentas.</p> }
      <ul class="user-list">
        @for (u of roster.value() ?? []; track u.uid) {
          <li class="card card__body user">
            <p><strong>{{ u.nickname.trim() || 'Sin apodo' }}</strong>
              @if (u.uid === identity.user()?.uid) { <span class="badge">Admin</span> }
            </p>
            @if (u.displayName && u.displayName !== u.nickname.trim()) {
              <p class="hint">Google: {{ u.displayName }}</p>
            }
            <p>{{ u.email || 'Sin correo' }}</p>
            <p><span class="badge">{{ label(u.status) }}</span></p>
            <div class="actions">
              <button class="btn btn--yellow" type="button" [disabled]="u.status === 'approved'" (click)="setStatus(u.uid, 'approved')">Aprobar</button>
              <button class="btn btn--pink" type="button" [disabled]="u.status === 'rejected'" (click)="setStatus(u.uid, 'rejected')">Rechazar</button>
              <button class="btn" type="button" [disabled]="u.status === 'pending'" (click)="setStatus(u.uid, 'pending')">Revocar</button>
            </div>
          </li>
        } @empty { @if (!roster.isLoading()) { <li class="notice">Todavía no hay cuentas. Aparecen cuando alguien inicia sesión con Google.</li> } }
      </ul>
    </section>
  `,
  styles: `
    .hint { display: block; }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
    .user-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1.2rem; }
    .user { display: flex; flex-direction: column; gap: .8rem; overflow-wrap: anywhere; }
    .user p { margin: 0; }
  `,
})
export class AccountRoster {
  protected readonly identity = inject(IDENTITY);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  private readonly tick = signal(0);
  protected readonly roster = resource({
    params: () => ({ tick: this.tick() }),
    loader: () => this.identity.listUsers(),
  });

  protected label(status: AccountStatus) {
    if (status === 'approved') return 'Aprobado';
    if (status === 'rejected') return 'Rechazado';
    return 'Pendiente';
  }

  protected async setStatus(uid: string, status: AccountStatus) {
    this.err.set('');
    try {
      await this.identity.setUserStatus(uid, status);
      this.msg.set('Listo. El estado de la cuenta quedó actualizado.');
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo actualizar la cuenta.'));
    }
  }
}
