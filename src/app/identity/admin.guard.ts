import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { IDENTITY } from './identity.port';

/** Espera a conocer la sesión. Anónimo se queda en el estado de entrada. Quien no es admin vuelve a posts. */
export const adminGuard: CanActivateFn = async () => {
  const identity = inject(IDENTITY);
  const router = inject(Router);
  await identity.whenReady();
  const user = identity.user();
  if (!user) return true;
  return user.isAdmin ? true : router.createUrlTree(['/posts']);
};
