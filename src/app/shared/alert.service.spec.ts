import { TestBed } from '@angular/core/testing';
import { AlertService } from './alert.service';

describe('AlertService', () => {
  it('guarda avisos por tono y resuelve una confirmación', async () => {
    TestBed.resetTestingModule();
    const alerts = TestBed.inject(AlertService);
    alerts.info('Hay cambios sin guardar.');
    alerts.success('Post publicado.');
    alerts.warning('Revisa el título.');
    alerts.error('No se pudo guardar.');
    alerts.danger('Esta acción borra el post.');
    expect(alerts.toasts().map(item => item.tone)).toEqual(['info', 'success', 'warning', 'error', 'danger']);

    const pending = alerts.confirm({ message: '¿Eliminar el post?', tone: 'danger', confirmLabel: 'Eliminar' });
    expect(alerts.dialog()?.kind).toBe('confirm');
    alerts.accept();
    await expect(pending).resolves.toBe(true);

    const cancelled = alerts.confirm({ message: '¿Salir?' });
    alerts.cancel();
    await expect(cancelled).resolves.toBe(false);
  });

  it('devuelve el texto del prompt o null si se cancela', async () => {
    TestBed.resetTestingModule();
    const alerts = TestBed.inject(AlertService);
    const pending = alerts.prompt({ message: 'Motivo del reporte', value: 'spam' });
    alerts.setDialogValue('fuera de tema');
    alerts.accept();
    await expect(pending).resolves.toBe('fuera de tema');

    const cancelled = alerts.prompt({ message: 'Editar mensaje', value: 'hola' });
    alerts.cancel();
    await expect(cancelled).resolves.toBeNull();
  });
});
