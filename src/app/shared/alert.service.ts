import { Injectable, signal } from '@angular/core';

export type AlertTone = 'info' | 'success' | 'warning' | 'error' | 'danger';

export interface AlertToast {
  id: number;
  tone: AlertTone;
  title: string;
  message: string;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  tone?: 'warning' | 'danger';
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface PromptOptions {
  title?: string;
  message: string;
  value?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface AlertDialog {
  kind: 'confirm' | 'prompt';
  tone: AlertTone;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  value: string;
  placeholder: string;
}

const TITLES: Record<AlertTone, string> = {
  info: 'Información',
  success: 'Listo',
  warning: 'Advertencia',
  error: 'Error',
  danger: 'Peligro',
};

@Injectable({ providedIn: 'root' })
export class AlertService {
  readonly toasts = signal<AlertToast[]>([]);
  readonly dialog = signal<AlertDialog | null>(null);
  private nextId = 1;
  private resolveDialog: ((value: boolean | string | null) => void) | null = null;

  info(message: string, title = TITLES.info) { this.push('info', title, message); }
  success(message: string, title = TITLES.success) { this.push('success', title, message); }
  warning(message: string, title = TITLES.warning) { this.push('warning', title, message); }
  error(message: string, title = TITLES.error) { this.push('error', title, message); }
  danger(message: string, title = TITLES.danger) { this.push('danger', title, message); }

  dismiss(id: number) {
    this.toasts.update(items => items.filter(item => item.id !== id));
  }

  confirm(options: ConfirmOptions): Promise<boolean> {
    return this.open({
      kind: 'confirm',
      tone: options.tone ?? 'warning',
      title: options.title ?? (options.tone === 'danger' ? TITLES.danger : TITLES.warning),
      message: options.message,
      confirmLabel: options.confirmLabel ?? 'Confirmar',
      cancelLabel: options.cancelLabel ?? 'Cancelar',
      value: '',
      placeholder: '',
    }).then(result => result === true);
  }

  prompt(options: PromptOptions): Promise<string | null> {
    return this.open({
      kind: 'prompt',
      tone: 'info',
      title: options.title ?? TITLES.info,
      message: options.message,
      confirmLabel: options.confirmLabel ?? 'Guardar',
      cancelLabel: options.cancelLabel ?? 'Cancelar',
      value: options.value ?? '',
      placeholder: options.placeholder ?? '',
    }).then(result => typeof result === 'string' ? result : null);
  }

  setDialogValue(value: string) {
    const current = this.dialog();
    if (current?.kind === 'prompt') this.dialog.set({ ...current, value });
  }

  accept() {
    const current = this.dialog();
    if (!current) return;
    if (current.kind === 'prompt') this.finish(current.value);
    else this.finish(true);
  }

  cancel() {
    const current = this.dialog();
    if (!current) return;
    this.finish(current.kind === 'prompt' ? null : false);
  }

  private push(tone: AlertTone, title: string, message: string) {
    const id = this.nextId++;
    this.toasts.update(items => [...items, { id, tone, title, message }]);
    if (tone === 'info' || tone === 'success') {
      setTimeout(() => this.dismiss(id), 4500);
    }
  }

  private open(dialog: AlertDialog): Promise<boolean | string | null> {
    this.cancel();
    this.dialog.set(dialog);
    return new Promise(resolve => { this.resolveDialog = resolve; });
  }

  private finish(value: boolean | string | null) {
    const resolve = this.resolveDialog;
    this.resolveDialog = null;
    this.dialog.set(null);
    resolve?.(value);
  }
}
