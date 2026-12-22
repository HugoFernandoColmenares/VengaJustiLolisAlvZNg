import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { slug } from './app-domain.mjs';
import { resetAuthCache } from './auth.mjs';
import { sniffImageMime, uploadImage, validateLocalImage } from './media.mjs';
import { listPosts } from './read.mjs';
import {
  createPostDraft, getWriteStatus, publishPostDraft, saveAwardCategory, updatePostDraft,
} from './write.mjs';
import { encodeDoc, decodeDoc } from './firestore-rest.mjs';

const TOKEN = 'header.payload.signature-admin-token-value';
const IMAGE = 'https://ebhxbmtmrayolmlkdsom.supabase.co/storage/v1/object/public/vengajusti/posts/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp';

function jwt(uid) {
  const payload = Buffer.from(JSON.stringify({
    sub: uid, user_id: uid, name: 'Admin', exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url');
  return `eyJhbGciOiJub25lIn0.${payload}.sig`;
}

function storeDoc(data) {
  return encodeDoc(data);
}

function createMock() {
  const db = {
    admins: { admin1: { name: 'Admin' } },
    users: { admin1: { nickname: 'Feith', displayName: 'Hugo', email: 'admin@example.com', status: 'approved' } },
    posts: {
      'premios-2026': {
        title: 'Premios VengaJusti 2026', body: 'Texto viejo', tags: ['premios'],
        authorUid: 'admin1', authorName: 'Feith', createdAt: 1_700_000_000_000, contestYear: 2026,
      },
    },
    post_drafts: {},
    categories: {},
  };
  const writes = [];

  function collectionOf(path) {
    const [collection, id, ...rest] = path.split('/');
    return { collection, id, rest };
  }

  async function handler(url, init = {}) {
    const href = String(url);
    const method = (init.method ?? 'GET').toUpperCase();
    if (href.includes('accounts:lookup')) {
      return json(200, { users: [{ localId: 'admin1', email: 'admin@example.com', displayName: 'Hugo' }] });
    }
    if (href.includes('securetoken.googleapis.com')) {
      return json(200, { id_token: jwt('admin1'), expires_in: '3600' });
    }
    const parsed = new URL(href, 'https://firestore.googleapis.com');
    const marker = '/documents/';
    const at = parsed.pathname.indexOf(marker);
    if (at < 0) return json(404, { error: { status: 'NOT_FOUND' } });
    const path = decodeURIComponent(parsed.pathname.slice(at + marker.length));
    const { collection, id } = collectionOf(path);
    if (!db[collection]) db[collection] = {};

    if (method === 'GET' && !id) {
      const documents = Object.entries(db[collection]).map(([docId, data]) => ({
        name: `projects/demo/databases/(default)/documents/${collection}/${docId}`,
        ...storeDoc(data),
      }));
      return json(200, { documents });
    }
    if (method === 'GET') {
      if (!db[collection][id]) return json(404, { error: { status: 'NOT_FOUND' } });
      return json(200, {
        name: `projects/demo/databases/(default)/documents/${collection}/${id}`,
        ...storeDoc(db[collection][id]),
      });
    }
    if (method === 'PATCH') {
      writes.push({ method, path, body: init.body });
      const incoming = decodeDoc({ name: path, ...JSON.parse(init.body) });
      delete incoming.id;
      const exists = parsed.searchParams.get('currentDocument.exists');
      if (exists === 'false' && db[collection][id]) return json(409, { error: { status: 'ALREADY_EXISTS' } });
      if (exists === 'true' && !db[collection][id]) return json(404, { error: { status: 'NOT_FOUND' } });
      const mask = parsed.searchParams.getAll('updateMask.fieldPaths');
      if (mask.length && db[collection][id]) {
        const next = { ...db[collection][id] };
        for (const field of mask) {
          if (field in incoming) next[field] = incoming[field];
          else delete next[field];
        }
        db[collection][id] = next;
      } else {
        db[collection][id] = { ...(db[collection][id] ?? {}), ...incoming };
      }
      return json(200, {
        name: `projects/demo/databases/(default)/documents/${collection}/${id}`,
        ...storeDoc(db[collection][id]),
      });
    }
    if (method === 'POST') {
      writes.push({ method, path, body: init.body });
      const incoming = decodeDoc({ name: path, ...JSON.parse(init.body) });
      delete incoming.id;
      const docId = parsed.searchParams.get('documentId') || `auto-${Object.keys(db[collection]).length + 1}`;
      db[collection][docId] = incoming;
      return json(200, {
        name: `projects/demo/databases/(default)/documents/${collection}/${docId}`,
        ...storeDoc(incoming),
      });
    }
    if (method === 'DELETE') {
      writes.push({ method, path });
      delete db[collection][id];
      return json(200, {});
    }
    return json(405, {});
  }

  return { db, writes, handler };
}

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('escritura MCP', () => {
  let mock;
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    mock = createMock();
    globalThis.fetch = mock.handler;
    process.env.FIREBASE_PROJECT_ID = 'demo-vengajusti';
    process.env.FIREBASE_API_KEY = 'test-key';
    process.env.MCP_FIREBASE_ID_TOKEN = jwt('admin1');
    process.env.MCP_WRITES_ENABLED = '1';
    delete process.env.MCP_FIREBASE_REFRESH_TOKEN;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    resetAuthCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetAuthCache();
  });

  it('con el interruptor apagado las escrituras fallan y la lectura sigue', async () => {
    delete process.env.MCP_WRITES_ENABLED;
    await assert.rejects(() => createPostDraft({ title: 'Hola', body: 'Mundo' }), /desactivada/);
    await assert.rejects(() => saveAwardCategory({ year: 2026, title: 'Nueva', nominees: ['Ana'] }), /desactivada/);
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_API_KEY;
    const posts = await listPosts();
    assert.equal(posts.some(post => post.id === 'premios-2026'), true);
  });

  it('rechaza título largo, cuerpo vacío, nominado con punto, duplicados y más de 30', async () => {
    await assert.rejects(() => createPostDraft({ title: 'x'.repeat(141), body: 'Texto' }), /140/);
    await assert.rejects(() => createPostDraft({ title: 'Hola', body: '   ' }), /contenido/);
    await assert.rejects(() => saveAwardCategory({
      year: 2026, title: 'Meme', nominees: ['Dra. Arándanos'], dry_run: true,
    }), /punto/);
    await assert.rejects(() => saveAwardCategory({
      year: 2026, title: 'Meme', nominees: ['Ana', 'Ana'], dry_run: true,
    }), /repetido/);
    await assert.rejects(() => saveAwardCategory({
      year: 2026, title: 'Meme', nominees: Array.from({ length: 31 }, (_, i) => `N${i}`), dry_run: true,
    }), /Máximo 30/);
    await assert.rejects(() => createPostDraft({
      title: 'Hola', body: 'Mundo', image: 'https://cdn.example/a.webp',
    }), /almacenamiento/);
  });

  it('el slug coincide con la app en títulos con tilde', () => {
    const source = readFileSync(new URL('../src/app/awards/domain.ts', import.meta.url), 'utf8');
    assert.equal(source.includes("export const slug = (title: string) => title.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');"), true);
    assert.equal(slug('Miembro del Año'), 'miembro-del-ano');
  });

  it('create_post_draft es idempotente con un draft_id fijo', async () => {
    const first = await createPostDraft({
      title: 'Nueva temporada', body: 'Capítulo 1', draft_id: 'd-nueva-temporada-3f9a1c2e',
    });
    assert.equal(first.ok, true);
    assert.equal(first.dryRun, false);
    const second = await createPostDraft({
      title: 'Nueva temporada', body: 'Capítulo 1', draft_id: 'd-nueva-temporada-3f9a1c2e',
    });
    assert.equal(second.unchanged, true);
    await assert.rejects(() => createPostDraft({
      title: 'Otra', body: 'Distinto', draft_id: 'd-nueva-temporada-3f9a1c2e',
    }), /ya existe/);
  });

  it('publicar exige confirmación, el dry_run no escribe y el post de premios conserva autor', async () => {
    const created = await createPostDraft({
      title: 'Premios VengaJusti 2026', body: 'Texto nuevo', contest_year: 2026, draft_id: 'd-premios-2026-aaaaaaaa',
    });
    await assert.rejects(() => publishPostDraft({ draft_id: created.draftId, dry_run: true }), /confirm/);
    const before = mock.writes.length;
    const preview = await publishPostDraft({
      draft_id: created.draftId, confirm: true, overwrite_existing: true, dry_run: true,
    });
    assert.equal(preview.dryRun, true);
    assert.equal(mock.writes.length, before);
    const published = await publishPostDraft({
      draft_id: created.draftId, confirm: true, overwrite_existing: true, dry_run: false,
    });
    assert.equal(published.postId, 'premios-2026');
    assert.equal(mock.db.posts['premios-2026'].authorUid, 'admin1');
    assert.equal(mock.db.posts['premios-2026'].createdAt, 1_700_000_000_000);
    assert.equal(mock.db.posts['premios-2026'].body, 'Texto nuevo');
  });

  it('una categoría nueva nace cerrada y una existente pide overwrite_existing', async () => {
    const preview = await saveAwardCategory({
      year: 2026, title: 'Miembro del Año', nominees: ['Ana', 'Bob'],
    });
    assert.equal(preview.dryRun, true);
    assert.equal(preview.category.open, false);
    assert.equal(preview.slug, 'miembro-del-ano');
    const saved = await saveAwardCategory({
      year: 2026, title: 'Miembro del Año', nominees: ['Ana', 'Bob'], dry_run: false,
    });
    assert.equal(saved.created, true);
    assert.equal(mock.db.categories['2026_miembro-del-ano'].open, false);
    await assert.rejects(() => saveAwardCategory({
      year: 2026, title: 'Miembro del Año', nominees: ['Ana'], dry_run: false,
    }), /overwrite_existing/);
  });

  it('las imágenes grandes o con magia falsa fallan como 413 y 415', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vjl-mcp-'));
    const big = join(dir, 'big.jpg');
    const fake = join(dir, 'fake.webp');
    await writeFile(big, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(3 * 1024 * 1024)]));
    await writeFile(fake, Buffer.from('not-an-image'));
    await assert.rejects(() => uploadImage({ file_path: big, dry_run: true }), /3 MB/);
    await assert.rejects(() => uploadImage({ file_path: fake, dry_run: true }), /Formato no permitido/);
    try { validateLocalImage(new Uint8Array(3 * 1024 * 1024 + 1)); } catch (error) { assert.equal(error.status, 413); }
    try { validateLocalImage(new Uint8Array([1, 2, 3, 4])); } catch (error) { assert.equal(error.status, 415); }
    assert.equal(sniffImageMime(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])), 'image/jpeg');
  });

  it('los tokens no aparecen en salidas ni errores', async () => {
    process.env.MCP_FIREBASE_ID_TOKEN = TOKEN;
    resetAuthCache();
    const status = await getWriteStatus();
    const dumped = JSON.stringify(status);
    assert.equal(dumped.includes(TOKEN), false);
    try {
      await updatePostDraft({ draft_id: 'd-no-existe-aaaaaaaa', title: 'X' });
    } catch (error) {
      assert.equal(String(error.message).includes(TOKEN), false);
    }
  });
});
