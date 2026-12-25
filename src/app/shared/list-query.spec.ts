import { daysUntil, matchesQuery, paginate } from './list-query';

describe('consulta de listas', () => {
  it('filtra sin distinguir mayúsculas', () => {
    expect(matchesQuery('Premios 2026', 'premios')).toBe(true);
    expect(matchesQuery('Premios 2026', 'lore')).toBe(false);
    expect(matchesQuery('Lore', '  ')).toBe(true);
  });

  it('pagina y corrige una página fuera de rango', () => {
    const slice = paginate(['a', 'b', 'c', 'd', 'e'], 9, 2);
    expect(slice.page).toBe(3);
    expect(slice.pages).toBe(3);
    expect(slice.items).toEqual(['e']);
  });

  it('cuenta los días que faltan para el cierre', () => {
    const now = Date.UTC(2026, 11, 25);
    expect(daysUntil(now + 2.2 * 86_400_000, now)).toBe(3);
    expect(daysUntil(now - 1000, now)).toBe(0);
    expect(daysUntil(null, now)).toBeNull();
  });
});
