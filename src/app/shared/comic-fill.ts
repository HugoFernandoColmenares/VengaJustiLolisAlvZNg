const INKS = ['var(--ink-1)', 'var(--ink-2)', 'var(--ink-3)', 'var(--ink-4)', 'var(--ink-5)', 'var(--ink-6)'];

/** El mismo lenguaje de patrones que las cabeceras de 2025, leído de las tintas del fanzine. */
export function comicFill(index: number): string {
  const c = INKS[index % INKS.length] ?? 'var(--ink-1)';
  const art = [
    `radial-gradient(circle at 80% 50%, ${c} 0 18%, transparent 19%), repeating-radial-gradient(circle at 80% 50%, ${c} 0 6px, #000 6px 9px)`,
    `repeating-linear-gradient(45deg, ${c} 0 20px, #000 20px 23px)`,
    `repeating-conic-gradient(from 0deg at 85% 50%, ${c} 0 10deg, #111 10deg 20deg)`,
    `repeating-radial-gradient(circle at 0 0, ${c} 0 10px, #000 10px 12px)`,
    `repeating-linear-gradient(-45deg, ${c} 0 12px, #fff 12px 14px, ${c} 14px 26px, #000 26px 29px)`,
    `linear-gradient(135deg, ${c} 25%, #000 25% 30%, ${c} 30% 55%, #000 55% 60%, ${c} 60%)`,
  ];
  return art[index % art.length] ?? art[0];
}

/** Cabecera de categoría: el arte del patrón, o la foto, siempre bajo la viñeta oscura. */
export function comicHero(image: string | null, index: number): string {
  const shade = 'linear-gradient(to right, rgba(0,0,0,.85), rgba(0,0,0,.25))';
  if (image) return `${shade}, url('${image}')`;
  return `${shade}, ${comicFill(index)}`;
}
