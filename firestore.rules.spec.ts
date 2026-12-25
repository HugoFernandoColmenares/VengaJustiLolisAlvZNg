import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, runTransaction, increment, query, where } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';

const PROJECT = 'demo-vengajusti';
const CATEGORY = '2026_miembro-del-ano';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admins/admin1'), { name: 'Admin' });
    await setDoc(doc(db, `categories/${CATEGORY}`), {
      year: 2026,
      slug: 'miembro-del-ano',
      title: 'Miembro del Año',
      description: 'demo',
      nominees: ['Ana', 'Bob'],
      open: true,
      order: 1,
    });
    await setDoc(doc(db, 'polls/premios-2026'), {
      title: 'Premios 2026', description: 'demo', year: 2026,
      opensAt: null, closesAt: null, status: 'open', questionIds: ['miembro-del-ano'],
    });
    await setDoc(doc(db, 'users/aprobada'), profile('aprobada@example.com', 'Aprobada', 'approved'));
    await setDoc(doc(db, 'users/pendiente'), profile('pendiente@example.com', 'Pendiente', 'pending'));
  });
});

describe('users', () => {
  it('deja crear solo el propio doc en pending', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    await assertSucceeds(setDoc(doc(alice, 'users/alice'), newAccount('alice@example.com', 'Alice')));
    await assertFails(setDoc(doc(alice, 'users/alice-2'), newAccount('alice@example.com', 'Alice')));
    await assertFails(setDoc(doc(alice, 'users/alice'), { ...newAccount('alice@example.com', 'Alice'), status: 'approved' }));
    await assertFails(setDoc(doc(alice, 'users/otra'), newAccount('alice@example.com', 'Alice')));
  });

  it('niega el alta si el email no es el del token o sobra un campo', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', picture: 'https://img.example/a.png' }).firestore();
    await assertFails(setDoc(doc(alice, 'users/alice'), newAccount('otra@example.com', 'Alice')));
    await assertFails(setDoc(doc(alice, 'users/alice'), { ...newAccount('alice@example.com', 'Alice'), isAdmin: true }));
    await assertSucceeds(setDoc(doc(alice, 'users/alice'), {
      ...newAccount('alice@example.com', 'Alice'),
      photoURL: 'https://img.example/a.png',
    }));
  });

  it('cada quien lee su doc; la lista y el doc ajeno solo los ve un admin', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    await setDoc(doc(alice, 'users/alice'), newAccount('alice@example.com', 'Alice'));
    await assertSucceeds(getDoc(doc(alice, 'users/alice')));
    await assertFails(getDoc(doc(alice, 'users/pendiente')));
    await assertFails(getDocs(collection(alice, 'users')));

    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(anon, 'users')));
    await assertFails(getDoc(doc(anon, 'users/alice')));

    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(getDocs(collection(admin, 'users')));
    await assertSucceeds(getDoc(doc(admin, 'users/pendiente')));
  });

  it('el usuario no cambia su estado; el admin sí, y no otros campos', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    await setDoc(doc(alice, 'users/alice'), newAccount('alice@example.com', 'Alice'));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { status: 'approved', approvedAt: 2, approvedBy: 'alice' }));

    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(updateDoc(doc(admin, 'users/alice'), { status: 'approved', approvedAt: 2, approvedBy: 'admin1' }));
    await assertSucceeds(updateDoc(doc(admin, 'users/alice'), { status: 'rejected', approvedAt: null, approvedBy: 'admin1' }));
    await assertSucceeds(updateDoc(doc(admin, 'users/alice'), { status: 'pending', approvedAt: null, approvedBy: null }));
    await assertFails(updateDoc(doc(admin, 'users/alice'), { email: 'robada@example.com' }));
    await assertFails(updateDoc(doc(admin, 'users/alice'), { status: 'approved', approvedAt: 3, approvedBy: 'otra' }));
  });

  it('la dueña cambia apodo y cumpleaños, y no el estado', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    await setDoc(doc(alice, 'users/alice'), { ...profile('alice@example.com', 'Alice', 'pending'), nickname: '' });
    await assertSucceeds(updateDoc(doc(alice, 'users/alice'), { nickname: 'Ali', birthday: '1994-03-02' }));
    await assertSucceeds(updateDoc(doc(alice, 'users/alice'), { nickname: 'Ali', birthday: null }));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { nickname: '', birthday: null }));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { nickname: 'a'.repeat(41), birthday: null }));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { nickname: ' Ali', birthday: null }));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { nickname: 'Ali', birthday: 'ayer' }));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { nickname: 'Ali', birthday: '2099-01-01' }));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { nickname: 'Ali', birthday: '9999-99-99' }));
    await assertFails(updateDoc(doc(alice, 'users/alice'), { nickname: 'Ali', birthday: null, status: 'approved' }));
  });

  it('nadie escribe la colección admins desde el cliente', async () => {
    const admin = testEnv.authenticatedContext('admin1').firestore();
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    await assertFails(setDoc(doc(admin, 'admins/alice'), { name: 'no' }));
    await assertFails(setDoc(doc(alice, 'admins/alice'), { name: 'no' }));
    await assertSucceeds(getDoc(doc(admin, 'admins/admin1')));
    await assertFails(getDoc(doc(alice, 'admins/admin1')));
  });
});

describe('votos', () => {
  it('una cuenta aprobada vota una vez y el conteo sigue oculto hasta cerrar', async () => {
    const db = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    const missing = await getDoc(doc(db, 'votes/2026_miembro-del-ano_aprobada'));
    expect(missing.exists()).toBe(false);
    await assertSucceeds(cast(db, 'aprobada', 'Ana'));
    await assertFails(cast(db, 'aprobada', 'Bob'));
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'tallies/2026_miembro-del-ano/counts/Ana')));
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), `categories/${CATEGORY}`), { open: false });
    });
    const tally = await getDoc(doc(anon, 'tallies/2026_miembro-del-ano/counts/Ana'));
    expect(tally.data()?.['n']).toBe(1);
  });

  it('dos votos suman en el mismo nominado', async () => {
    const first = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    await assertSucceeds(cast(first, 'aprobada', 'Ana'));
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'users/otra'), profile('otra@example.com', 'Otra', 'approved'));
    });
    const second = testEnv.authenticatedContext('otra', { email: 'otra@example.com' }).firestore();
    await assertSucceeds(cast(second, 'otra', 'Ana'));
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), `categories/${CATEGORY}`), { open: false });
    });
    const anon = testEnv.unauthenticatedContext().firestore();
    const tally = await getDoc(doc(anon, 'tallies/2026_miembro-del-ano/counts/Ana'));
    expect(tally.data()?.['n']).toBe(2);
  });

  it('pendiente, rechazada y anónima no votan; un admin sin users/{uid} sí', async () => {
    const pending = testEnv.authenticatedContext('pendiente', { email: 'pendiente@example.com' }).firestore();
    await assertFails(cast(pending, 'pendiente', 'Ana'));

    await testEnv.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), 'users/pendiente'), { status: 'rejected', approvedAt: null, approvedBy: 'admin1' });
    });
    await assertFails(cast(pending, 'pendiente', 'Ana'));

    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(anon, 'votes/2026_miembro-del-ano_anon'), {
      year: 2026, categoryId: 'miembro-del-ano', uid: 'anon', nominee: 'Ana', createdAt: 1,
    }));

    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(cast(admin, 'admin1', 'Bob'));
  });

  it('una cuenta aprobada sin apodo no vota', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), 'users/aprobada'), { nickname: '' });
    });
    const db = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    await assertFails(cast(db, 'aprobada', 'Ana'));
  });

  it('no acepta nominado ajeno ni categoría cerrada', async () => {
    const db = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    await assertFails(cast(db, 'aprobada', 'Nadie'));
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), `categories/${CATEGORY}`), { open: false });
    });
    await assertFails(cast(db, 'aprobada', 'Ana'));
  });

  it('rechaza el voto si la encuesta ya pasó su fecha de cierre', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), 'polls/premios-2026'), { closesAt: 1 });
    });
    const db = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    await assertFails(cast(db, 'aprobada', 'Ana'));
  });

  it('el conteo público no se puede inventar sin el voto', async () => {
    const db = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    await assertFails(setDoc(doc(db, 'tallies/2026_miembro-del-ano'), { counts: { Ana: 1 } }));
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anon, 'categories/2026_miembro-del-ano')));
  });

  it('acepta un comentario de texto y lo oculta hasta cerrar', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'categories/2026_comentario-del-ano'), {
        year: 2026, slug: 'comentario-del-ano', title: 'Comentario', description: 'libre',
        nominees: [], open: true, order: 4, choiceMode: 'text',
      });
    });
    const db = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    await assertSucceeds(castText(db, 'aprobada', 'Los gachas me deben un pity.'));
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'tallies/2026_comentario-del-ano/comments/aprobada')));
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), 'categories/2026_comentario-del-ano'), { open: false });
    });
    const published = await getDoc(doc(anon, 'tallies/2026_comentario-del-ano/comments/aprobada'));
    expect(published.data()?.['text']).toBe('Los gachas me deben un pity.');
    expect(published.data()?.['displayName']).toBe('Loli Caótico');
  });
});

describe('categorías', () => {
  const valid = {
    year: 2026,
    slug: 'otra',
    title: 'Otra',
    description: 'demo',
    nominees: ['Feith Noir', 'Ralex'],
    open: true,
    order: 2,
  };

  it('exige nominados legales, orden entero, abierta booleana e imagen del bucket', async () => {
    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(setDoc(doc(admin, 'categories/2026_otra'), valid));
    await assertSucceeds(setDoc(doc(admin, 'categories/2026_img'), {
      ...valid,
      slug: 'img',
      image: 'https://ebhxbmtmrayolmlkdsom.supabase.co/storage/v1/object/public/vengajusti/categories/a.webp',
    }));
    await assertFails(setDoc(doc(admin, 'categories/2026_punto'), { ...valid, slug: 'punto', nominees: ['Dra. Arándanos'] }));
    await assertFails(setDoc(doc(admin, 'categories/2026_barra'), { ...valid, slug: 'barra', nominees: ['a/b'] }));
    await assertFails(setDoc(doc(admin, 'categories/2026_orden'), { ...valid, slug: 'orden', order: 1.5 }));
    await assertFails(setDoc(doc(admin, 'categories/2026_abierta'), { ...valid, slug: 'abierta', open: 'sí' }));
    await assertFails(setDoc(doc(admin, 'categories/2026_foto'), { ...valid, slug: 'foto', image: 'https://cdn.example/a.webp' }));
    await assertSucceeds(setDoc(doc(admin, 'categories/2026_comentario'), {
      year: 2026, slug: 'comentario', title: 'Comentario', description: 'libre',
      nominees: [], open: true, order: 4, choiceMode: 'text',
    }));
    await assertFails(setDoc(doc(admin, 'categories/2026_texto-malo'), {
      year: 2026, slug: 'texto-malo', title: 'Texto', description: '',
      nominees: ['Ana'], open: true, order: 5, choiceMode: 'text',
    }));
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    await assertFails(setDoc(doc(alice, 'categories/2026_ajena'), { ...valid, slug: 'ajena' }));
  });
});

describe('posts', () => {
  it('se leen en público y solo un admin los crea', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    await assertFails(setDoc(doc(alice, 'posts/premios-2026'), post('alice')));
    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(setDoc(doc(admin, 'posts/premios-2026'), { ...post('admin1'), contestYear: 2026 }));
    await assertSucceeds(getDoc(doc(anon, 'posts/premios-2026')));
    await assertFails(setDoc(doc(admin, 'posts/malo'), { ...post('admin1'), contestYear: '2026' }));
  });
});

describe('post_drafts', () => {
  const draftId = 'd-borrador-3f9a1c2e';

  it('anónimo, pendiente y aprobado no leen ni escriben borradores', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), `post_drafts/${draftId}`), draft('admin1'));
    });
    const anon = testEnv.unauthenticatedContext().firestore();
    const pending = testEnv.authenticatedContext('pendiente', { email: 'pendiente@example.com' }).firestore();
    const approved = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    for (const db of [anon, pending, approved]) {
      await assertFails(getDoc(doc(db, `post_drafts/${draftId}`)));
      await assertFails(getDocs(collection(db, 'post_drafts')));
      await assertFails(setDoc(doc(db, 'post_drafts/d-ajeno-aaaaaaaa'), draft('alice')));
      await assertFails(updateDoc(doc(db, `post_drafts/${draftId}`), { title: 'Hack', updatedAt: 2 }));
      await assertFails(deleteDoc(doc(db, `post_drafts/${draftId}`)));
    }
  });

  it('un admin crea, lista, actualiza y borra un borrador válido', async () => {
    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(setDoc(doc(admin, `post_drafts/${draftId}`), draft('admin1')));
    await assertSucceeds(getDoc(doc(admin, `post_drafts/${draftId}`)));
    await assertSucceeds(getDocs(collection(admin, 'post_drafts')));
    await assertSucceeds(updateDoc(doc(admin, `post_drafts/${draftId}`), { title: 'Borrador editado', updatedAt: 2 }));
    await assertSucceeds(deleteDoc(doc(admin, `post_drafts/${draftId}`)));
  });

  it('rechaza authorUid ajeno, título largo, cuerpo vacío, imagen fuera del bucket y campos extra', async () => {
    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertFails(setDoc(doc(admin, 'post_drafts/d-uid-aaaaaaaa'), draft('otra')));
    await assertFails(setDoc(doc(admin, 'post_drafts/d-titulo-aaaaaaaa'), { ...draft('admin1'), title: 'x'.repeat(141) }));
    await assertFails(setDoc(doc(admin, 'post_drafts/d-vacio-aaaaaaaa'), { ...draft('admin1'), body: '' }));
    await assertFails(setDoc(doc(admin, 'post_drafts/d-foto-aaaaaaaa'), { ...draft('admin1'), image: 'https://cdn.example/a.webp' }));
    await assertFails(setDoc(doc(admin, 'post_drafts/d-extra-aaaaaaaa'), { ...draft('admin1'), extra: true }));
  });
});

describe('foro', () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'forum_threads/visible'), {
        boardId: 'general', title: 'Hilo visible', hidden: false, pinned: false, locked: false, replyCount: 0,
      });
      await setDoc(doc(db, 'forum_threads/oculto'), {
        boardId: 'general', title: 'Hilo oculto', hidden: true, pinned: false, locked: false, replyCount: 0,
      });
      await setDoc(doc(db, 'forum_posts/p1'), { threadId: 'visible', boardId: 'general', body: 'Hola', hidden: false });
      await setDoc(doc(db, 'forum_posts/p2'), { threadId: 'visible', boardId: 'general', body: 'Oculto', hidden: true });
    });
  });

  it('un aprobado lista temas y mensajes solo con hidden == false', async () => {
    const member = testEnv.authenticatedContext('aprobada', { email: 'aprobada@example.com' }).firestore();
    await assertSucceeds(getDocs(query(collection(member, 'forum_threads'), where('boardId', '==', 'general'), where('hidden', '==', false))));
    await assertFails(getDocs(query(collection(member, 'forum_threads'), where('boardId', '==', 'general'))));
    await assertSucceeds(getDocs(query(collection(member, 'forum_posts'), where('threadId', '==', 'visible'), where('hidden', '==', false))));
    await assertFails(getDocs(query(collection(member, 'forum_posts'), where('threadId', '==', 'visible'))));
  });

  it('el staff puede listar temas y mensajes sin filtrar hidden', async () => {
    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(getDocs(query(collection(admin, 'forum_threads'), where('boardId', '==', 'general'))));
    await assertSucceeds(getDocs(query(collection(admin, 'forum_posts'), where('threadId', '==', 'visible'))));
  });
});

describe('polls', () => {
  it('el público lee una votación y solo un admin la escribe', async () => {
    const guest = testEnv.unauthenticatedContext().firestore();
    const admin = testEnv.authenticatedContext('admin1', { email: 'admin@example.com' }).firestore();
    const poll = {
      title: 'Premios 2026', description: 'Votación del año', year: 2026,
      opensAt: null, closesAt: null, status: 'open', questionIds: ['miembro-del-ano'],
    };
    await assertSucceeds(setDoc(doc(admin, 'polls/premios-2026'), poll));
    await assertSucceeds(getDoc(doc(guest, 'polls/premios-2026')));
    await assertFails(setDoc(doc(guest, 'polls/premios-2026'), poll));
  });
});

function newAccount(email: string, displayName: string) {
  return {
    email,
    displayName,
    photoURL: null,
    status: 'pending' as const,
    role: 'user' as const,
    createdAt: 1_700_000_000_000,
    nickname: '',
    birthday: null,
    approvedAt: null,
    approvedBy: null,
  };
}

function profile(email: string, displayName: string, status: 'pending' | 'approved' | 'rejected') {
  return {
    email,
    displayName,
    photoURL: null,
    status,
    role: 'user' as const,
    createdAt: 1_700_000_000_000,
    nickname: displayName,
    birthday: null,
    approvedAt: status === 'approved' ? 1_700_000_000_000 : null,
    approvedBy: status === 'approved' ? 'admin1' : null,
  };
}

function post(authorUid: string) {
  return {
    title: 'Premios VengaJusti 2026',
    body: 'Categorías del año.',
    tags: ['premios'],
    authorUid,
    authorName: 'Admin',
    createdAt: 1_700_000_000_000,
  };
}

function draft(authorUid: string) {
  return {
    title: 'Borrador MCP',
    body: 'Texto privado hasta publicar.',
    tags: ['mcp'],
    image: null,
    contestYear: null,
    targetPostId: null,
    authorUid,
    authorName: 'Admin',
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    publishedPostId: null,
    publishedAt: null,
  };
}

function cast(db: Firestore, uid: string, nominee: string) {
  const year = 2026;
  const categoryId = 'miembro-del-ano';
  const voteRef = doc(db, 'votes', `${year}_${categoryId}_${uid}`);
  const countRef = doc(db, 'tallies', `${year}_${categoryId}`, 'counts', nominee);
  return runTransaction(db, async tx => {
    tx.set(voteRef, { year, categoryId, uid, nominee, createdAt: 1_700_000_000_000 });
    tx.set(countRef, { n: increment(1) }, { merge: true });
  });
}

function castText(db: Firestore, uid: string, text: string) {
  const year = 2026;
  const categoryId = 'comentario-del-ano';
  const voteRef = doc(db, 'votes', `${year}_${categoryId}_${uid}`);
  const commentRef = doc(db, 'tallies', `${year}_${categoryId}`, 'comments', uid);
  return runTransaction(db, async tx => {
    tx.set(voteRef, { year, categoryId, uid, nominee: '', text, displayName: 'Loli Caótico', showName: false, createdAt: 1_700_000_000_000 });
    tx.set(commentRef, { text, displayName: 'Loli Caótico' });
  });
}
