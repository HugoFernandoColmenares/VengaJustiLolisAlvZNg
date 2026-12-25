import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../core/backend/models';
import { IDENTITY } from './identity.port';

export const staffGuard: CanActivateFn = async () => {
  const identity = inject(IDENTITY);
  const router = inject(Router);
  await identity.whenReady();
  const user = identity.user();
  if (!user) return true;
  return user.isStaff ? true : router.createUrlTree(['/posts']);
};

export const adminGuard: CanActivateFn = staffGuard;

export function roleGuard(roles: UserRole[]): CanActivateFn {
  return async () => {
    const identity = inject(IDENTITY);
    const router = inject(Router);
    await identity.whenReady();
    const user = identity.user();
    if (!user) return router.createUrlTree(['/admin']);
    if (user.isAdmin) return true;
    return roles.includes(user.role) && user.isStaff ? true : router.createUrlTree(['/admin']);
  };
}
