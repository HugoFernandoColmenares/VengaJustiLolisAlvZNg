import { signal } from '@angular/core';
import {
  AlreadyVotedError, MissingNicknameError, PendingAccountError, authorLabel, birthdayProblem, calendarNoonUtc,
  canParticipate, categoryImageProblem, categoryWriteProblem, cleanBirthday, contestPostId, hasNickname,
  nicknameProblem, postProblem, slug, tallyFrom, voteId,
} from '../../awards/domain';
import { environment } from '../../../environments/environment';
import { Backend } from './backend';
import { PostDraft } from '../../editorial/editorial.port';
import { DemoPersona } from '../../identity/identity.port';
import { DEMO_CATEGORIES, DEMO_POSTS, DEMO_USERS, DEMO_VOTES } from './demo-public';
import { AccountStatus, AppUser, Category, Post, UserAccount, Vote, VoteResult } from './models';

const KEY = 'vjl-demo-db-v1';
interface Db {
  categories: Category[];
  votes: Record<string, Vote>;
  posts: Post[];
  users: UserAccount[];
  user: AppUser | null;
}

const seededAt = calendarNoonUtc(2026, 0, 15);

const seed = (): Db => ({
  user: null,
  votes: structuredClone(DEMO_VOTES),
  users: structuredClone(DEMO_USERS),
  categories: structuredClone(DEMO_CATEGORIES).map(category => ({ ...category, year: environment.votingYear })),
  posts: structuredClone(DEMO_POSTS),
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
        users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users.map(normalizeAccount) : base.users,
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
      nickname: typeof existing?.nickname === 'string' ? existing.nickname : persona.displayName,
      birthday: existing?.birthday ?? null,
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
        authorName: prev?.authorName ?? authorLabel(current),
        createdAt: prev?.createdAt ?? Date.now(),
        ...(image ? { image } : prev?.image ? { image: prev.image } : {}),
      };
      this.db.posts = [...this.db.posts.filter(x => x.id !== id), next];
      this.save();
      return id;
    }
    const id = `${slug(p.title)}-${Date.now().toString(36)}`;
    this.db.posts = [...this.db.posts, { ...rest, ...(image ? { image } : {}), id, authorUid: current.uid, authorName: authorLabel(current), createdAt: Date.now() }];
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
  async updateProfile(input: { nickname: string; birthday: string | null }) {
    const me = this.requireUser();
    const nickname = input.nickname.trim();
    const nameProblem = nicknameProblem(nickname);
    if (nameProblem) throw new Error(nameProblem);
    const birthday = cleanBirthday(input.birthday);
    const dateProblem = birthdayProblem(birthday);
    if (dateProblem) throw new Error(dateProblem);
    const index = this.db.users.findIndex(u => u.uid === me.uid);
    const current = this.db.users[index];
    if (!current) throw new Error('Esa cuenta no existe.');
    const next: UserAccount = { ...current, nickname, birthday };
    const users = [...this.db.users];
    users[index] = next;
    this.db.users = users;
    this.setSession(toSession(next, me.isAdmin));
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
    if (!hasNickname(u)) throw new MissingNicknameError();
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
    nickname: account.nickname,
    birthday: account.birthday,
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
    nickname: typeof user.nickname === 'string' ? user.nickname : user.displayName,
    birthday: storedBirthday(user.birthday),
    email: user.email ?? null,
    photoURL: user.photoURL ?? null,
    isAdmin,
    status: isAdmin ? 'approved' : status,
  };
}

function storedBirthday(value: string | null | undefined): string | null {
  const birthday = cleanBirthday(value);
  return birthdayProblem(birthday) ? null : birthday;
}

function normalizeAccount(raw: Partial<UserAccount>): UserAccount {
  const displayName = raw.displayName || 'Sin nombre';
  return {
    uid: raw.uid ?? '',
    email: raw.email ?? null,
    displayName,
    nickname: typeof raw.nickname === 'string' ? raw.nickname : displayName,
    birthday: storedBirthday(raw.birthday),
    photoURL: raw.photoURL ?? null,
    status: raw.status === 'approved' || raw.status === 'rejected' || raw.status === 'pending' ? raw.status : 'pending',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : seededAt,
    approvedAt: typeof raw.approvedAt === 'number' ? raw.approvedAt : null,
    approvedBy: typeof raw.approvedBy === 'string' ? raw.approvedBy : null,
  };
}
