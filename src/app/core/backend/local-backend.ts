import { signal } from '@angular/core';
import {
  AlreadyVotedError, PendingAccountError, calendarNoonUtc, canParticipate, categoryImageProblem, categoryWriteProblem,
  contestPostId, postProblem, slug, tallyFrom, voteId,
} from '../../awards/domain';
import { environment } from '../../../environments/environment';
import { Backend } from './backend';
import { PostDraft } from '../../editorial/editorial.port';
import { DemoPersona } from '../../identity/identity.port';
import { AccountStatus, AppUser, Category, Post, UserAccount, Vote, VoteResult } from './models';

const KEY = 'vjl-demo-db-v1';
interface Db {
  categories: Category[];
  votes: Record<string, Vote>;
  posts: Post[];
  users: UserAccount[];
  user: AppUser | null;
}

const year = environment.votingYear;
const seededAt = calendarNoonUtc(2026, 0, 15);

const pendingUser = (uid: string, displayName: string, email: string): UserAccount => ({
  uid, email, displayName, photoURL: null, status: 'pending', createdAt: seededAt, approvedAt: null, approvedBy: null,
});

const seed = (): Db => ({
  user: null,
  votes: {
    '2026_admin-del-ano_user-kevin': { year: 2026, categoryId: 'admin-del-ano', uid: 'user-kevin', nominee: 'Feith Noir', createdAt: seededAt },
    '2026_admin-del-ano_user-ralex': { year: 2026, categoryId: 'admin-del-ano', uid: 'user-ralex', nominee: 'Feith Noir', createdAt: seededAt },
    '2026_admin-del-ano_user-yohane': { year: 2026, categoryId: 'admin-del-ano', uid: 'user-yohane', nominee: 'Ralex', createdAt: seededAt },
  },
  users: [
    { uid: 'demo-user', email: 'dragonscuro@gmail.com', displayName: 'Admin de prueba', photoURL: null, status: 'approved', createdAt: seededAt, approvedAt: seededAt, approvedBy: 'console' },
    pendingUser('user-kevin', 'Kevin', 'kevin@example.com'),
    pendingUser('user-ralex', 'Ralex', 'ralex@example.com'),
    pendingUser('user-yohane', 'Yohane', 'yohane@example.com'),
  ],
  categories: [
    { id: 'miembro-del-ano', year, title: 'Miembro del Año', description: 'El alma (o el caos) del chat.', nominees: ['Feith Noir', 'Kevin', 'Ralex', 'Migueru-san', 'Yohane'], open: true, order: 1 },
    { id: 'momento-destacado', year, title: 'Momento Destacado', description: 'Lo que nadie vio venir.', nominees: ['Propuesta 1', 'Propuesta 2', 'Propuesta 3'], open: true, order: 2 },
    { id: 'admin-del-ano', year, title: 'Admin del Año', description: 'Quien manejó el caos con maestría. Esta categoría ya cerró: se ven los resultados.', nominees: ['Feith Noir', 'Ralex', 'Rue'], open: false, order: 3 },
  ],
  posts: [
    {
      id: 'premios-2026', title: 'Premios VengaJusti 2026', authorUid: 'demo-user', authorName: 'Sistema',
      createdAt: calendarNoonUtc(2026, 10, 1), tags: ['premios', 'votacion'], contestYear: 2026,
      body: 'Categorías y nominados de este año. Vota mientras la categoría siga abierta. Si ya cerró, aquí están los resultados.',
    },
    {
      id: 'premios-2025', title: 'Premios VengaJusti 2025', authorUid: 'demo-user', authorName: 'Sistema',
      createdAt: calendarNoonUtc(2025, 11, 20), tags: ['premios', 'resultados'], contestYear: 2025,
      body: 'Resultados oficiales de 2025, con gráficos y la voz del pueblo. La votación de ese año ya cerró.',
    },
    {
      id: 'bienvenida', title: 'Modo demo activo', authorUid: 'demo', authorName: 'Sistema', createdAt: calendarNoonUtc(2026, 9, 1), tags: ['demo'],
      body: 'Este post vive solo en tu navegador (localStorage). Cuando se configure Firebase, los posts y votos serán compartidos por todo el grupo.',
    },
  ],
});

/**
 * Backend de demostración: todo en localStorage. Un navegador, una copia.
 * Otra pestaña puede pisar el JSON (gana la última escritura). `signIn` entra como admin.
 * `signInDemo` fija el estado de la persona: Kevin pendiente, Yohane rechazada, Ralex aprobada.
 */
export class LocalBackend implements Backend {
  readonly kind = 'local' as const;
  private db: Db = this.load();
  readonly user = signal<AppUser | null>(this.db.user);
  readonly ready = signal(true);

  whenReady() { return Promise.resolve(); }

  private load(): Db {
    const base = seed();
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<Db>;
      const posts = Array.isArray(parsed.posts) ? parsed.posts : [];
      const missingContests = base.posts.filter(p => p.contestYear != null && !posts.some(x => x.id === p.id));
      return {
        user: normalizeSession(parsed.user ?? null),
        votes: parsed.votes ?? {},
        categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : base.categories,
        posts: [...missingContests, ...posts],
        users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : base.users,
      };
    } catch { /* sin storage */ }
    return base;
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.db)); } catch { /* ignore */ } }

  async signIn() {
    const account = this.upsertUser({
      ...(this.db.users.find(u => u.uid === 'demo-user') ?? seed().users[0]),
      status: 'approved',
      approvedAt: seededAt,
      approvedBy: 'console',
    });
    this.setSession(toSession(account, true));
  }
  async signInDemo(who: DemoPersona) {
    const persona = DEMO_PERSONAS[who];
    const existing = this.db.users.find(u => u.uid === persona.uid);
    const account = this.upsertUser({
      uid: persona.uid,
      email: persona.email,
      displayName: persona.displayName,
      photoURL: existing?.photoURL ?? null,
      status: persona.status,
      createdAt: existing?.createdAt ?? seededAt,
      approvedAt: persona.status === 'approved' ? existing?.approvedAt ?? seededAt : null,
      approvedBy: persona.status === 'pending' ? null : existing?.approvedBy ?? 'demo',
    });
    this.setSession(toSession(account, false));
  }
  async signInPending() { await this.signInDemo('pending'); }
  async signOut() { this.db.user = null; this.user.set(null); this.save(); }
  async getIdToken(): Promise<string> { throw new Error('Modo demo: no hay token de Firebase.'); }

  async listCategories(y: number) { return this.db.categories.filter(c => c.year === y).sort((a, b) => a.order - b.order); }
  async saveCategory(c: Omit<Category, 'id'> & { id?: string }) {
    this.requireAdmin();
    const nominees = c.nominees.map(name => name.trim()).filter(Boolean);
    const problem = categoryWriteProblem({ ...c, nominees });
    if (problem) throw new Error(problem);
    for (const item of c.nomineeImages ?? []) {
      if (categoryImageProblem(item.image)) throw new Error('La foto de un nominado tiene que ser un enlace https del almacenamiento del grupo.');
    }
    const id = c.id || slug(c.title);
    const next: Category = { ...c, id, nominees };
    this.db.categories = [...this.db.categories.filter(x => !(x.id === id && x.year === c.year)), next];
    this.save();
  }
  async setCategoryOpen(y: number, id: string, open: boolean) {
    this.requireAdmin();
    const index = this.db.categories.findIndex(c => c.year === y && c.id === id);
    const current = this.db.categories[index];
    if (!current) throw new Error('No existe esa categoría.');
    const next = [...this.db.categories];
    next[index] = { ...current, open };
    this.db.categories = next;
    this.save();
  }
  async deleteCategory(y: number, id: string) {
    this.requireAdmin();
    if (!this.db.categories.some(c => c.year === y && c.id === id)) throw new Error('No existe esa categoría.');
    this.db.categories = this.db.categories.filter(c => !(c.year === y && c.id === id));
    this.save();
  }

  async myVotes(y: number) {
    const current = this.user();
    if (!current) return {};
    return Object.fromEntries(Object.values(this.db.votes).filter(v => v.year === y && v.uid === current.uid).map(v => [v.categoryId, v.nominee]));
  }
  async castVote(y: number, categoryId: string, nominee: string) {
    const current = this.requireApproved();
    const id = voteId(y, categoryId, current.uid);
    if (this.db.votes[id]) throw new AlreadyVotedError();
    const cat = this.db.categories.find(c => c.id === categoryId && c.year === y);
    if (!cat?.open) throw new Error('Esta categoría ya cerró.');
    if (cat && !cat.nominees.includes(nominee)) throw new Error('Ese nominado no está en la categoría.');
    this.db.votes = { ...this.db.votes, [id]: { year: y, categoryId, uid: current.uid, nominee, createdAt: Date.now() } };
    this.save();
  }
  async tally(y: number, categoryId: string): Promise<VoteResult[]> {
    const cat = this.db.categories.find(c => c.id === categoryId && c.year === y);
    const counts: Record<string, number> = {};
    for (const vote of Object.values(this.db.votes)) {
      if (vote.year === y && vote.categoryId === categoryId) counts[vote.nominee] = (counts[vote.nominee] ?? 0) + 1;
    }
    return tallyFrom(cat?.nominees ?? [], counts);
  }

  async listPosts() { return [...this.db.posts].sort((a, b) => b.createdAt - a.createdAt); }
  async getPost(id: string) { return this.db.posts.find(p => p.id === id) ?? null; }
  async createPost(p: PostDraft) {
    const current = this.requireAdmin();
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const { image, contestYear, ...rest } = p;
    if (contestYear != null) {
      if (!Number.isInteger(contestYear) || contestYear < 2000 || contestYear > 2100) throw new Error('Año de premios inválido.');
      const id = contestPostId(contestYear);
      const prev = this.db.posts.find(x => x.id === id);
      const next: Post = {
        ...rest, id, contestYear,
        authorUid: prev?.authorUid ?? current.uid,
        authorName: prev?.authorName ?? current.displayName,
        createdAt: prev?.createdAt ?? Date.now(),
        ...(image ? { image } : prev?.image ? { image: prev.image } : {}),
      };
      this.db.posts = [...this.db.posts.filter(x => x.id !== id), next];
      this.save();
      return id;
    }
    const id = `${slug(p.title)}-${Date.now().toString(36)}`;
    this.db.posts = [...this.db.posts, { ...rest, ...(image ? { image } : {}), id, authorUid: current.uid, authorName: current.displayName, createdAt: Date.now() }];
    this.save();
    return id;
  }
  async updatePost(id: string, p: PostDraft) {
    this.requireAdmin();
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const prev = this.db.posts.find(x => x.id === id);
    if (!prev) throw new Error('Ese post no existe.');
    const { image, contestYear, ...rest } = p;
    const next: Post = { ...prev, ...rest, contestYear: contestYear ?? null };
    if (image) next.image = image;
    else delete next.image;
    this.db.posts = this.db.posts.map(x => x.id === id ? next : x);
    this.save();
  }
  async deletePost(id: string) {
    this.requireAdmin();
    if (!this.db.posts.some(p => p.id === id)) throw new Error('Ese post no existe.');
    this.db.posts = this.db.posts.filter(p => p.id !== id);
    this.save();
  }

  async listUsers() {
    this.requireAdmin();
    return [...this.db.users].sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
  }
  async setUserStatus(uid: string, status: AccountStatus) {
    const me = this.requireAdmin();
    const index = this.db.users.findIndex(u => u.uid === uid);
    const current = this.db.users[index];
    if (!current) throw new Error('Esa cuenta no existe.');
    const next: UserAccount = {
      ...current,
      status,
      approvedAt: status === 'approved' ? Date.now() : null,
      approvedBy: status === 'pending' ? null : me.uid,
    };
    const users = [...this.db.users];
    users[index] = next;
    this.db.users = users;
    this.save();
    const session = this.user();
    if (session?.uid === uid) this.user.set(toSession(next, session.isAdmin));
  }

  private setSession(u: AppUser) { this.db.user = u; this.user.set(u); this.save(); }
  private upsertUser(account: UserAccount) {
    this.db.users = [...this.db.users.filter(u => u.uid !== account.uid), account];
    this.save();
    return account;
  }
  private requireUser() { const u = this.user(); if (!u) throw new Error('Inicia sesión primero.'); return u; }
  private requireApproved() {
    const u = this.requireUser();
    if (!canParticipate(u)) throw new PendingAccountError();
    return u;
  }
  private requireAdmin() { const u = this.requireUser(); if (!u.isAdmin) throw new Error('Solo admins.'); return u; }
}

const DEMO_PERSONAS: Record<DemoPersona, { uid: string; displayName: string; email: string; status: AccountStatus }> = {
  pending: { uid: 'user-kevin', displayName: 'Kevin', email: 'kevin@example.com', status: 'pending' },
  rejected: { uid: 'user-yohane', displayName: 'Yohane', email: 'yohane@example.com', status: 'rejected' },
  member: { uid: 'user-ralex', displayName: 'Ralex', email: 'ralex@example.com', status: 'approved' },
};

function toSession(account: UserAccount, isAdmin: boolean): AppUser {
  return {
    uid: account.uid,
    displayName: account.displayName,
    email: account.email,
    photoURL: account.photoURL,
    isAdmin,
    status: isAdmin ? 'approved' : account.status,
  };
}

function normalizeSession(user: AppUser | null): AppUser | null {
  if (!user) return null;
  const isAdmin = !!user.isAdmin;
  const status = user.status ?? (isAdmin ? 'approved' : 'pending');
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email ?? null,
    photoURL: user.photoURL ?? null,
    isAdmin,
    status: isAdmin ? 'approved' : status,
  };
}
