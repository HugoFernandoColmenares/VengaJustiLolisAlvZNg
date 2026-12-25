import { EnvironmentProviders, inject, makeEnvironmentProviders, provideAppInitializer } from '@angular/core';
import { AWARDS } from '../../awards/awards.port';
import { EDITORIAL } from '../../editorial/editorial.port';
import { FORUM } from '../../forum/forum.port';
import { IDENTITY } from '../../identity/identity.port';
import { SITE } from '../../site/site.port';
import { environment } from '../../../environments/environment';
import { BackendHolder } from './backend-holder';
import { LocalBackend } from './local-backend';

/**
 * Si hay apiKey de Firebase, carga el SDK de forma diferida (chunk aparte);
 * si no, usa LocalBackend. Los tres tokens apuntan al mismo objeto.
 */
export function provideBackend(): EnvironmentProviders {
  return makeEnvironmentProviders([
    BackendHolder,
    { provide: IDENTITY, useFactory: () => inject(BackendHolder).backend },
    { provide: AWARDS, useFactory: () => inject(BackendHolder).backend },
    { provide: EDITORIAL, useFactory: () => inject(BackendHolder).backend },
    { provide: SITE, useFactory: () => inject(BackendHolder).backend },
    { provide: FORUM, useFactory: () => inject(BackendHolder).backend },
    provideAppInitializer(async () => {
      const holder = inject(BackendHolder);
      if (environment.firebase.apiKey) {
        try {
          const { FirebaseBackend } = await import('./firebase-backend');
          holder.backend = new FirebaseBackend(environment.firebase);
          return;
        } catch (error: unknown) {
          console.error('Firebase no disponible, usando modo local', error);
        }
      }
      holder.backend = new LocalBackend();
    }),
  ]);
}
