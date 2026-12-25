import { Component } from '@angular/core';
import { FallbackPanel } from './fallback-panel';

@Component({
  selector: 'app-not-found',
  imports: [FallbackPanel],
  template: `
    <div class="container page">
      <h1 class="page-title">404: te tragó la Grieta</h1>
      <app-fallback-panel kind="missing" title="Esta página no está en este universo"
                          message="Cayó a otra dimensión o nunca existió. Puedes volver al inicio o seguir por los posts."
                          actionLabel="Volver al inicio" actionLink="/" />
    </div>
  `,
})
export class NotFoundPage {}
