import { InjectionToken, Signal } from '@angular/core';
import { AccountStatus, AppUser, UserAccount } from '../core/backend/models';

/** Sesión, alta y lista de cuentas. La UI de identidad inyecta solo esto. */
export interface IdentityPort {
  readonly kind: 'firebase' | 'local';
  readonly user: Signal<AppUser | null>;
  /** Pasa a true cuando ya se sabe si hay sesión. En demo nace en true. */
  readonly ready: Signal<boolean>;
  whenReady(): Promise<void>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Solo modo demo: entra como una cuenta pendiente. */
  signInPending?(): Promise<void>;
  getIdToken(forceRefresh?: boolean): Promise<string>;
  listUsers(): Promise<UserAccount[]>;
  setUserStatus(uid: string, status: AccountStatus): Promise<void>;
}

export const IDENTITY = new InjectionToken<IdentityPort>('IDENTITY');
