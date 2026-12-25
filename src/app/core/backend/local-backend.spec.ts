import { AlreadyVotedError, fallbackContestPost } from '../../awards/domain';
import { LocalBackend } from './local-backend';

/** Día civil en Colombia, sin depender del huso de la máquina que corre el test. */
function bogotaDay(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
}

describe('LocalBackend', () => {
  beforeEach(() => localStorage.clear());

  it('permite un solo voto por usuario, categoría y año', async () => {
    const b = new LocalBackend();
    await b.signIn();
    const [cat] = await b.listCategories(2026);
    await b.castVote(2026, cat.id, cat.nominees[0]);
    await expect(b.castVote(2026, cat.id, cat.nominees[1])).rejects.toBeInstanceOf(AlreadyVotedError);
    const tally = await b.tally(2026, cat.id);
    expect(tally[0]).toEqual({ name: cat.nominees[0], votes: 1 });
  });

  it('guarda la URL pública de la portada y de cada nominado', async () => {
    const b = new LocalBackend();
    await b.signIn();
    await b.saveCategory({
      year: 2026, title: 'Waifu del Año', description: 'Con foto', open: true, order: 4,
      nominees: ['Frieren', 'Furina'],
      image: 'https://ebhxbmtmrayolmlkdsom.supabase.co/storage/v1/object/public/vengajusti/categories/x.webp',
      nomineeImages: [{ name: 'Frieren', image: 'https://ebhxbmtmrayolmlkdsom.supabase.co/storage/v1/object/public/vengajusti/nominees/y.webp' }],
    });
    const cat = (await b.listCategories(2026)).find(c => c.id === 'waifu-del-ano');
    expect(cat?.image).toContain('/categories/x.webp');
    expect(cat?.nomineeImages?.[0]?.image).toContain('/nominees/y.webp');
    const postId = await b.createPost({ title: 'Con portada', body: 'hola', tags: [], image: 'https://cdn.example/p.webp' });
    expect((await b.getPost(postId))?.image).toBe('https://cdn.example/p.webp');
  });

  it('en modo demo no hay token de Firebase', async () => {
    const b = new LocalBackend();
    await expect(b.getIdToken()).rejects.toThrow(/demo/);
  });

  it('exige sesión para votar', async () => {
    const b = new LocalBackend();
    const [cat] = await b.listCategories(2026);
    await expect(b.castVote(2026, cat.id, 'x')).rejects.toThrow();
  });

  it('una cuenta pendiente o rechazada no vota; al aprobarla, sí', async () => {
    const b = new LocalBackend();
    await b.signInPending!();
    const [cat] = await b.listCategories(2026);
    await expect(b.castVote(2026, cat.id, cat.nominees[0])).rejects.toThrow(/pendiente/);
    await expect(b.listUsers()).rejects.toThrow(/admins/);
    await b.signOut();
    await b.signIn();
    await b.setUserStatus('user-kevin', 'rejected');
    await b.signOut();
    await b.signInPending!();
    await expect(b.castVote(2026, cat.id, cat.nominees[0])).rejects.toThrow(/pendiente/);
    await b.signOut();
    await b.signIn();
    await b.setUserStatus('user-kevin', 'approved');
    await b.signOut();
    await b.signInPending!();
    expect(b.user()?.status).toBe('pending');
    expect(b.user()?.nickname).toBe('Kevin');
    expect(b.user()?.birthday).toBeNull();
    await expect(b.castVote(2026, cat.id, cat.nominees[0])).rejects.toThrow(/pendiente/);
    await b.signInDemo!('rejected');
    expect(b.user()).toMatchObject({ displayName: 'Yohane', status: 'rejected', isAdmin: false });
    await b.signInDemo!('member');
    expect(b.user()).toMatchObject({ displayName: 'Ralex', status: 'approved', isAdmin: false });
    await b.castVote(2026, cat.id, cat.nominees[0]);
    expect((await b.myVotes(2026))[cat.id]).toEqual([cat.nominees[0]]);
  });

  it('no deja votar si la encuesta ya cerró por fecha', async () => {
    const b = new LocalBackend();
    await b.signIn();
    const poll = (await b.listPolls()).find(item => item.year === 2026);
    expect(poll).toBeTruthy();
    await b.savePoll({ ...poll!, closesAt: 1 });
    await b.signInDemo!('member');
    await expect(b.castVote(2026, 'miembro-del-ano', 'Feith Noir')).rejects.toThrow(/encuesta/i);
  });

  it('publica un post de resultados sin pisar la encuesta del año', async () => {
    const b = new LocalBackend();
    await b.signIn();
    const id = await b.createPost({
      title: 'Cierre 2025', body: 'Los gráficos.', tags: ['premios'], contestYear: 2025, template: 'awards-results',
    });
    expect(id).not.toBe('premios-2025');
    expect((await b.getPost(id))?.template).toBe('awards-results');
    expect((await b.getPost('premios-2025'))?.template).toBe('awards-results');
  });

  it('el admin se trata como aprobado y el post de premios conserva el id del año', async () => {
    const b = new LocalBackend();
    await b.signIn();
    expect(b.user()?.status).toBe('approved');
    const id = await b.createPost({ title: 'Premios VengaJusti 2026', body: 'texto', tags: ['premios'], contestYear: 2026 });
    expect(id).toBe('premios-2026');
    const again = await b.createPost({ title: 'Actualizado', body: 'nuevo', tags: [], contestYear: 2026 });
    expect(again).toBe(id);
    expect((await b.getPost(id))?.title).toBe('Actualizado');
    await b.updatePost(id, { title: 'Editado', body: 'cuerpo', tags: ['lore'] });
    expect((await b.getPost(id))?.body).toBe('cuerpo');
    const extra = await b.createPost({ title: 'Bitácora', body: 'notas', tags: [] });
    expect((await b.getPost(extra))?.authorName).toBe('Feith');
    await b.deletePost(extra);
    expect(await b.getPost(extra)).toBeNull();
    await b.deleteCategory(2026, 'momento-destacado');
    expect((await b.listCategories(2026)).find(c => c.id === 'momento-destacado')?.archived).toBe(true);
    expect((await b.listPosts()).filter(p => p.id === id)).toHaveLength(1);
    const names = (await b.listUsers()).map(u => u.displayName);
    expect(names).toContain('Kevin');
    await b.setUserStatus('user-ralex', 'approved');
    expect((await b.listUsers()).find(u => u.uid === 'user-ralex')?.approvedBy).toBe('demo-user');
  });

  it('rechaza nominados ilegales o repetidos y no muta la fila ya leída', async () => {
    const b = new LocalBackend();
    await b.signIn();
    await expect(b.saveCategory({
      year: 2026, title: 'Rara', description: '', open: true, order: 1, nominees: ['Dra. Arándanos'],
    })).rejects.toThrow(/punto/);
    await expect(b.saveCategory({
      year: 2026, title: 'Repetida', description: '', open: true, order: 1, nominees: ['Ana', 'Ana'],
    })).rejects.toThrow(/repetido/);
    await expect(b.saveCategory({
      year: 2026, title: 'Foto', description: '', open: true, order: 1, nominees: ['Ana'], image: 'https://cdn.example/a.webp',
    })).rejects.toThrow(/https/);

    const [cat] = await b.listCategories(2026);
    const open = cat.open;
    await b.setCategoryOpen(2026, cat.id, !open);
    expect(cat.open).toBe(open);
    expect((await b.listCategories(2026)).find(c => c.id === cat.id)?.open).toBe(!open);

    const kevin = (await b.listUsers()).find(u => u.uid === 'user-kevin');
    await b.setUserStatus('user-kevin', 'approved');
    expect(kevin?.status).toBe('pending');

    const closed = await b.tally(2026, 'admin-del-ano');
    expect(closed.map(row => row.name).sort()).toEqual(['Feith Noir', 'Ralex', 'Rue']);
    expect(closed.find(row => row.name === 'Rue')?.votes).toBe(0);
  });

  it('guarda el apodo sin tocar el nombre de Google y exige apodo para votar', async () => {
    const b = new LocalBackend();
    await b.signIn();
    expect(b.user()?.birthday).toBe('1996-04-12');
    await b.updateProfile({ nickname: 'Noir', birthday: null });
    expect(b.user()).toMatchObject({ nickname: 'Noir', birthday: null, displayName: 'Admin de prueba' });
    const row = (await b.listUsers()).find(u => u.uid === 'demo-user');
    expect(row?.displayName).toBe('Admin de prueba');
    expect(row?.nickname).toBe('Noir');
    await expect(b.updateProfile({ nickname: ' ', birthday: null })).rejects.toThrow(/apodo/);
    await expect(b.updateProfile({ nickname: 'Noir', birthday: '2020-02-31' })).rejects.toThrow(/fecha/);

    localStorage.setItem('vjl-demo-db-v2', JSON.stringify({
      user: {
        uid: 'demo-user', displayName: 'Admin de prueba', nickname: '', birthday: null,
        email: 'admin@example.com', photoURL: null, isAdmin: true, status: 'approved',
      },
      users: [{
        uid: 'demo-user', email: 'admin@example.com', displayName: 'Admin de prueba', nickname: '', birthday: null,
        photoURL: null, status: 'approved', createdAt: 1, approvedAt: 1, approvedBy: 'console',
      }],
    }));
    const unnamed = new LocalBackend();
    await expect(unnamed.castVote(2026, 'miembro-del-ano', 'Kevin')).rejects.toThrow(/apodo/);
  });

  it('acepta un comentario de texto y lo publica al cerrar la pregunta', async () => {
    const b = new LocalBackend();
    await b.signIn();
    const question = (await b.listCategories(2026)).find(c => c.id === 'comentario-del-ano');
    expect(question?.choiceMode).toBe('text');
    await b.castVote(2026, 'comentario-del-ano', 'Los gachas me deben un pity.', { showName: false, displayName: 'Loli Caótico' });
    expect((await b.myVotes(2026))['comentario-del-ano']).toEqual(['Los gachas me deben un pity.', 'Loli Caótico']);
    await expect(b.castVote(2026, 'comentario-del-ano', 'otro', { showName: true, displayName: 'Feith' })).rejects.toBeInstanceOf(AlreadyVotedError);
    expect(await b.listComments(2026, 'comentario-del-ano')).toEqual([]);
    await b.setCategoryOpen(2026, 'comentario-del-ano', false);
    expect(await b.listComments(2026, 'comentario-del-ano')).toEqual([{ text: 'Los gachas me deben un pity.', displayName: 'Loli Caótico' }]);
  });

  it('las fechas de premios caen en el día previsto en Bogotá', async () => {
    const posts = await new LocalBackend().listPosts();
    expect(bogotaDay(posts.find(p => p.id === 'premios-2026')!.createdAt)).toBe('2026-11-01');
    expect(bogotaDay(posts.find(p => p.id === 'premios-2025')!.createdAt)).toBe('2025-12-20');
    expect(bogotaDay(posts.find(p => p.id === 'bienvenida')!.createdAt)).toBe('2026-10-01');
    expect(bogotaDay(fallbackContestPost('premios-2024', 2024).createdAt)).toBe('2024-01-01');
  });
});
