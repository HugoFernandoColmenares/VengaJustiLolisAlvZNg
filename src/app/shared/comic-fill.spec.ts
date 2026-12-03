import { comicFill, comicHero } from './comic-fill';

describe('comicFill', () => {
  it('lee las tintas del fanzine y no copia hex de la paleta', () => {
    const fill = comicFill(2);
    expect(fill).toContain('var(--ink-3)');
    expect(fill).not.toMatch(/#(?:FFCC00|00BFFF|EC4899|22C55E|CC65FE|FF9F40|4BC0C0)/i);
    expect(comicFill(8)).toContain('var(--ink-3)');
    expect(comicHero(null, 0)).toContain('var(--ink-1)');
    expect(comicHero('img/juego.webp', 1)).toContain("url('img/juego.webp')");
  });
});