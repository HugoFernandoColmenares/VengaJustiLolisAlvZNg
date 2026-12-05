import { DEMO_CATEGORIES, DEMO_POSTS, DEMO_VOTES } from '../src/app/core/backend/demo-public.ts';
import { CHARACTERS, LOCATIONS, SYNOPSIS } from '../src/app/lore/lore.data.ts';

const projectId = () => process.env.FIREBASE_PROJECT_ID?.trim() ?? '';
const apiKey = () => process.env.FIREBASE_API_KEY?.trim() ?? '';

export function liveConfigured() {
  return projectId().length > 0 && apiKey().length > 0;
}

function plain(value) {
  return String(value ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function iso(ms) {
  const time = typeof ms === 'number' ? ms : Date.parse(String(ms ?? ''));
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function tally(nominees, counts) {
  const names = [...nominees];
  for (const name of Object.keys(counts)) {
    if (!names.includes(name)) names.push(name);
  }
  return names
    .map(name => ({ name, votes: counts[name] ?? 0 }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, 'es'));
}

function demoCounts(category) {
  const counts = {};
  for (const vote of Object.values(DEMO_VOTES)) {
    if (vote.year === category.year && vote.categoryId === category.id) {
      counts[vote.nominee] = (counts[vote.nominee] ?? 0) + 1;
    }
  }
  return tally(category.nominees, counts);
}

function fieldValue(field) {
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

function decodeDoc(doc) {
  const id = String(doc.name ?? '').split('/').pop() ?? '';
  const data = { id };
  for (const [key, value] of Object.entries(doc.fields ?? {})) data[key] = fieldValue(value);
  return data;
}

async function listCollection(path) {
  if (!liveConfigured()) return [];
  const docs = [];
  let pageToken = '';
  do {
    const url = new URL(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/${path}`);
    url.searchParams.set('key', apiKey());
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`No se pudo leer ${path}.`);
    const body = await response.json();
    docs.push(...(body.documents ?? []).map(decodeDoc));
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return docs;
}

function postSummary(post) {
  return {
    id: post.id,
    title: post.title,
    date: iso(post.createdAt),
    tags: post.tags ?? [],
    contest: post.contestYear != null,
  };
}

export async function listPosts() {
  const posts = liveConfigured() ? await listCollection('posts') : DEMO_POSTS;
  return [...posts].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)).map(postSummary);
}

export async function getPost(id) {
  if (!id) throw new Error('Falta el id del post.');
  if (liveConfigured()) {
    const url = new URL(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/posts/${encodeURIComponent(id)}`);
    url.searchParams.set('key', apiKey());
    const response = await fetch(url);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('No se pudo leer el post.');
    const post = decodeDoc(await response.json());
    return { title: post.title ?? '', body: post.body ?? '', author: post.authorName ?? '', contestYear: post.contestYear ?? null };
  }
  const post = DEMO_POSTS.find(item => item.id === id);
  if (!post) return null;
  return { title: post.title, body: post.body, author: post.authorName, contestYear: post.contestYear ?? null };
}

export function listCharacters() {
  return CHARACTERS.map(character => ({ id: character.id, name: character.name, bio: character.bio }));
}

export function loreSummary() {
  return {
    synopsis: SYNOPSIS.map(plain),
    locations: LOCATIONS.map(location => ({
      id: location.id,
      name: location.name,
      paragraphs: location.paragraphs.map(plain),
      quote: location.quote,
    })),
  };
}

function categoryView(category, counts) {
  const view = {
    year: category.year,
    id: category.id,
    title: category.title,
    open: category.open === true,
    nominees: category.nominees ?? [],
  };
  if (!view.open) view.counts = counts;
  return view;
}

async function liveCounts(category) {
  const tallyId = `${category.year}_${category.id}`;
  const counts = {};
  const legacyUrl = new URL(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/tallies/${encodeURIComponent(tallyId)}`);
  legacyUrl.searchParams.set('key', apiKey());
  const legacy = await fetch(legacyUrl);
  if (legacy.ok) {
    const map = decodeDoc(await legacy.json()).counts;
    if (map && typeof map === 'object') {
      for (const [name, votes] of Object.entries(map)) {
        if (typeof votes === 'number') counts[name] = votes;
      }
    }
  }
  const parts = await listCollection(`tallies/${encodeURIComponent(tallyId)}/counts`).catch(() => []);
  for (const part of parts) {
    if (typeof part.n === 'number') counts[part.id] = (counts[part.id] ?? 0) + part.n;
  }
  return tally(category.nominees ?? [], counts);
}

export async function listAwardCategories(year) {
  const categories = liveConfigured()
    ? (await listCollection('categories')).map(doc => ({
        id: typeof doc.slug === 'string' && doc.slug ? doc.slug : String(doc.id).split('_').slice(1).join('_'),
        year: doc.year,
        title: doc.title,
        open: doc.open === true,
        nominees: Array.isArray(doc.nominees) ? doc.nominees : [],
      }))
    : DEMO_CATEGORIES;
  const picked = categories.filter(category => year == null || category.year === year);
  const views = [];
  for (const category of picked.sort((a, b) => a.year - b.year || (a.order ?? 0) - (b.order ?? 0))) {
    const counts = category.open ? null : (liveConfigured() ? await liveCounts(category) : demoCounts(category));
    views.push(categoryView(category, counts));
  }
  return views;
}

export async function getAccount(token) {
  if (!token?.trim()) throw new Error('Sin token no hay perfil.');
  if (!liveConfigured()) throw new Error('Configura FIREBASE_PROJECT_ID y FIREBASE_API_KEY para leer una cuenta.');
  const lookup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey())}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: token.trim() }),
  });
  if (!lookup.ok) throw new Error('El token no es válido.');
  const uid = (await lookup.json()).users?.[0]?.localId;
  if (!uid) throw new Error('El token no trae una cuenta.');
  const url = new URL(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/users/${encodeURIComponent(uid)}`);
  const response = await fetch(url, { headers: { authorization: `Bearer ${token.trim()}` } });
  if (!response.ok) throw new Error('No se pudo leer esa cuenta.');
  const account = decodeDoc(await response.json());
  return {
    email: typeof account.email === 'string' ? account.email : null,
    nickname: typeof account.nickname === 'string' ? account.nickname : '',
    birthday: typeof account.birthday === 'string' ? account.birthday : null,
    status: account.status === 'approved' || account.status === 'rejected' ? account.status : 'pending',
  };
}
