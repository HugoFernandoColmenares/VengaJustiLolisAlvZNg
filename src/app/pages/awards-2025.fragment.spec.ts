import { awardFragmentHref } from './awards-2025';

describe('awardFragmentHref', () => {
  it('conserva la ruta del post y no manda el ancla a la portada', () => {
    expect(awardFragmentHref('/posts/premios-2025', 'miembro-del-ano')).toBe('/posts/premios-2025#miembro-del-ano');
    expect(awardFragmentHref('/VengaJustiLolisAlvZNg/posts/premios-2025', 'juego-del-ano'))
      .toBe('/VengaJustiLolisAlvZNg/posts/premios-2025#juego-del-ano');
    expect(awardFragmentHref('/posts/premios-2025/', 'waifu-del-ano')).toBe('/posts/premios-2025#waifu-del-ano');
  });
});
