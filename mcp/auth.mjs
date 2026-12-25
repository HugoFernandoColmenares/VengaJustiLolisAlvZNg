import { liveConfigured, getDocument } from './firestore-rest.mjs';

const apiKey = () => process.env.FIREBASE_API_KEY?.trim() ?? '';
const emulatorHost = () => process.env.FIRESTORE_EMULATOR_HOST?.trim() ?? '';
const refreshToken = () => process.env.MCP_FIREBASE_REFRESH_TOKEN?.trim() ?? '';
const envIdToken = () => process.env.MCP_FIREBASE_ID_TOKEN?.trim() ?? '';

let cache = { token: '', exp: 0, uid: '', email: null, displayName: '' };

export function resetAuthCache() {
  cache = { token: '', exp: 0, uid: '', email: null, displayName: '' };
}

export function tokenConfigured() {
  return refreshToken().length > 0 || envIdToken().length > 0;
}

export function writesEnabled() {
  return process.env.MCP_WRITES_ENABLED === '1' && tokenConfigured();
}

export function assertWritesEnabled() {
  if (process.env.MCP_WRITES_ENABLED !== '1') {
    throw new Error('La escritura por MCP está desactivada (MCP_WRITES_ENABLED).');
  }
  if (!liveConfigured()) throw new Error('Configura FIREBASE_PROJECT_ID y FIREBASE_API_KEY para escribir.');
  if (!tokenConfigured()) {
    throw new Error('No hay sesión de admin. Configura MCP_FIREBASE_REFRESH_TOKEN o MCP_FIREBASE_ID_TOKEN.');
  }
}

function decodeJwtPayload(token) {
  const part = String(token ?? '').split('.')[1];
  if (!part) return null;
  try {
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

function jwtExpiryMs(token) {
  const payload = decodeJwtPayload(token);
  return typeof payload?.exp === 'number' ? payload.exp * 1000 : 0;
}

function redact(text) {
  let out = String(text ?? '');
  for (const secret of [refreshToken(), envIdToken(), cache.token]) {
    if (secret && secret.length > 8) out = out.split(secret).join('[oculto]');
  }
  return out;
}

export function safeError(error, fallback) {
  const message = error instanceof Error && error.message ? error.message : fallback;
  return new Error(redact(message));
}

async function refreshIdToken() {
  const response = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey())}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken())}`,
  });
  if (!response.ok) throw new Error('No hay sesión de admin. Configura MCP_FIREBASE_REFRESH_TOKEN o MCP_FIREBASE_ID_TOKEN.');
  const body = await response.json();
  const token = typeof body.id_token === 'string' ? body.id_token : '';
  if (!token) throw new Error('No hay sesión de admin. Configura MCP_FIREBASE_REFRESH_TOKEN o MCP_FIREBASE_ID_TOKEN.');
  const expiresIn = Number(body.expires_in);
  const ttl = Number.isFinite(expiresIn) ? expiresIn * 1000 : 55 * 60 * 1000;
  cache = { token, exp: Date.now() + ttl, uid: '', email: null, displayName: '' };
  return token;
}

export async function getIdToken() {
  if (cache.token && cache.exp - Date.now() > 5 * 60 * 1000) return cache.token;
  const direct = envIdToken();
  if (direct) {
    const exp = jwtExpiryMs(direct) || Date.now() + 50 * 60 * 1000;
    if (exp - Date.now() <= 60 * 1000) {
      throw new Error('No hay sesión de admin. Configura MCP_FIREBASE_REFRESH_TOKEN o MCP_FIREBASE_ID_TOKEN.');
    }
    cache = { token: direct, exp, uid: '', email: null, displayName: '' };
    return direct;
  }
  if (!refreshToken()) {
    throw new Error('No hay sesión de admin. Configura MCP_FIREBASE_REFRESH_TOKEN o MCP_FIREBASE_ID_TOKEN.');
  }
  return refreshIdToken();
}

async function lookupAccount(token) {
  if (emulatorHost()) {
    if (token === 'owner') {
      const uid = process.env.MCP_TEST_UID?.trim() ?? '';
      if (!uid) throw new Error('El token no trae una cuenta.');
      return { uid, email: null, displayName: 'Admin' };
    }
    const payload = decodeJwtPayload(token);
    const uid = typeof payload?.user_id === 'string' ? payload.user_id : (typeof payload?.sub === 'string' ? payload.sub : '');
    if (!uid) throw new Error('El token no es válido.');
    return {
      uid,
      email: typeof payload.email === 'string' ? payload.email : null,
      displayName: typeof payload.name === 'string' ? payload.name : '',
    };
  }
  const lookup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey())}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: token }),
  });
  if (!lookup.ok) throw new Error('No hay sesión de admin. Configura MCP_FIREBASE_REFRESH_TOKEN o MCP_FIREBASE_ID_TOKEN.');
  const user = (await lookup.json()).users?.[0];
  const uid = user?.localId;
  if (!uid) throw new Error('El token no trae una cuenta.');
  return {
    uid,
    email: typeof user.email === 'string' ? user.email : null,
    displayName: typeof user.displayName === 'string' ? user.displayName : '',
  };
}

export async function resolveSession() {
  const token = await getIdToken();
  if (cache.uid && cache.token === token) {
    return { token, uid: cache.uid, email: cache.email, displayName: cache.displayName };
  }
  const account = await lookupAccount(token);
  cache.uid = account.uid;
  cache.email = account.email;
  cache.displayName = account.displayName;
  cache.token = token;
  return { token, ...account };
}

export async function isAdminUid(uid, token) {
  const result = await getDocument(`admins/${encodeURIComponent(uid)}`, token);
  if (result.status === 200) return true;
  const user = await getDocument(`users/${encodeURIComponent(uid)}`, token);
  if (user.status === 200 && user.data?.status === 'approved' && (user.data?.role === 'admin' || user.data?.role === 'editor')) return true;
  if (result.status === 403 || result.status === 404 || result.missing) return false;
  throw new Error('No se pudo confirmar el permiso de admin.');
}

export async function requireAdmin() {
  const session = await resolveSession();
  const admin = await isAdminUid(session.uid, session.token);
  if (!admin) throw new Error('Tu cuenta no es admin.');
  return session;
}

export async function authorName(session) {
  const profile = await getDocument(`users/${encodeURIComponent(session.uid)}`, session.token);
  const nickname = typeof profile.data?.nickname === 'string' ? profile.data.nickname.trim() : '';
  if (nickname) return nickname;
  const display = typeof profile.data?.displayName === 'string' ? profile.data.displayName.trim() : '';
  if (display) return display;
  if (session.displayName.trim()) return session.displayName.trim();
  return 'VengaJusti';
}

export function mapWriteError(result, kind) {
  const http = result?.status ?? 0;
  const status = result?.error?.status ?? '';
  if (http === 403 || status === 'PERMISSION_DENIED') {
    if (kind === 'draft') return new Error('Faltan las reglas de post_drafts; publícalas antes de subir borradores.');
    return new Error('Tu cuenta no es admin.');
  }
  if (http === 404 || status === 'NOT_FOUND') return new Error('No existe ese documento.');
  if (http === 409 || status === 'ALREADY_EXISTS' || status === 'ABORTED' || status === 'FAILED_PRECONDITION') {
    return new Error('Ese documento ya existe.');
  }
  return new Error('No se pudo escribir.');
}
