import { readFile, stat } from 'node:fs/promises';
import { CATEGORY_IMAGE_PREFIX } from './app-domain.mjs';
import { assertWritesEnabled, getIdToken, requireAdmin, safeError } from './auth.mjs';
import { listDocuments } from './firestore-rest.mjs';

const UPLOAD_URL = 'https://ebhxbmtmrayolmlkdsom.supabase.co/functions/v1/vengajusti-upload';

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const WARN_BYTES = 1 * 1024 * 1024;
const ALLOWED_FOLDERS = ['posts', 'categories', 'nominees'];
const OBJECT_PATH =
  /^(posts|categories|nominees)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpe?g|png|avif)$/;

function ascii(bytes, start, length) {
  let out = '';
  for (let i = 0; i < length; i++) out += String.fromCharCode(bytes[start + i] ?? 0);
  return out;
}

export function sniffImageMime(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png';
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp';
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === 'ftyp') {
    const brand = ascii(bytes, 8, 4);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  return null;
}

export function validateLocalImage(bytes) {
  if (!bytes || bytes.byteLength === 0) throw Object.assign(new Error('El archivo está vacío.'), { status: 400 });
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw Object.assign(new Error('La imagen supera el límite de 3 MB.'), { status: 413 });
  const mime = sniffImageMime(bytes);
  if (!mime) throw Object.assign(new Error('Formato no permitido. Usa WebP, JPEG, PNG o AVIF.'), { status: 415 });
  return mime;
}

function dryRunDefault(value, fallback) {
  return value === undefined ? fallback : value === true;
}

function resolveObjectPath(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed || trimmed.includes('\\') || trimmed.includes('\0')) return null;
  let path = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    let url;
    try { url = new URL(trimmed); } catch { return null; }
    const prefix = '/storage/v1/object/public/vengajusti/';
    if (url.origin !== 'https://ebhxbmtmrayolmlkdsom.supabase.co' || !url.pathname.startsWith(prefix)) return null;
    try { path = decodeURIComponent(url.pathname.slice(prefix.length)); } catch { return null; }
  }
  if (path.startsWith('/')) path = path.slice(1);
  if (path.includes('..') || path.includes('//') || path.includes('%') || path.includes('?')) return null;
  return OBJECT_PATH.test(path) ? path : null;
}

function publicUrl(path) {
  return `${CATEGORY_IMAGE_PREFIX}${path}`;
}

async function referencedUrls(token) {
  const urls = new Set();
  const posts = await listDocuments('posts', token).catch(() => []);
  const categories = await listDocuments('categories', token).catch(() => []);
  const drafts = await listDocuments('post_drafts', token).catch(() => []);
  for (const post of posts) if (typeof post.image === 'string') urls.add(post.image);
  for (const draft of drafts) if (typeof draft.image === 'string') urls.add(draft.image);
  for (const category of categories) {
    if (typeof category.image === 'string') urls.add(category.image);
    if (Array.isArray(category.nomineeImages)) {
      for (const item of category.nomineeImages) {
        if (item && typeof item.image === 'string') urls.add(item.image);
      }
    }
  }
  return urls;
}

export async function uploadImage(input) {
  try {
    assertWritesEnabled();
    await requireAdmin();
    const dryRun = dryRunDefault(input.dry_run, true);
    const folder = ALLOWED_FOLDERS.includes(input.folder) ? input.folder : 'posts';
    const filePath = String(input.file_path ?? '').trim();
    if (!filePath) throw new Error('Falta la ruta absoluta de la imagen.');
    let info;
    try { info = await stat(filePath); } catch { throw new Error('No se encontró el archivo.'); }
    if (!info.isFile()) throw new Error('No se encontró el archivo.');
    if (info.size > MAX_IMAGE_BYTES) throw Object.assign(new Error('La imagen supera el límite de 3 MB.'), { status: 413 });
    const bytes = new Uint8Array(await readFile(filePath));
    const mime = validateLocalImage(bytes);
    const warnings = [];
    if (bytes.byteLength > WARN_BYTES) {
      warnings.push('La imagen pesa más de 1 MB. El MCP no la reescala: conviene un WebP ya optimizado (máx. 1920×1080).');
    }
    if (dryRun) {
      return { ok: true, dryRun: true, url: null, folder, bytes: bytes.byteLength, mime, warnings };
    }
    const token = await getIdToken();
    const form = new FormData();
    const ext = mime === 'image/jpeg' ? 'jpg' : mime.slice('image/'.length);
    form.append('file', new Blob([bytes], { type: mime }), `upload.${ext}`);
    form.append('folder', folder);
    const response = await fetch(UPLOAD_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: form,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof body.message === 'string' ? body.message : 'No se pudo subir la imagen.');
    if (typeof body.url !== 'string' || !body.url.startsWith(CATEGORY_IMAGE_PREFIX)) {
      throw new Error('La función no devolvió la URL.');
    }
    return { ok: true, dryRun: false, url: body.url, folder, bytes: bytes.byteLength, mime, warnings };
  } catch (error) {
    throw safeError(error, 'No se pudo subir la imagen.');
  }
}

export async function deleteImage(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    if (input.confirm !== true) throw new Error('Confirma el borrado con confirm: true.');
    const dryRun = dryRunDefault(input.dry_run, true);
    const path = resolveObjectPath(input.url_or_path);
    if (!path) throw new Error('La ruta no pertenece a este bucket.');
    const url = publicUrl(path);
    const used = await referencedUrls(session.token);
    if (used.has(url) || used.has(path)) {
      throw new Error('Esa imagen todavía está en un post, un borrador o una categoría.');
    }
    if (dryRun) return { ok: true, dryRun: true, path, url };
    const response = await fetch(UPLOAD_URL, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${session.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ path }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok && response.status !== 404) {
      throw new Error(typeof body.message === 'string' ? body.message : 'No se pudo borrar la imagen.');
    }
    return { ok: true, dryRun: false, path, url };
  } catch (error) {
    throw safeError(error, 'No se pudo borrar la imagen.');
  }
}
