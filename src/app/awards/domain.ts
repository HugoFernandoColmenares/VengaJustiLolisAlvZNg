import { AppUser, Category, ChoiceMode, Poll, Post, PostTemplate, VoteResult } from '../core/backend/models';

/** Mediodía UTC: el día del calendario se conserva en America/Bogota (UTC−5). */
export function calendarNoonUtc(year: number, monthIndex: number, day: number): number {
  return Date.UTC(year, monthIndex, day, 12);
}

export const voteId = (year: number, categoryId: string, uid: string) => `${year}_${categoryId}_${uid}`;

export const contestPostId = (year: number) => `premios-${year}`;

export function contestYearFromId(id: string): number | null {
  const match = /^premios-(\d{4})$/.exec(id);
  if (!match?.[1]) return null;
  const year = Number(match[1]);
  return year >= 2000 && year <= 2100 ? year : null;
}

export const NICKNAME_LIMIT = 40;
const BIRTHDAY = /^\d{4}-\d{2}-\d{2}$/;

/** Admin o status `approved`. Pendiente y rechazada no votan. */
export function canParticipate(user: AppUser | null | undefined): boolean {
  return !!user && (user.isAdmin || user.status === 'approved');
}

/** El apodo guardado en `/cuenta`. El nombre de Google no cuenta. */
export function hasNickname(user: { nickname?: string } | null | undefined): boolean {
  return !!user && (user.nickname ?? '').trim().length > 0;
}

/** Aprobada (o admin) y con apodo. Sin apodo no se vota, aunque el admin ya haya aceptado la cuenta. */
export function canVote(user: AppUser | null | undefined): boolean {
  return canParticipate(user) && hasNickname(user);
}

export function nicknameProblem(value: string): string | null {
  const name = value.trim();
  if (!name) return 'El apodo es obligatorio.';
  if (name.length > NICKNAME_LIMIT) return `El apodo puede tener hasta ${NICKNAME_LIMIT} caracteres.`;
  return null;
}

export function birthdayProblem(value: string | null): string | null {
  if (value == null || value === '') return null;
  if (!BIRTHDAY.test(value)) return 'La fecha tiene que ser AAAA-MM-DD.';
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return 'Esa fecha no existe.';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return 'Esa fecha no existe.';
  if (year < 1900 || year > 2099) return 'El año tiene que estar entre 1900 y 2099.';
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (date.getTime() >= todayUtc) return 'El cumpleaños no puede ser hoy ni una fecha futura.';
  return null;
}

export function formatBirthday(value: string | null | undefined): string {
  if (!value) return 'Sin fecha';
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, day));
}

export function choiceModeOf(category: Pick<Category, 'choiceMode'>): ChoiceMode {
  if (category.choiceMode === 'multiple' || category.choiceMode === 'text') return category.choiceMode;
  return 'single';
}

export const COMMENT_LIMIT = 500;

export function commentProblem(value: string): string | null {
  const text = value.trim();
  if (!text) return 'Escribe un comentario antes de enviarlo.';
  if (text.length > COMMENT_LIMIT) return `El comentario puede tener hasta ${COMMENT_LIMIT} caracteres.`;
  return null;
}

export function displayNameProblem(value: string): string | null {
  const name = value.trim();
  if (!name) return 'El comentario necesita un nombre o un mote.';
  if (name.length > NICKNAME_LIMIT) return `El nombre público puede tener hasta ${NICKNAME_LIMIT} caracteres.`;
  return null;
}

/** La encuesta está abierta y dentro de su ventana. Sin encuesta, no bloquea. */
export function pollWindowOpen(poll: Pick<Poll, 'status' | 'opensAt' | 'closesAt'> | null | undefined, now = Date.now()): boolean {
  if (!poll) return true;
  if (poll.status !== 'open') return false;
  if (poll.opensAt != null && now < poll.opensAt) return false;
  if (poll.closesAt != null && now >= poll.closesAt) return false;
  return true;
}

/** Pregunta abierta, no archivada, y encuesta dentro de fechas. */
export function categoryIsOpen(category: Category, poll?: Pick<Poll, 'status' | 'opensAt' | 'closesAt'> | null, now = Date.now()): boolean {
  if (!category.open || category.archived) return false;
  return pollWindowOpen(poll, now);
}

export function postTemplateOf(value: unknown): PostTemplate | null {
  return value === 'awards-results' ? 'awards-results' : null;
}

export function contestYearProblem(year: number | null | undefined): string | null {
  if (year == null) return null;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return 'Año de premios inválido.';
  return null;
}

export function voteChoices(vote: { nominee: string; nominees?: string[]; text?: string }): string[] {
  if (vote.text?.trim()) return [vote.text.trim()];
  if (vote.nominees?.length) return vote.nominees;
  return vote.nominee ? [vote.nominee] : [];
}

export function toDatetimeLocal(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '';
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDatetimeLocal(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  const ms = new Date(text).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function cleanBirthday(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return text ? text : null;
}

/** Lo que ven los posts. La boleta sigue sin firmar el voto. */
export function authorLabel(user: { nickname?: string; displayName: string }): string {
  const nick = (user.nickname ?? '').trim();
  return nick || user.displayName;
}

export const slug = (title: string) => title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const NOMINEE_LIMIT = 30;
export const NOMINEE_NAME_LIMIT = 80;
export const POST_TITLE_LIMIT = 140;
export const POST_BODY_LIMIT = 20_000;

/** Mismo prefijo público que la Edge Function. Un punto en el nombre rompe la clave del conteo. */
export const CATEGORY_IMAGE_PREFIX = 'https://ebhxbmtmrayolmlkdsom.supabase.co/storage/v1/object/public/vengajusti/';

const NOMINEE_ILLEGAL = /[./[\]*~]/;

export function fallbackContestPost(id: string, year: number): Post {
  const historical = year === 2025;
  return {
    id,
    title: `Premios VengaJusti ${year}`,
    body: historical
      ? 'Resultados oficiales de los Premios VJL 2025. Un admin puede publicar este post para sumar una presentación.'
      : 'Categorías y nominados de este año. Mientras la votación esté abierta se vota aquí; al cerrarla, quedan los resultados. Un admin puede publicar el texto oficial de este post.',
    authorUid: 'sistema',
    authorName: 'VengaJusti',
    createdAt: calendarNoonUtc(year, 0, 1),
    tags: ['premios'],
    contestYear: year,
    template: historical ? 'awards-results' : null,
  };
}

export function nomineeProblem(names: readonly string[]): string | null {
  if (names.length === 0) return 'Escribe al menos un nominado, uno por línea.';
  if (names.length > NOMINEE_LIMIT) return `Máximo ${NOMINEE_LIMIT} nominados.`;
  const seen = new Set<string>();
  for (const name of names) {
    if (name.length > NOMINEE_NAME_LIMIT) return `Cada nominado puede tener hasta ${NOMINEE_NAME_LIMIT} caracteres.`;
    if (NOMINEE_ILLEGAL.test(name)) return 'Un nominado no puede incluir punto, barra, asterisco, corchetes ni virgulilla.';
    if (seen.has(name)) return `«${name}» está repetido. Cada nominado va una sola vez.`;
    seen.add(name);
  }
  return null;
}

export function categoryImageProblem(image: string | null | undefined): string | null {
  if (image == null || image === '') return null;
  if (!image.startsWith(CATEGORY_IMAGE_PREFIX)) return 'La portada tiene que ser un enlace https del almacenamiento del grupo.';
  return null;
}

export function categoryWriteProblem(input: {
  title: string;
  nominees: readonly string[];
  open: boolean;
  order: number;
  image?: string | null;
  choiceMode?: ChoiceMode;
}): string | null {
  if (!input.title.trim()) return 'La categoría necesita un título.';
  if (typeof input.open !== 'boolean') return 'La votación tiene que estar abierta o cerrada.';
  if (!Number.isInteger(input.order)) return 'El orden tiene que ser un número entero.';
  if (input.choiceMode != null && input.choiceMode !== 'single' && input.choiceMode !== 'multiple' && input.choiceMode !== 'text') {
    return 'El tipo de respuesta tiene que ser selección única, múltiple o texto.';
  }
  if (input.choiceMode === 'text') {
    if (input.nominees.length) return 'Una pregunta de texto no lleva opciones.';
    return categoryImageProblem(input.image);
  }
  return nomineeProblem(input.nominees) ?? categoryImageProblem(input.image);
}

export function firestoreErrorText(error: unknown, fallback: string): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return 'No hay permiso para guardar. Si acabas de entrar, reintenta el registro. Si el problema sigue, las reglas de Firebase pueden estar desactualizadas.';
  }
  if (code === 'unavailable' || code === 'firestore/unavailable') {
    return 'No hay conexión con el servidor. Inténtalo otra vez.';
  }
  return errorText(error, fallback);
}

export function postProblem(input: { title: string; body: string; template?: PostTemplate | null; contestYear?: number | null }): string | null {
  const title = input.title.trim();
  if (!title) return 'El post necesita un título.';
  if (title.length > POST_TITLE_LIMIT) return `El título puede tener hasta ${POST_TITLE_LIMIT} caracteres.`;
  if (!input.body.trim()) return 'El post necesita contenido.';
  if (input.body.length > POST_BODY_LIMIT) return 'El contenido puede tener hasta 20 000 caracteres.';
  if (input.template != null && input.template !== 'awards-results') return 'Esa plantilla no existe.';
  if (input.template === 'awards-results' && contestYearProblem(input.contestYear ?? null)) return contestYearProblem(input.contestYear ?? null);
  if (input.template === 'awards-results' && input.contestYear == null) return 'La plantilla de resultados necesita el año del archivo.';
  return contestYearProblem(input.contestYear ?? null);
}

/** Todos los nominados entran, también con cero votos. Los nombres que solo están en el conteo se suman al final. */
export function tallyFrom(nominees: readonly string[], counts: Readonly<Record<string, number>>): VoteResult[] {
  const names = [...nominees];
  for (const name of Object.keys(counts)) {
    if (!names.includes(name)) names.push(name);
  }
  return names
    .map(name => ({ name, votes: counts[name] ?? 0 }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, 'es'));
}

export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export class AlreadyVotedError extends Error {
  constructor() { super('Ya votaste en esta categoría este año.'); }
}

export class PendingAccountError extends Error {
  constructor() { super('Tu cuenta está pendiente de aprobación.'); }
}

export class MissingNicknameError extends Error {
  constructor() { super('Elige un apodo en Tu cuenta antes de votar.'); }
}
