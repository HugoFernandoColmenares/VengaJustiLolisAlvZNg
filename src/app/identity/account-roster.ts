import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountStatus, UserAccount, UserRole } from '../core/backend/models';
import { errorText, formatBirthday } from '../awards/domain';
import { DataTable, TableRow } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { matchesQuery, paginate } from '../shared/list-query';
import { Pagination } from '../shared/pagination';
import { IDENTITY } from './identity.port';
import { AlertService } from '../shared/alert.service';

@Component({
  selector: 'app-account-roster',
  imports: [FormsModule, DataTable, FilterBar, Pagination],
  template: `
    <section class="stack" aria-labelledby="usuarios">
      <h2 id="usuarios" class="section-title">Usuarios</h2>
      <p class="hint">Quien entra con Google queda en pendiente. Aprueba, rechaza o cambia el rol. El correo y el cumpleaños solo se ven aquí.</p>
      @if (msg()) { <p class="notice notice--ok" role="status">{{ msg() }}</p> }
      @if (err()) { <p class="notice notice--error" role="alert">{{ err() }}</p> }
      @if (roster.isLoading()) { <p class="notice" role="status">Cargando cuentas…</p> }
      @if (roster.error()) { <p class="notice notice--error" role="alert">No se pudieron cargar las cuentas.</p> }
      @if (!selected()) {
        <app-filter-bar [query]="query()" [selected]="filter()" [options]="tabs" searchId="usuarios-buscar" filterId="usuarios-estado"
                        placeholder="Apodo, correo o nombre" (queryChange)="setQuery($event)" (selectedChange)="setFilter($event)" />
        <app-data-table [columns]="columns" [rows]="rows()" [showActions]="true"
                        (view)="pick($event, true)" (edit)="pick($event, false)" (remove)="reject($event)" />
        <app-pagination [page]="slice().page" [pages]="slice().pages" [total]="slice().total" (pageChange)="page.set($event)" />
      } @else if (selected(); as u) {
        <form class="card card__body stack" (ngSubmit)="saveRole()">
          <h3 class="section-title">{{ viewOnly() ? 'Ver cuenta' : 'Editar cuenta' }}</h3>
          <p><strong>{{ u.nickname.trim() || 'Sin apodo' }}</strong></p>
          <p>{{ u.email || 'Sin correo' }}</p>
          <p>Cumpleaños: {{ formatBirthday(u.birthday) }}</p>
          <p><span class="badge">{{ label(u.status) }}</span></p>
          @if (!viewOnly()) {
            <div class="actions">
              <button class="btn btn--yellow" type="button" [disabled]="u.status === 'approved'" (click)="setStatus(u.uid, 'approved')">Aprobar</button>
              <button class="btn btn--pink" type="button" [disabled]="u.status === 'rejected'" (click)="setStatus(u.uid, 'rejected')">Rechazar</button>
              <button class="btn" type="button" [disabled]="u.status === 'pending'" (click)="setStatus(u.uid, 'pending')">Revocar</button>
            </div>
            <div class="field">
              <label for="rol">Rol</label>
              <select id="rol" name="rol" [(ngModel)]="role" [disabled]="u.uid === identity.user()?.uid">
                <option value="user">Usuario</option>
                <option value="editor">Editor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button class="btn btn--yellow" type="submit" [disabled]="u.uid === identity.user()?.uid">Guardar rol</button>
          }
          <button class="btn" type="button" (click)="selected.set(null)">Volver a la tabla</button>
        </form>
      }
    </section>
  `,
  styles: `
    .hint { display: block; }
    .actions { display: flex; flex-wrap: wrap; gap: .8rem; }
  `,
})
export class AccountRoster {
  protected readonly identity = inject(IDENTITY);
  private readonly alerts = inject(AlertService);
  protected readonly msg = signal('');
  protected readonly err = signal('');
  protected readonly filter = signal<string>('pending');
  protected readonly query = signal('');
  protected readonly page = signal(1);
  protected readonly selected = signal<UserAccount | null>(null);
  protected readonly viewOnly = signal(false);
  protected role: UserRole = 'user';
  protected readonly tabs = [
    { id: 'pending', label: 'Pendientes' },
    { id: 'approved', label: 'Aprobados' },
    { id: 'rejected', label: 'Rechazados' },
    { id: 'all', label: 'Todas' },
  ];
  protected readonly columns = [
    { key: 'name', label: 'Apodo' },
    { key: 'email', label: 'Correo' },
    { key: 'status', label: 'Estado' },
    { key: 'role', label: 'Rol' },
  ];
  protected readonly formatBirthday = formatBirthday;
  private readonly tick = signal(0);
  protected readonly roster = resource({
    params: () => ({ tick: this.tick() }),
    loader: () => this.identity.listUsers(),
  });
  protected readonly filtered = computed(() => {
    const rows = this.roster.value() ?? [];
    const filter = this.filter();
    return rows.filter(user => {
      const haystack = `${user.nickname} ${user.displayName} ${user.email ?? ''}`;
      return matchesQuery(haystack, this.query()) && (filter === 'all' || user.status === filter);
    });
  });
  protected readonly slice = computed(() => paginate(this.filtered(), this.page(), 8));
  protected rows(): TableRow[] {
    return this.slice().items.map(user => ({
      id: user.uid,
      cells: {
        name: user.nickname.trim() || 'Sin apodo',
        email: user.email || 'Sin correo',
        status: this.label(user.status),
        role: user.role,
      },
      canDelete: user.uid !== this.identity.user()?.uid,
    }));
  }
  protected setQuery(value: string) { this.query.set(value); this.page.set(1); }
  protected setFilter(value: string) { this.filter.set(value); this.page.set(1); }
  protected pick(uid: string, viewOnly: boolean) {
    const user = (this.roster.value() ?? []).find(item => item.uid === uid) ?? null;
    this.selected.set(user);
    this.viewOnly.set(viewOnly);
    this.role = user?.role ?? 'user';
  }
  protected async reject(uid: string) {
    const ok = await this.alerts.confirm({
      title: 'Rechazar cuenta',
      message: '¿Rechazar esta cuenta? No podrá votar ni escribir en el foro.',
      tone: 'danger',
      confirmLabel: 'Rechazar',
    });
    if (!ok) return;
    await this.setStatus(uid, 'rejected');
  }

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
      this.alerts.success('El estado de la cuenta quedó actualizado.');
      this.tick.update(n => n + 1);
      this.selected.set(null);
    } catch (error: unknown) {
      const text = errorText(error, 'No se pudo actualizar la cuenta.');
      this.err.set(text);
      this.alerts.error(text);
    }
  }

  protected async saveRole() {
    const user = this.selected();
    if (!user || this.viewOnly()) return;
    this.err.set('');
    try {
      await this.identity.setUserRole(user.uid, this.role);
      this.msg.set('Rol actualizado.');
      this.tick.update(n => n + 1);
      this.selected.set(null);
    } catch (error: unknown) {
      this.err.set(errorText(error, 'No se pudo cambiar el rol.'));
    }
  }
}
