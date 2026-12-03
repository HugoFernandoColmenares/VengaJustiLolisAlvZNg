import { vi } from 'vitest';
import { awardFragmentHref, settleAwardFragment } from './awards-2025';

describe('awardFragmentHref', () => {
  it('conserva la ruta del post y no manda el ancla a la portada', () => {
    expect(awardFragmentHref('/posts/premios-2025', 'miembro-del-ano')).toBe('/posts/premios-2025#miembro-del-ano');
    expect(awardFragmentHref('/VengaJustiLolisAlvZNg/posts/premios-2025', 'juego-del-ano'))
      .toBe('/VengaJustiLolisAlvZNg/posts/premios-2025#juego-del-ano');
    expect(awardFragmentHref('/posts/premios-2025/', 'waifu-del-ano')).toBe('/posts/premios-2025#waifu-del-ano');
  });

  it('coloca el ancla con scrollIntoView cuando la sección ya está pintada', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<section id="miembro-del-ano"></section>';
    const el = document.getElementById('miembro-del-ano')!;
    const scroll = vi.fn();
    el.scrollIntoView = scroll;
    settleAwardFragment('miembro-del-ano');
    expect(scroll).toHaveBeenCalled();
    vi.runAllTimers();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });
});
