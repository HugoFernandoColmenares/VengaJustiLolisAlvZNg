const projectId = () => process.env.FIREBASE_PROJECT_ID?.trim() ?? '';
const apiKey = () => process.env.FIREBASE_API_KEY?.trim() ?? '';
const emulatorHost = () => process.env.FIRESTORE_EMULATOR_HOST?.trim() ?? '';

export function liveConfigured() {
  return projectId().length > 0 && apiKey().length > 0;
}

export function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { nullValue: null };
    if (Number.isInteger(value)) return { integerValue: String(value) };
    return { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === 'object') {
    const fields = {};
    for (const [key, nested] of Object.entries(value)) {
      if (nested === undefined) continue;
      fields[key] = encodeValue(nested);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

export function encodeDoc(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data ?? {})) {
    if (value === undefined) continue;
    fields[key] = encodeValue(value);
  }
  return { fields };
}

export function fieldValue(field) {
  if (!field || typeof field !== 'object') return null;
  if ('stringValue' in field) return field.stringValue;
  if ('integerValue' in field) return Number(field.integerValue);
  if ('doubleValue' in field) return field.doubleValue;
  if ('booleanValue' in field) return field.booleanValue;
  if ('nullValue' in field) return null;
  if ('timestampValue' in field) return Date.parse(field.timestampValue);
  if ('arrayValue' in field) return (field.arrayValue.values ?? []).map(fieldValue);
  if ('mapValue' in field) {
    const out = {};
    for (const [key, value] of Object.entries(field.mapValue.fields ?? {})) out[key] = fieldValue(value);
    return out;
  }
  return null;
}

export function decodeDoc(doc) {
  const id = String(doc?.name ?? '').split('/').pop() ?? '';
  const data = { id };
  for (const [key, value] of Object.entries(doc?.fields ?? {})) data[key] = fieldValue(value);
  return data;
}

function documentsBase() {
  const project = projectId();
  const host = emulatorHost();
  if (host) return `http://${host}/v1/projects/${project}/databases/(default)/documents`;
  return `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
}

function withKey(url) {
  if (!emulatorHost() && apiKey()) url.searchParams.set('key', apiKey());
  return url;
}

function authHeaders(token) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

async function readBody(response) {
  const text = await response.text();
  if (!text) return {};
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

export function firestoreStatus(response, body) {
  const status = String(body?.error?.status ?? '');
  return { http: response.status, status, message: String(body?.error?.message ?? '') };
}

export async function getDocument(path, token) {
  const url = withKey(new URL(`${documentsBase()}/${path}`));
  const response = await fetch(url, { headers: authHeaders(token) });
  const body = await readBody(response);
  if (response.status === 404) return { missing: true, status: 404, data: null };
  if (!response.ok) return { missing: false, status: response.status, error: firestoreStatus(response, body), data: null };
  return { missing: false, status: 200, data: decodeDoc(body) };
}

export async function listDocuments(path, token) {
  const docs = [];
  let pageToken = '';
  do {
    const url = withKey(new URL(`${documentsBase()}/${path}`));
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const response = await fetch(url, { headers: authHeaders(token) });
    const body = await readBody(response);
    if (!response.ok) {
      const error = firestoreStatus(response, body);
      const fail = new Error('No se pudo listar.');
      fail.status = error.http;
      fail.firestore = error.status;
      throw fail;
    }
    docs.push(...(body.documents ?? []).map(decodeDoc));
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return docs;
}

export async function patchDocument(path, data, token, options = {}) {
  const url = withKey(new URL(`${documentsBase()}/${path}`));
  if (Array.isArray(options.updateMask)) {
    for (const field of options.updateMask) url.searchParams.append('updateMask.fieldPaths', field);
  }
  if (options.exists === false) url.searchParams.set('currentDocument.exists', 'false');
  if (options.exists === true) url.searchParams.set('currentDocument.exists', 'true');
  const response = await fetch(url, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(encodeDoc(data)),
  });
  const body = await readBody(response);
  return { ok: response.ok, status: response.status, error: response.ok ? null : firestoreStatus(response, body), data: response.ok ? decodeDoc(body) : null };
}

export async function createDocument(collection, data, token, documentId) {
  const url = withKey(new URL(`${documentsBase()}/${collection}`));
  if (documentId) url.searchParams.set('documentId', documentId);
  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(encodeDoc(data)),
  });
  const body = await readBody(response);
  return { ok: response.ok, status: response.status, error: response.ok ? null : firestoreStatus(response, body), data: response.ok ? decodeDoc(body) : null };
}

export async function deleteDocument(path, token) {
  const url = withKey(new URL(`${documentsBase()}/${path}`));
  const response = await fetch(url, { method: 'DELETE', headers: authHeaders(token) });
  const body = await readBody(response);
  return { ok: response.ok || response.status === 404, status: response.status, error: response.ok ? null : firestoreStatus(response, body) };
}
