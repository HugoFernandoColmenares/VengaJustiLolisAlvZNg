/** Mensaje visible cuando falla el popup de Google. El código de Firebase no se muestra. */
export function signInErrorText(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Cerraste la ventana de Google antes de terminar. Inténtalo otra vez cuando quieras.';
  }
  if (code === 'auth/popup-blocked') {
    return 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e inténtalo otra vez.';
  }
  return 'No se pudo abrir el acceso con Google. Revisa si tu navegador bloquea ventanas emergentes e inténtalo otra vez.';
}
