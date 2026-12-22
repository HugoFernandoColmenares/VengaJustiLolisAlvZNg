/**
 * Copia de las validaciones de `src/app/awards/domain.ts`.
 * Node no resuelve los imports sin extensión de ese archivo (`../core/backend/models`),
 * así que el conector no puede importarlo aunque use `--experimental-strip-types`.
 * Si cambian los límites o los mensajes en la app, hay que actualizar este archivo.
 */

export const slug = title => title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const contestPostId = year => `premios-${year}`;

export function contestYearFromId(id) {
  const match = /^premios-(\d{4})$/.exec(id);
  if (!match?.[1]) return null;
  const year = Number(match[1]);
  return year >= 2000 && year <= 2100 ? year : null;
}

export const NOMINEE_LIMIT = 30;
export const NOMINEE_NAME_LIMIT = 80;
export const POST_TITLE_LIMIT = 140;
export const POST_BODY_LIMIT = 20_000;
export const CATEGORY_IMAGE_PREFIX = 'https://ebhxbmtmrayolmlkdsom.supabase.co/storage/v1/object/public/vengajusti/';

const NOMINEE_ILLEGAL = /[./[\]*~]/;

export function nomineeProblem(names) {
  if (names.length === 0) return 'Escribe al menos un nominado, uno por línea.';
  if (names.length > NOMINEE_LIMIT) return `Máximo ${NOMINEE_LIMIT} nominados.`;
  const seen = new Set();
  for (const name of names) {
    if (name.length > NOMINEE_NAME_LIMIT) return `Cada nominado puede tener hasta ${NOMINEE_NAME_LIMIT} caracteres.`;
    if (NOMINEE_ILLEGAL.test(name)) return 'Un nominado no puede incluir punto, barra, asterisco, corchetes ni virgulilla.';
    if (seen.has(name)) return `«${name}» está repetido. Cada nominado va una sola vez.`;
    seen.add(name);
  }
  return null;
}

export function categoryImageProblem(image) {
  if (image == null || image === '') return null;
  if (!image.startsWith(CATEGORY_IMAGE_PREFIX)) return 'La portada tiene que ser un enlace https del almacenamiento del grupo.';
  return null;
}

export function categoryWriteProblem(input) {
  if (!input.title.trim()) return 'La categoría necesita un título.';
  if (typeof input.open !== 'boolean') return 'La votación tiene que estar abierta o cerrada.';
  if (!Number.isInteger(input.order)) return 'El orden tiene que ser un número entero.';
  return nomineeProblem(input.nominees) ?? categoryImageProblem(input.image);
}

export function postProblem(input) {
  const title = input.title.trim();
  if (!title) return 'El post necesita un título.';
  if (title.length > POST_TITLE_LIMIT) return `El título puede tener hasta ${POST_TITLE_LIMIT} caracteres.`;
  if (!input.body.trim()) return 'El post necesita contenido.';
  if (input.body.length > POST_BODY_LIMIT) return 'El contenido puede tener hasta 20 000 caracteres.';
  return null;
}
