import { signInErrorText } from './sign-in-error';

describe('signInErrorText', () => {
  it('explica el cierre y el bloqueo del popup', () => {
    expect(signInErrorText({ code: 'auth/popup-closed-by-user' })).toContain('Cerraste la ventana');
    expect(signInErrorText({ code: 'auth/popup-blocked' })).toContain('bloqueó la ventana');
  });

  it('usa el aviso general para el resto de fallos', () => {
    expect(signInErrorText({ code: 'auth/internal-error' })).toContain('No se pudo abrir el acceso con Google');
    expect(signInErrorText(new Error('red'))).toContain('ventanas emergentes');
  });
});
