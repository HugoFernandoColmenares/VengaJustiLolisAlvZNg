import { InjectionToken, Signal } from '@angular/core';
import { AccountStatus, AppUser, UserAccount, UserRole } from '../core/backend/models';

/** Las tres cuentas de prueba que no son el admin. El botón fija el estado, no hereda el de la lista. */
export type DemoPersona = 'pending' | 'rejected' | 'member';

/** Sesión, alta y lista de cuentas. La UI de identidad inyecta solo esto. */
export interface IdentityPort {
  readonly kind: 'firebase' | 'local';
  readonly user: Signal<AppUser | null>;
  /** Pasa a true cuando ya se sabe si hay sesión. En demo nace en true. */
  readonly ready: Signal<boolean>;
  whenReady(): Promise<void>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Solo modo demo: entra como Kevin pendiente, Yohane rechazada o Ralex aprobada. */
  signInDemo?(who: DemoPersona): Promise<void>;
  /** Solo modo demo: entra como Kevin, siempre pendiente. */
  signInPending?(): Promise<void>;
  getIdToken(forceRefresh?: boolean): Promise<string>;
  listUsers(): Promise<UserAccount[]>;
  setUserStatus(uid: string, status: AccountStatus): Promise<void>;
  setUserRole(uid: string, role: UserRole): Promise<void>;
  retryRegistration(): Promise<void>;
  /** La persona solo cambia su apodo y su cumpleaños. El correo y el estado no entran aquí. */
  updateProfile(input: { nickname: string; birthday: string | null }): Promise<void>;
}

export const IDENTITY = new InjectionToken<IdentityPort>('IDENTITY');
