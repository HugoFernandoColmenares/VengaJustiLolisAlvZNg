import { Component, inject } from '@angular/core';
import { DemoPersona, IDENTITY } from './identity.port';

/** Los tres botones de prueba. Cada uno dice el nombre y el estado con el que entras. */
@Component({
  selector: 'app-demo-sign-in',
  template: `
    @if (identity.kind === 'local') {
      <button class="btn" type="button" (click)="enter('pending')">Entrar como Kevin (pendiente)</button>
      <button class="btn" type="button" (click)="enter('rejected')">Entrar como Yohane (rechazada)</button>
      <button class="btn" type="button" (click)="enter('member')">Entrar como Ralex (aprobada)</button>
    }
  `,
})
export class DemoSignIn {
  protected readonly identity = inject(IDENTITY);

  protected enter(who: DemoPersona) {
    const sign = this.identity.signInDemo;
    if (!sign) return;
    sign.call(this.identity, who).catch(() => undefined);
  }
}
