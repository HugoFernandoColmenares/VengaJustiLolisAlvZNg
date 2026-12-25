import { ErrorHandler, Injectable, inject } from '@angular/core';
import { errorText } from '../awards/domain';
import { AlertService } from '../shared/alert.service';

@Injectable()
export class AppErrorHandler implements ErrorHandler {
  private readonly alerts = inject(AlertService);

  handleError(error: unknown) {
    console.error(error);
    this.alerts.error(errorText(error, 'Ocurrió un error inesperado. Inténtalo otra vez.'));
  }
}
