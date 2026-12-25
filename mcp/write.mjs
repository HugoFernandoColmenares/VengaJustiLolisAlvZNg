import { randomBytes } from 'node:crypto';
import {
  CATEGORY_IMAGE_PREFIX, categoryImageProblem, categoryWriteProblem, contestPostId, contestYearFromId,
  nomineeProblem, postProblem, slug,
} from './app-domain.mjs';
import {
  assertWritesEnabled, authorName, isAdminUid, requireAdmin, resolveSession, safeError,
  tokenConfigured, writesEnabled, mapWriteError,
} from './auth.mjs';
import {
  createDocument, deleteDocument, getDocument, listDocuments, liveConfigured, patchDocument,
} from './firestore-rest.mjs';

const DRAFT_ID = /^d-[a-z0-9-]{1,80}$/;

function dryRunFlag(value, fallback) {
  return value === undefined ? fallback : value === true;
}

function httpsBucket(url) {
  return typeof url === 'string' && url.startsWith(CATEGORY_IMAGE_PREFIX);
}

function imageProblem(image) {
  if (image == null || image === '') return null;
  if (!httpsBucket(image)) return 'La imagen tiene que ser un enlace https del almacenamiento del grupo.';
  return categoryImageProblem(image);
}

function asTags(tags) {
  if (!Array.isArray(tags)) return [];
  return tags.map(tag => String(tag).trim()).filter(Boolean);
}

function draftView(doc) {
  if (!doc) return null;
  return {
    draftId: doc.id,
    title: doc.title ?? '',
    body: doc.body ?? '',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    image: doc.image ?? null,
    contestYear: doc.contestYear ?? null,
    targetPostId: doc.targetPostId ?? null,
    authorUid: doc.authorUid ?? '',
    authorName: doc.authorName ?? '',
    createdAt: doc.createdAt ?? 0,
    updatedAt: doc.updatedAt ?? 0,
    publishedPostId: doc.publishedPostId ?? null,
    publishedAt: doc.publishedAt ?? null,
  };
}

function draftSummary(doc) {
  return {
    draftId: doc.id,
    title: doc.title ?? '',
    targetPostId: doc.targetPostId ?? null,
    contestYear: doc.contestYear ?? null,
    updatedAt: doc.updatedAt ?? 0,
    publishedPostId: doc.publishedPostId ?? null,
  };
}

function sameDraftContent(existing, next) {
  return existing.title === next.title
    && existing.body === next.body
    && JSON.stringify(existing.tags ?? []) === JSON.stringify(next.tags ?? [])
    && (existing.image ?? null) === (next.image ?? null)
    && (existing.contestYear ?? null) === (next.contestYear ?? null)
    && (existing.targetPostId ?? null) === (next.targetPostId ?? null);
}

function makeDraftId(title) {
  const hex = randomBytes(4).toString('hex');
  const base = (slug(title) || 'post').slice(0, 71).replace(/-+$/g, '') || 'post';
  return `d-${base}-${hex}`;
}

function contestYearProblem(year) {
  if (year == null) return null;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return 'Año de premios inválido.';
  return null;
}

async function loadPost(id, token) {
  const result = await getDocument(`posts/${encodeURIComponent(id)}`, token);
  if (result.missing) return null;
  if (result.status !== 200) throw mapWriteError(result, 'post');
  return result.data;
}

async function loadDraft(id, token) {
  const result = await getDocument(`post_drafts/${encodeURIComponent(id)}`, token);
  if (result.status === 403) throw new Error('Faltan las reglas de post_drafts; publícalas antes de subir borradores.');
  if (result.missing) return null;
  if (result.status !== 200) throw mapWriteError(result, 'draft');
  return result.data;
}

async function loadCategory(year, categorySlug, token) {
  const result = await getDocument(`categories/${encodeURIComponent(`${year}_${categorySlug}`)}`, token);
  if (result.missing) return null;
  if (result.status !== 200) throw mapWriteError(result, 'category');
  return result.data;
}

function postDiff(current, next) {
  if (!current) return { created: true, fields: next };
  const fields = {};
  for (const key of ['title', 'body', 'tags', 'image', 'contestYear']) {
    const before = current[key] ?? (key === 'tags' ? [] : null);
    const after = next[key] ?? (key === 'tags' ? [] : null);
    if (JSON.stringify(before) !== JSON.stringify(after)) fields[key] = { from: before, to: after };
  }
  return { created: false, fields };
}

export async function getWriteStatus() {
  try {
    const enabled = writesEnabled();
    const configured = tokenConfigured();
    if (!configured || !liveConfigured()) {
      return { writesEnabled: enabled, tokenConfigured: configured, uid: null, isAdmin: false, draftsRulesReady: false };
    }
    let session;
    try { session = await resolveSession(); } catch {
      return { writesEnabled: enabled, tokenConfigured: configured, uid: null, isAdmin: false, draftsRulesReady: false };
    }
    const admin = await isAdminUid(session.uid, session.token);
    let draftsRulesReady = false;
    if (admin) {
      try {
        await listDocuments('post_drafts', session.token);
        draftsRulesReady = true;
      } catch {
        draftsRulesReady = false;
      }
    }
    return { writesEnabled: enabled, tokenConfigured: configured, uid: session.uid, isAdmin: admin, draftsRulesReady };
  } catch (error) {
    throw safeError(error, 'No se pudo leer el estado de escritura.');
  }
}

export async function listPostDrafts(input = {}) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    let drafts;
    try {
      drafts = await listDocuments('post_drafts', session.token);
    } catch (error) {
      if (error?.status === 403) throw new Error('Faltan las reglas de post_drafts; publícalas antes de subir borradores.');
      throw error;
    }
    const include = input.include_published === true;
    return drafts
      .filter(draft => include || draft.publishedPostId == null)
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
      .map(draftSummary);
  } catch (error) {
    throw safeError(error, 'No se pudieron listar los borradores.');
  }
}

export async function getPostDraft(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    const id = String(input.draft_id ?? '').trim();
    if (!id) throw new Error('Falta el id del borrador.');
    const draft = await loadDraft(id, session.token);
    return draft ? draftView(draft) : null;
  } catch (error) {
    throw safeError(error, 'No se pudo leer el borrador.');
  }
}

export async function createPostDraft(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    const dryRun = dryRunFlag(input.dry_run, false);
    const title = String(input.title ?? '').trim();
    const body = String(input.body ?? '').trim();
    const problem = postProblem({ title, body }) ?? contestYearProblem(input.contest_year ?? null) ?? imageProblem(input.image ?? null);
    if (problem) throw new Error(problem);

    let targetPostId = input.target_post_id ? String(input.target_post_id).trim() : null;
    let base = { title, body, tags: asTags(input.tags), image: input.image ?? null, contestYear: input.contest_year ?? null };
    if (targetPostId) {
      const existing = await loadPost(targetPostId, session.token);
      if (!existing) throw new Error('Ese post no existe.');
      base = {
        title: input.title != null ? title : (existing.title ?? title),
        body: input.body != null ? body : (existing.body ?? body),
        tags: input.tags != null ? asTags(input.tags) : (Array.isArray(existing.tags) ? existing.tags : []),
        image: input.image !== undefined ? (input.image ?? null) : (existing.image ?? null),
        contestYear: input.contest_year !== undefined ? (input.contest_year ?? null) : (existing.contestYear ?? null),
      };
    } else if (base.contestYear != null) {
      const contestId = contestPostId(base.contestYear);
      const existing = await loadPost(contestId, session.token);
      if (existing) targetPostId = contestId;
    }

    const draftId = input.draft_id ? String(input.draft_id).trim() : makeDraftId(base.title);
    if (!DRAFT_ID.test(draftId)) throw new Error('El id del borrador tiene que ser d- más letras, números o guiones.');

    const now = Date.now();
    const name = await authorName(session);
    const draft = {
      title: base.title,
      body: base.body,
      tags: base.tags,
      image: base.image,
      contestYear: base.contestYear,
      targetPostId,
      authorUid: session.uid,
      authorName: name,
      createdAt: now,
      updatedAt: now,
      publishedPostId: null,
      publishedAt: null,
    };

    const current = await loadDraft(draftId, session.token);
    if (current) {
      if (sameDraftContent(current, draft)) {
        return { ok: true, dryRun, draftId, draft: draftView(current), unchanged: true };
      }
      throw new Error('Ese borrador ya existe; usa update_post_draft.');
    }

    if (dryRun) return { ok: true, dryRun: true, draftId, draft: draftView({ id: draftId, ...draft }) };

    const written = await patchDocument(`post_drafts/${encodeURIComponent(draftId)}`, draft, session.token, { exists: false });
    if (!written.ok) {
      if (written.status === 409) {
        const again = await loadDraft(draftId, session.token);
        if (again && sameDraftContent(again, draft)) {
          return { ok: true, dryRun: false, draftId, draft: draftView(again), unchanged: true };
        }
        throw new Error('Ese borrador ya existe; usa update_post_draft.');
      }
      throw mapWriteError(written, 'draft');
    }
    return { ok: true, dryRun: false, draftId, draft: draftView({ id: draftId, ...draft }) };
  } catch (error) {
    throw safeError(error, 'No se pudo crear el borrador.');
  }
}

export async function updatePostDraft(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    const dryRun = dryRunFlag(input.dry_run, false);
    const id = String(input.draft_id ?? '').trim();
    if (!id) throw new Error('Falta el id del borrador.');
    const fields = ['title', 'body', 'tags', 'image', 'contest_year'].filter(key => input[key] !== undefined);
    if (fields.length === 0 && input.reopen !== true) throw new Error('Indica al menos un campo para actualizar.');

    const current = await loadDraft(id, session.token);
    if (!current) throw new Error('Ese borrador no existe.');
    if (current.publishedPostId && input.reopen !== true) {
      throw new Error('Ese borrador ya se publicó; usa reopen para editarlo de nuevo.');
    }

    const next = {
      title: input.title !== undefined ? String(input.title).trim() : current.title,
      body: input.body !== undefined ? String(input.body).trim() : current.body,
      tags: input.tags !== undefined ? asTags(input.tags) : (current.tags ?? []),
      image: input.image !== undefined ? (input.image ?? null) : (current.image ?? null),
      contestYear: input.contest_year !== undefined ? (input.contest_year ?? null) : (current.contestYear ?? null),
      targetPostId: current.targetPostId ?? null,
      authorUid: current.authorUid,
      authorName: current.authorName,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
      publishedPostId: input.reopen === true ? null : (current.publishedPostId ?? null),
      publishedAt: input.reopen === true ? null : (current.publishedAt ?? null),
    };
    const problem = postProblem(next) ?? contestYearProblem(next.contestYear) ?? imageProblem(next.image);
    if (problem) throw new Error(problem);

    if (dryRun) return { ok: true, dryRun: true, draftId: id, draft: draftView({ id, ...next }) };

    const written = await patchDocument(`post_drafts/${encodeURIComponent(id)}`, next, session.token, { exists: true });
    if (!written.ok) throw mapWriteError(written, 'draft');
    return { ok: true, dryRun: false, draftId: id, draft: draftView({ id, ...next }) };
  } catch (error) {
    throw safeError(error, 'No se pudo actualizar el borrador.');
  }
}

export async function deletePostDraft(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    if (input.confirm !== true) throw new Error('Confirma el borrado con confirm: true.');
    const dryRun = dryRunFlag(input.dry_run, false);
    const id = String(input.draft_id ?? '').trim();
    const current = await loadDraft(id, session.token);
    if (!current) throw new Error('Ese borrador no existe.');
    if (dryRun) return { ok: true, dryRun: true, draftId: id };
    const removed = await deleteDocument(`post_drafts/${encodeURIComponent(id)}`, session.token);
    if (!removed.ok) throw mapWriteError(removed, 'draft');
    return { ok: true, dryRun: false, draftId: id };
  } catch (error) {
    throw safeError(error, 'No se pudo borrar el borrador.');
  }
}

function publishedPayload(draft, extras) {
  const payload = {
    title: draft.title,
    body: draft.body,
    tags: Array.isArray(draft.tags) ? draft.tags : [],
    authorUid: extras.authorUid,
    authorName: extras.authorName,
    createdAt: extras.createdAt,
    contestYear: draft.contestYear ?? null,
  };
  if (draft.image) payload.image = draft.image;
  else if (extras.keepImage) payload.image = extras.keepImage;
  return payload;
}

export async function publishPostDraft(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    if (input.confirm !== true) throw new Error('Publicar exige confirm: true.');
    const dryRun = dryRunFlag(input.dry_run, true);
    const id = String(input.draft_id ?? '').trim();
    const draft = await loadDraft(id, session.token);
    if (!draft) throw new Error('Ese borrador no existe.');
    if (draft.publishedPostId) throw new Error('Ese borrador ya se publicó.');
    const problem = postProblem(draft) ?? contestYearProblem(draft.contestYear) ?? imageProblem(draft.image);
    if (problem) throw new Error(problem);

    let postId = draft.targetPostId || (draft.contestYear != null ? contestPostId(draft.contestYear) : null);
    const existing = postId ? await loadPost(postId, session.token) : null;
    const created = !existing;
    if (existing && input.overwrite_existing !== true) {
      throw new Error('Ese post ya existe; usa overwrite_existing para reemplazar su contenido.');
    }

    const now = Date.now();
    let payload;
    if (!existing && !postId) {
      payload = publishedPayload(draft, { authorUid: session.uid, authorName: await authorName(session), createdAt: now });
    } else if (!existing && postId) {
      payload = publishedPayload(draft, { authorUid: session.uid, authorName: await authorName(session), createdAt: now });
    } else if (draft.contestYear != null || contestYearFromId(postId)) {
      payload = publishedPayload(draft, {
        authorUid: existing.authorUid ?? session.uid,
        authorName: existing.authorName ?? await authorName(session),
        createdAt: typeof existing.createdAt === 'number' ? existing.createdAt : now,
        keepImage: draft.image ? null : (existing.image ?? null),
      });
      payload.contestYear = draft.contestYear ?? existing.contestYear ?? contestYearFromId(postId);
    } else {
      payload = {
        title: draft.title,
        body: draft.body,
        tags: Array.isArray(draft.tags) ? draft.tags : [],
        contestYear: draft.contestYear ?? null,
        authorUid: existing.authorUid,
        authorName: existing.authorName,
        createdAt: existing.createdAt,
      };
      if (draft.image) payload.image = draft.image;
    }

    const diff = postDiff(existing, payload);
    if (dryRun) {
      return { ok: true, dryRun: true, postId: postId ?? '(auto)', created, url: postId ? `/posts/${postId}` : null, diff };
    }

    let written;
    if (!existing && !postId) {
      written = await createDocument('posts', payload, session.token);
      if (!written.ok) throw mapWriteError(written, 'post');
      postId = written.data.id;
    } else if (!existing) {
      written = await createDocument('posts', payload, session.token, postId);
      if (!written.ok) throw mapWriteError(written, 'post');
    } else if (draft.contestYear != null || contestYearFromId(postId)) {
      written = await patchDocument(`posts/${encodeURIComponent(postId)}`, payload, session.token);
      if (!written.ok) throw mapWriteError(written, 'post');
    } else {
      const update = {
        title: payload.title,
        body: payload.body,
        tags: payload.tags,
        contestYear: payload.contestYear,
      };
      const mask = ['title', 'body', 'tags', 'contestYear', 'image'];
      if (draft.image) update.image = draft.image;
      written = await patchDocument(`posts/${encodeURIComponent(postId)}`, update, session.token, { updateMask: mask, exists: true });
      if (!written.ok) throw mapWriteError(written, 'post');
    }

    const marked = await patchDocument(`post_drafts/${encodeURIComponent(id)}`, {
      title: draft.title,
      body: draft.body,
      tags: Array.isArray(draft.tags) ? draft.tags : [],
      image: draft.image ?? null,
      contestYear: draft.contestYear ?? null,
      targetPostId: draft.targetPostId ?? null,
      authorUid: draft.authorUid,
      authorName: draft.authorName,
      createdAt: draft.createdAt,
      updatedAt: now,
      publishedPostId: postId,
      publishedAt: now,
    }, session.token, { exists: true });
    if (!marked.ok) throw mapWriteError(marked, 'draft');
    return { ok: true, dryRun: false, postId, created, url: `/posts/${postId}` };
  } catch (error) {
    throw safeError(error, 'No se pudo publicar el borrador.');
  }
}

export async function unpublishPost(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    if (input.confirm !== true) throw new Error('Despublicar exige confirm: true.');
    const dryRun = dryRunFlag(input.dry_run, true);
    const postId = String(input.post_id ?? '').trim();
    if (!postId) throw new Error('Falta el id del post.');
    if (contestYearFromId(postId) && input.allow_contest !== true) {
      throw new Error('Un post de premios no se despublica sin allow_contest: true.');
    }
    const post = await loadPost(postId, session.token);
    if (!post) throw new Error('Ese post no existe.');
    const draftId = makeDraftId(post.title ?? 'post');
    const now = Date.now();
    const draft = {
      title: post.title ?? '',
      body: post.body ?? '',
      tags: Array.isArray(post.tags) ? post.tags : [],
      image: post.image ?? null,
      contestYear: post.contestYear ?? null,
      targetPostId: postId,
      authorUid: session.uid,
      authorName: await authorName(session),
      createdAt: now,
      updatedAt: now,
      publishedPostId: null,
      publishedAt: null,
    };
    if (dryRun) return { ok: true, dryRun: true, postId, draftId, draft: draftView({ id: draftId, ...draft }) };
    const written = await patchDocument(`post_drafts/${encodeURIComponent(draftId)}`, draft, session.token, { exists: false });
    if (!written.ok) throw mapWriteError(written, 'draft');
    const removed = await deleteDocument(`posts/${encodeURIComponent(postId)}`, session.token);
    if (!removed.ok) throw mapWriteError(removed, 'post');
    return { ok: true, dryRun: false, postId, draftId };
  } catch (error) {
    throw safeError(error, 'No se pudo despublicar el post.');
  }
}

function nomineeImagesProblem(nominees, images) {
  if (!Array.isArray(images) || images.length === 0) return null;
  const names = new Set(nominees);
  for (const item of images) {
    if (!item || typeof item.name !== 'string' || !names.has(item.name)) {
      return 'Cada foto de nominado tiene que coincidir con un nombre de la lista.';
    }
    if (!httpsBucket(item.image)) return 'La foto de un nominado tiene que ser un enlace https del almacenamiento del grupo.';
  }
  return null;
}

export async function saveAwardCategory(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    const dryRun = dryRunFlag(input.dry_run, true);
    const year = input.year;
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error('Año de premios inválido.');
    const title = String(input.title ?? '').trim();
    const choiceMode = input.choice_mode === 'multiple' || input.choice_mode === 'text' ? input.choice_mode : 'single';
    const nominees = choiceMode === 'text' ? [] : (Array.isArray(input.nominees) ? input.nominees.map(name => String(name).trim()).filter(Boolean) : []);
    const categorySlug = input.id ? String(input.id).trim() : slug(title);
    if (!/^[a-z0-9-]+$/.test(categorySlug)) throw new Error('El slug solo admite minúsculas, números y guiones.');
    const existing = await loadCategory(year, categorySlug, session.token);
    const created = !existing;
    if (existing && input.overwrite_existing !== true) {
      throw new Error('Esa categoría ya existe; usa overwrite_existing para reemplazarla.');
    }
    const open = input.open !== undefined ? input.open === true : (existing ? existing.open === true : false);
    const order = input.order !== undefined ? input.order : (existing?.order ?? 10);
    const image = input.image !== undefined ? (input.image ?? null) : (existing?.image ?? null);
    const description = input.description !== undefined ? String(input.description) : (existing?.description ?? '');
    const nomineeImages = input.nominee_images !== undefined
      ? input.nominee_images
      : (Array.isArray(existing?.nomineeImages) ? existing.nomineeImages : []);
    const problem = categoryWriteProblem({ title, nominees, open, order, image, choiceMode })
      ?? (choiceMode === 'text' ? null : nomineeProblem(nominees))
      ?? nomineeImagesProblem(nominees, nomineeImages)
      ?? imageProblem(image);
    if (problem) throw new Error(problem);

    const warnings = [];
    if (existing) {
      const before = Array.isArray(existing.nominees) ? existing.nominees : [];
      const renamed = before.filter(name => !nominees.includes(name));
      if (renamed.length) warnings.push('Si cambias nominados, los votos anteriores pueden quedar huérfanos.');
    }

    const category = {
      year,
      slug: categorySlug,
      title,
      description,
      nominees,
      choiceMode,
      open,
      order,
      image,
      ...(nomineeImages.length ? { nomineeImages } : {}),
    };
    const docId = `${year}_${categorySlug}`;
    if (dryRun) return { ok: true, dryRun: true, docId, slug: categorySlug, created, category, warnings };
    const written = await patchDocument(`categories/${encodeURIComponent(docId)}`, category, session.token);
    if (!written.ok) throw mapWriteError(written, 'category');
    return { ok: true, dryRun: false, docId, slug: categorySlug, created, category, warnings };
  } catch (error) {
    throw safeError(error, 'No se pudo guardar la categoría.');
  }
}

export async function setAwardCategoryOpen(input) {
  try {
    assertWritesEnabled();
    const session = await requireAdmin();
    const dryRun = dryRunFlag(input.dry_run, true);
    const year = input.year;
    const id = String(input.id ?? '').trim();
    if (!Number.isInteger(year) || !id) throw new Error('Faltan el año o el id de la categoría.');
    if (input.open !== true && input.open !== false) throw new Error('La votación tiene que estar abierta o cerrada.');
    if (input.open === false && input.confirm !== true) {
      throw new Error('Cerrar la votación revela los resultados; exige confirm: true.');
    }
    const existing = await loadCategory(year, id, session.token);
    if (!existing) throw new Error('No existe esa categoría.');
    if (dryRun) return { ok: true, dryRun: true, year, id, open: input.open, previous: existing.open === true };
    const written = await patchDocument(
      `categories/${encodeURIComponent(`${year}_${id}`)}`,
      { open: input.open },
      session.token,
      { updateMask: ['open'], exists: true },
    );
    if (!written.ok) throw mapWriteError(written, 'category');
    return { ok: true, dryRun: false, year, id, open: input.open };
  } catch (error) {
    throw safeError(error, 'No se pudo actualizar la categoría.');
  }
}
