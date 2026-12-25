import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountStatus, UserRole } from '../core/backend/models';
import { errorText, formatBirthday } from '../awards/domain';
import { IDENTITY } from './identity.port';

@Component({
  selector: 'app-account-roster',
  imports: [FormsModule],
  template: `
    <section class="stack" aria-labelledby="usuarios">
      <h2 id="usuarios" class="section-title">Usuarios</h2>
      <p class="hint">Quien entra con Google queda en pendiente. Aprueba, rechaza o cambia el rol. El correo y el cumpleaños solo se ven aquí.</p>
      <div class="tabs" role="tablist">
        @for (tab of tabs; track tab.id) {
          <button class="btn" type="button" role="tab" [class.btn--yellow]="filter() === tab.id" (click)="filter.set(tab.id)">{{ tab.label }}</button>
        }
      </div>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (roster.isLoading()) { <p class="notice" role="status">Cargando cuentas…</p> }
      @if (roster.error()) { <p class="notice notice--error" role="alert">No se pudieron cargar las cuentas.</p> }
      <ul class="user-list">
        @for (u of visible(); track u.uid) {
          <li class="card card__body user">
            <p><strong>{{ u.nickname.trim() || 'Sin apodo' }}</strong>
              @if (u.uid === identity.user()?.uid) { <span class="badge">Tú</span> }
              @if (u.role === 'admin') { <span class="badge">Admin</span> }
              @if (u.role === 'editor') { <span class="badge">Editor</span> }
            </p>
            @if (u.displayName && u.displayName !== u.nickname.trim()) {
              <p class="hint">Google: {{ u.displayName }}</p>
            }
            <p>{{ u.email || 'Sin correo' }}</p>
            <p>Cumpleaños: {{ formatBirthday(u.birthday) }}</p>
            <p><span class="badge">{{ label(u.status) }}</span></p>
            <div class="actions">
              <button class="btn btn--yellow" type="button" [disabled]="u.status === 'approved'" (click)="setStatus(u.uid, 'approved')">Aprobar</button>
              <button class="btn btn--pink" type="button" [disabled]="u.status === 'rejected'" (click)="setStatus(u.uid, 'rejected')">Rechazar</button>
              <button class="btn" type="button" [disabled]="u.status === 'pending'" (click)="setStatus(u.uid, 'pending')">Revocar</button>
            </div>
            <div class="field">
              <label [for]="'rol-' + u.uid">Rol</label>
              <select [id]="'rol-' + u.uid" [ngModel]="u.role" (ngModelChange)="setRole(u.uid, $event)" [disabled]="u.uid === identity.user()?.uid">
                <option value="user">Usuario</option>
                <option value="editor">Editor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </li>
        } @empty { @if (!roster.isLoading()) { <li class="notice">No hay cuentas en esta pestaña.</li> } }
      </ul>
    </section>
  `,
  styles: `
    .hint { display: block; }
    .actions, .tabs { display: flex; flex-wrap: wrap; gap: .8rem; }
    .user-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1.2rem; }
    .user { display: flex; flex-direction: column; gap: .8rem; overflow-wrap: anywhere; }
    .user p { margin: 0; }
  `,
})
export class AccountRoster {
  protected readonly identity = inject(IDENTITY);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly filter = signal<AccountStatus | 'all'>('pending');
  protected readonly tabs = [
    { id: 'pending' as const, label: 'Pendientes' },
    { id: 'approved' as const, label: 'Aprobados' },
    { id: 'rejected' as const, label: 'Rechazados' },
    { id: 'all' as const, label: 'Todas' },
  ];
  protected readonly formatBirthday = formatBirthday;
  private readonly tick = signal(0);
  protected readonly roster = resource({
    params: () => ({ tick: this.tick() }),
    loader: () => this.identity.listUsers(),
  });
  protected readonly visible = computed(() => {
    const rows = this.roster.value() ?? [];
    const filter = this.filter();
    return filter === 'all' ? rows : rows.filter(u => u.status === filter);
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

  protected async setRole(uid: string, role: UserRole) {
    this.err.set('');
    try {
      await this.identity.setUserRole(uid, role);
      this.msg.set('Rol actualizado.');
      this.tick.update(n => n + 1);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo cambiar el rol.'));
    }
  }
}
