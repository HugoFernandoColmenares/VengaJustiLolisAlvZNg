import { afterNextRender, Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AlertService } from './alert.service';

@Component({
  selector: 'app-alert-host',
  imports: [FormsModule],
  host: { '(document:keydown.escape)': 'onEscape()' },
  template: `
    <div class="toasts" aria-live="polite">
      @for (toast of alerts.toasts(); track toast.id) {
        <article class="toast" [attr.data-tone]="toast.tone" [attr.role]="toast.tone === 'error' || toast.tone === 'danger' ? 'alert' : 'status'">
          <p class="toast__title">{{ toast.title }}</p>
          <p class="toast__text">{{ toast.message }}</p>
          <button class="btn" type="button" (click)="alerts.dismiss(toast.id)">Cerrar</button>
        </article>
      }
    </div>
    @if (alerts.dialog(); as dialog) {
      <div class="scrim" (click)="alerts.cancel()">
        <div class="modal card" role="alertdialog" aria-modal="true" [attr.aria-labelledby]="'alerta-titulo'" [attr.aria-describedby]="'alerta-texto'"
             [attr.data-tone]="dialog.tone" (click)="$event.stopPropagation()">
          <h2 id="alerta-titulo" class="modal__title">{{ dialog.title }}</h2>
          <p id="alerta-texto">{{ dialog.message }}</p>
          @if (dialog.kind === 'prompt') {
            <div class="field">
              <label for="alerta-campo">Texto</label>
              <textarea id="alerta-campo" name="alerta-campo" [ngModel]="dialog.value" (ngModelChange)="alerts.setDialogValue($event)"
                        [placeholder]="dialog.placeholder"></textarea>
            </div>
          }
          <div class="modal__actions">
            <button class="btn" type="button" (click)="alerts.cancel()">{{ dialog.cancelLabel }}</button>
            <button #confirmBtn class="btn" [class.btn--pink]="dialog.tone === 'danger'" [class.btn--yellow]="dialog.tone !== 'danger'"
                    type="button" (click)="alerts.accept()">{{ dialog.confirmLabel }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .toasts { position: fixed; right: 1.2rem; bottom: 1.2rem; z-index: 2400; display: flex; flex-direction: column; gap: 1rem; width: min(36rem, calc(100vw - 2.4rem)); }
    .toast { background: #fff; border: var(--bw) solid #000; box-shadow: var(--sh); padding: 1.2rem 1.4rem; }
    .toast[data-tone='info'] { background: #E0F2FE; }
    .toast[data-tone='success'] { background: #DCFCE7; }
    .toast[data-tone='warning'] { background: #FEF3C7; }
    .toast[data-tone='error'] { background: #FEE2E2; }
    .toast[data-tone='danger'] { background: #FECACA; }
    .toast__title { font-family: var(--f-display); font-size: 2.2rem; margin: 0 0 .4rem; }
    .toast__text { margin: 0 0 1rem; }
    .scrim { position: fixed; inset: 0; z-index: 2500; background: rgba(17, 24, 39, .55); display: grid; place-items: center; padding: 1.6rem; }
    .modal { width: min(48rem, 100%); padding: 2rem; background: #fff; }
    .modal[data-tone='danger'] { box-shadow: 8px 8px 0 #000; }
    .modal__title { font-size: 3rem; margin-bottom: 1rem; }
    .modal__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .8rem; margin-top: 1.6rem; }
  `,
})
export class AlertHost {
  protected readonly alerts = inject(AlertService);
  private readonly confirmBtn = viewChild<ElementRef<HTMLButtonElement>>('confirmBtn');

  constructor() {
    effect(() => {
      if (!this.alerts.dialog()) return;
      queueMicrotask(() => this.confirmBtn()?.nativeElement.focus());
    });
    afterNextRender(() => undefined);
  }

  protected onEscape() {
    if (this.alerts.dialog()) this.alerts.cancel();
  }
}
