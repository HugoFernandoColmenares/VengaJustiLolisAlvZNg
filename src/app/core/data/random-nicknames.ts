/** Motes cortos para firmar un comentario sin usar el apodo de la cuenta. */
const HEADS = [
  'Loli', 'Onii', 'Gacha', 'Pity', 'Neko', 'Kitsune', 'Tanuki', 'Mochi', 'Dango', 'Senpai',
  'Kohai', 'Waifu', 'Husbando', 'Isekai', 'Grieta', 'Caos', 'Meme', 'Pixel', 'Arcade', 'Combo',
] as const;

const TAILS = [
  'Caótico', 'Perdido', 'Legendario', 'Fantasma', 'Estelar', 'Roto', 'Veloz', 'Dormido',
  'Salvaje', 'Tímido', 'Épico', 'Glitch', 'Nova', 'Omega', 'Zero', 'Prime', 'Lucky', 'Soft',
] as const;

const NICKNAME_LIMIT = 40;

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)] ?? items[0]!;
}

/** Genera un mote aleatorio de hasta 40 caracteres, apto para mostrarse en público. */
export function randomNickname(random: () => number = Math.random): string {
  const mote = `${pick(HEADS, random)} ${pick(TAILS, random)}`.trim();
  return mote.slice(0, NICKNAME_LIMIT);
}

/** Varios motes distintos, útiles si más adelante hace falta una lista. */
export function randomNicknames(count: number, random: () => number = Math.random): string[] {
  const wanted = Math.max(0, Math.min(20, Math.floor(count)));
  const motes = new Set<string>();
  let guard = 0;
  while (motes.size < wanted && guard < wanted * 8) {
    motes.add(randomNickname(random));
    guard += 1;
  }
  return [...motes];
}
