import { signal } from '@angular/core';
import {
  AlreadyVotedError, MissingNicknameError, PendingAccountError, authorLabel, birthdayProblem, calendarNoonUtc,
  canParticipate, categoryImageProblem, categoryIsOpen, categoryWriteProblem, choiceModeOf, cleanBirthday, commentProblem, contestPostId,
  displayNameProblem, hasNickname, nicknameProblem, postProblem, slug, tallyFrom, voteChoices, voteId,
} from '../../awards/domain';
import { environment } from '../../../environments/environment';
import { Backend } from './backend';
import { PostDraft } from '../../editorial/editorial.port';
import { DemoPersona } from '../../identity/identity.port';
import { DEMO_CATEGORIES, DEMO_POSTS, DEMO_USERS, DEMO_VOTES } from './demo-public';
import { DEFAULT_ARCHIVE_2025, DEFAULT_FORUM_BOARDS, DEFAULT_LORE_CAST, DEFAULT_LORE_WORLD, DEFAULT_SITE } from '../../site/site-defaults';
import {
  AccountStatus, AppUser, AwardsArchive, Category, CommentSignature, ForumBoard, ForumPost, ForumReport, ForumThread, LoreCast, LoreWorld,
  Poll, Post, PublicComment, PublicProfile, SiteConfig, UserAccount, UserRole, Vote, VoteResult,
} from './models';

const KEY = 'vjl-demo-db-v2';
interface Db {
  categories: Category[];
  votes: Record<string, Vote>;
  posts: Post[];
  users: UserAccount[];
  user: AppUser | null;
  site: SiteConfig;
  loreWorld: LoreWorld;
  loreCast: LoreCast;
  archives: Record<string, AwardsArchive>;
  boards: ForumBoard[];
  threads: ForumThread[];
  forumPosts: ForumPost[];
  profiles: Record<string, PublicProfile>;
  reports: ForumReport[];
  polls: Poll[];
}

const seededAt = calendarNoonUtc(2026, 0, 15);

const seed = (): Db => ({
  user: null,
  votes: structuredClone(DEMO_VOTES),
  users: structuredClone(DEMO_USERS),
  categories: structuredClone(DEMO_CATEGORIES).map(category => ({ ...category, year: environment.votingYear })),
  posts: structuredClone(DEMO_POSTS),
  site: structuredClone(DEFAULT_SITE),
  loreWorld: structuredClone(DEFAULT_LORE_WORLD),
  loreCast: structuredClone(DEFAULT_LORE_CAST),
  archives: { '2025': structuredClone(DEFAULT_ARCHIVE_2025) },
  boards: structuredClone(DEFAULT_FORUM_BOARDS),
  threads: [],
  forumPosts: [],
  profiles: {},
  reports: [],
  polls: [{
    id: `premios-${environment.votingYear}`, title: `Premios ${environment.votingYear}`,
    description: `Votación de los premios ${environment.votingYear}.`, year: environment.votingYear,
    opensAt: null, closesAt: null, status: 'open', questions: [],
  }],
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
      const raw = localStorage.getItem(KEY) ?? localStorage.getItem('vjl-demo-db-v1');
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<Db>;
      const posts = Array.isArray(parsed.posts) ? parsed.posts : [];
      const missingContests = base.posts.filter(p => p.contestYear != null && !posts.some(x => x.id === p.id));
      return {
        user: normalizeSession(parsed.user ?? null),
        votes: parsed.votes ?? {},
        categories: mergeSeedCategories(parsed.categories, base.categories),
        posts: [...missingContests, ...posts],
        users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users.map(normalizeAccount) : base.users,
        site: parsed.site ?? base.site,
        loreWorld: parsed.loreWorld ?? base.loreWorld,
        loreCast: parsed.loreCast ?? base.loreCast,
        archives: parsed.archives ?? base.archives,
        boards: Array.isArray(parsed.boards) && parsed.boards.length ? parsed.boards : base.boards,
        threads: Array.isArray(parsed.threads) ? parsed.threads : [],
        forumPosts: Array.isArray(parsed.forumPosts) ? parsed.forumPosts : [],
        profiles: parsed.profiles ?? {},
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        polls: Array.isArray(parsed.polls) && parsed.polls.length ? parsed.polls : base.polls,
      };
    } catch { /* sin storage */ }
    return base;
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.db)); } catch { /* ignore */ } }

  async signIn() {
    const account = this.upsertUser({
      ...(this.db.users.find(u => u.uid === 'demo-user') ?? seed().users[0]),
      status: 'approved',
      role: 'admin',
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
      role: existing?.role ?? 'user',
      createdAt: existing?.createdAt ?? seededAt,
      approvedAt: persona.status === 'approved' ? existing?.approvedAt ?? seededAt : null,
      approvedBy: persona.status === 'pending' ? null : existing?.approvedBy ?? 'demo',
    });
    this.setSession(toSession(account, false));
  }
  async signInPending() { await this.signInDemo('pending'); }
  async signOut() { this.db.user = null; this.user.set(null); this.save(); }
  async getIdToken(): Promise<string> { throw new Error('Modo demo: no hay token de Firebase.'); }
  async retryRegistration() { /* el alta demo es local */ }

  async listPolls() {
    return [...this.db.polls]
      .map(poll => this.withQuestions(poll))
      .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title, 'es'));
  }
  async getPoll(id: string) {
    const poll = this.db.polls.find(item => item.id === id);
    return poll ? this.withQuestions(poll) : null;
  }
  async savePoll(poll: Poll) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const title = poll.title.trim();
    if (!title) throw new Error('La votación necesita un título.');
    const next = { ...poll, title, description: poll.description.trim(), questions: poll.questions ?? [] };
    this.db.polls = [...this.db.polls.filter(item => item.id !== poll.id), next];
    this.save();
  }
  private withQuestions(poll: Poll): Poll {
    const questions = this.db.categories
      .filter(category => !category.archived && (category.pollId ? category.pollId === poll.id : category.year === poll.year))
      .sort((a, b) => a.order - b.order)
      .map(category => ({ id: category.id, title: category.title }));
    return { ...poll, questions };
  }
  async deletePoll(id: string) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    this.db.polls = this.db.polls.map(poll => poll.id === id ? { ...poll, status: 'archived' } : poll);
    this.save();
  }
  async listCategories(y: number) { return this.db.categories.filter(c => c.year === y).sort((a, b) => a.order - b.order); }
  async saveCategory(c: Omit<Category, 'id'> & { id?: string }) {
    this.requireAdmin();
    const nominees = choiceModeOf(c) === 'text' ? [] : c.nominees.map(name => name.trim()).filter(Boolean);
    const problem = categoryWriteProblem({ ...c, nominees, choiceMode: choiceModeOf(c) });
    if (problem) throw new Error(problem);
    for (const item of c.nomineeImages ?? []) {
      if (categoryImageProblem(item.image)) throw new Error('La foto de un nominado tiene que ser un enlace https del almacenamiento del grupo.');
    }
    const id = c.id || slug(c.title);
    const existing = this.db.categories.find(x => x.id === id && x.year === c.year);
    if (!c.id && existing) throw new Error('Ya existe una categoría con ese título en este año.');
    const next: Category = { ...c, id, nominees, choiceMode: choiceModeOf(c) };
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
    const index = this.db.categories.findIndex(c => c.year === y && c.id === id);
    const current = this.db.categories[index];
    if (!current) throw new Error('No existe esa categoría.');
    const next = [...this.db.categories];
    next[index] = { ...current, archived: true, open: false };
    this.db.categories = next;
    this.save();
  }

  async myVotes(y: number) {
    const current = this.user();
    if (!current) return {};
    return Object.fromEntries(
      Object.values(this.db.votes).filter(v => v.year === y && v.uid === current.uid).map(v => {
        const choices = voteChoices(v);
        return [v.categoryId, v.displayName?.trim() ? [...choices, v.displayName.trim()] : choices];
      }),
    );
  }
  async castVote(y: number, categoryId: string, nominees: string | string[], signature?: CommentSignature) {
    const current = this.requireApproved();
    const id = voteId(y, categoryId, current.uid);
    if (this.db.votes[id]) throw new AlreadyVotedError();
    const cat = this.db.categories.find(c => c.id === categoryId && c.year === y);
    if (!cat || !categoryIsOpen(cat, this.pollFor(cat))) throw new Error('Esta encuesta ya cerró.');
    if (choiceModeOf(cat) === 'text') {
      const text = (Array.isArray(nominees) ? nominees[0] ?? '' : nominees).trim();
      const problem = commentProblem(text);
      if (problem) throw new Error(problem);
      const showName = signature?.showName === true;
      const displayName = (showName ? current.nickname : signature?.displayName ?? '').trim();
      const nameProblem = displayNameProblem(displayName);
      if (nameProblem) throw new Error(nameProblem);
      this.db.votes = {
        ...this.db.votes,
        [id]: { year: y, categoryId, uid: current.uid, nominee: '', text, displayName, showName, createdAt: Date.now() },
      };
      this.save();
      return;
    }
    const picks = uniqueChoices(nominees);
    if (!picks.length) throw new Error('Elige al menos una opción.');
    if (choiceModeOf(cat) === 'single' && picks.length !== 1) throw new Error('Esta pregunta admite una sola opción.');
    for (const name of picks) {
      if (!cat.nominees.includes(name)) throw new Error('Ese nominado no está en la categoría.');
    }
    this.db.votes = {
      ...this.db.votes,
      [id]: { year: y, categoryId, uid: current.uid, nominee: picks[0], ...(picks.length > 1 ? { nominees: picks } : {}), createdAt: Date.now() },
    };
    this.save();
  }
  async tally(y: number, categoryId: string): Promise<VoteResult[]> {
    const cat = this.db.categories.find(c => c.id === categoryId && c.year === y);
    const counts: Record<string, number> = {};
    for (const vote of Object.values(this.db.votes)) {
      if (vote.year === y && vote.categoryId === categoryId) {
        for (const name of voteChoices(vote)) counts[name] = (counts[name] ?? 0) + 1;
      }
    }
    return tallyFrom(cat?.nominees ?? [], counts);
  }
  async listComments(y: number, categoryId: string): Promise<PublicComment[]> {
    const cat = this.db.categories.find(c => c.id === categoryId && c.year === y);
    if (!cat || categoryIsOpen(cat, this.pollFor(cat)) || choiceModeOf(cat) !== 'text') return [];
    return Object.values(this.db.votes)
      .filter(vote => vote.year === y && vote.categoryId === categoryId && vote.text?.trim())
      .map(vote => ({ text: vote.text!.trim(), displayName: vote.displayName?.trim() || 'Anónimo' }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es') || a.text.localeCompare(b.text, 'es'));
  }

  async listPosts() { return [...this.db.posts].sort((a, b) => b.createdAt - a.createdAt); }
  async getPost(id: string) { return this.db.posts.find(p => p.id === id) ?? null; }
  async createPost(p: PostDraft) {
    const current = this.requireStaff();
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const { image, contestYear, template, ...rest } = p;
    if (contestYear != null && template !== 'awards-results') {
      if (!Number.isInteger(contestYear) || contestYear < 2000 || contestYear > 2100) throw new Error('Año de premios inválido.');
      const id = contestPostId(contestYear);
      const prev = this.db.posts.find(x => x.id === id);
      const next: Post = {
        ...rest, id, contestYear, template: template ?? null,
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
    this.db.posts = [...this.db.posts, {
      ...rest, ...(image ? { image } : {}), id, authorUid: current.uid, authorName: authorLabel(current), createdAt: Date.now(),
      contestYear: contestYear ?? null, template: template ?? null,
    }];
    this.save();
    return id;
  }
  async updatePost(id: string, p: PostDraft) {
    this.requireStaff();
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const prev = this.db.posts.find(x => x.id === id);
    if (!prev) throw new Error('Ese post no existe.');
    const { image, contestYear, template, ...rest } = p;
    const next: Post = { ...prev, ...rest, contestYear: contestYear ?? null, template: template ?? null };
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
  async setUserRole(uid: string, role: UserRole) {
    const me = this.requireAdmin();
    if (me.uid === uid) throw new Error('No puedes cambiar tu propio rol.');
    const index = this.db.users.findIndex(u => u.uid === uid);
    const current = this.db.users[index];
    if (!current) throw new Error('Esa cuenta no existe.');
    const users = [...this.db.users];
    users[index] = { ...current, role };
    this.db.users = users;
    this.save();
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

  async getSiteConfig() { return structuredClone(this.db.site); }
  async saveSiteConfig(config: SiteConfig) {
    const me = this.requireAdmin();
    this.db.site = { ...config, updatedAt: Date.now(), updatedBy: me.uid };
    this.save();
  }
  async getLoreWorld() { return structuredClone(this.db.loreWorld); }
  async saveLoreWorld(world: LoreWorld) {
    this.requireStaff();
    this.db.loreWorld = world;
    this.save();
  }
  async getLoreCast() { return structuredClone(this.db.loreCast); }
  async saveLoreCast(cast: LoreCast) {
    this.requireStaff();
    this.db.loreCast = cast;
    this.save();
  }
  async getAwardsArchive(year: number) { return this.db.archives[String(year)] ? structuredClone(this.db.archives[String(year)]) : null; }
  async saveAwardsArchive(archive: AwardsArchive) {
    this.requireAdmin();
    this.db.archives = { ...this.db.archives, [String(archive.year)]: archive };
    this.save();
  }

  async listBoards() {
    const me = this.user();
    if (me && canParticipate(me)) this.ensureProfile(me);
    return [...this.db.boards].sort((a, b) => a.order - b.order);
  }
  async saveBoard(board: ForumBoard) {
    this.requireAdmin();
    this.db.boards = [...this.db.boards.filter(b => b.id !== board.id), board];
    this.save();
  }
  async deleteBoard(id: string) {
    this.requireAdmin();
    this.db.boards = this.db.boards.filter(b => b.id !== id);
    this.save();
  }
  async listThreads(boardId: string) {
    this.requireForum();
    const staff = this.user()?.isStaff;
    return this.db.threads
      .filter(t => t.boardId === boardId && (staff || !t.hidden))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastPostAt - a.lastPostAt);
  }
  async getThread(id: string) {
    this.requireForum();
    const thread = this.db.threads.find(t => t.id === id) ?? null;
    if (thread?.hidden && !this.user()?.isStaff) return null;
    return thread;
  }
  async listThreadPosts(threadId: string) {
    this.requireForum();
    const staff = this.user()?.isStaff;
    return this.db.forumPosts.filter(p => p.threadId === threadId && (staff || !p.hidden)).sort((a, b) => a.createdAt - b.createdAt);
  }
  async createThread(input: { boardId: string; title: string; body: string; tags: string[] }) {
    const me = this.requireForumWriter();
    const title = input.title.trim();
    const body = input.body.trim();
    if (title.length < 3 || title.length > 120) throw new Error('El título tiene que tener entre 3 y 120 caracteres.');
    if (!body || body.length > 5000) throw new Error('El mensaje tiene que tener entre 1 y 5 000 caracteres.');
    if (!this.db.boards.some(b => b.id === input.boardId)) throw new Error('Ese tablero no existe.');
    this.ensureProfile(me);
    const now = Date.now();
    const threadId = `t-${now.toString(36)}`;
    const postId = `m-${now.toString(36)}`;
    this.db.threads = [...this.db.threads, {
      id: threadId, boardId: input.boardId, title, tags: input.tags, authorUid: me.uid,
      createdAt: now, lastPostAt: now, lastPostId: postId, lastAuthorUid: me.uid,
      replyCount: 0, pinned: false, locked: false, hidden: false,
    }];
    this.db.forumPosts = [...this.db.forumPosts, {
      id: postId, threadId, boardId: input.boardId, authorUid: me.uid, body, createdAt: now, editedAt: null, hidden: false, quote: null,
    }];
    this.bumpProfile(me.uid, now);
    this.save();
    return threadId;
  }
  async reply(threadId: string, body: string, quote?: { author: string; excerpt: string } | null) {
    const me = this.requireForumWriter();
    const thread = this.db.threads.find(t => t.id === threadId);
    if (!thread || thread.hidden) throw new Error('Ese tema no existe.');
    if (thread.locked) throw new Error('Este tema está cerrado.');
    const text = body.trim();
    if (!text || text.length > 5000) throw new Error('El mensaje tiene que tener entre 1 y 5 000 caracteres.');
    this.ensureProfile(me);
    const profile = this.db.profiles[me.uid];
    if (profile?.lastPostAt && Date.now() - profile.lastPostAt < 30_000) throw new Error('Espera 30 segundos antes de volver a escribir.');
    const now = Date.now();
    const postId = `m-${now.toString(36)}`;
    this.db.forumPosts = [...this.db.forumPosts, {
      id: postId, threadId, boardId: thread.boardId, authorUid: me.uid, body: text, createdAt: now, editedAt: null, hidden: false, quote: quote ?? null,
    }];
    this.db.threads = this.db.threads.map(t => t.id === threadId
      ? { ...t, replyCount: t.replyCount + 1, lastPostAt: now, lastPostId: postId, lastAuthorUid: me.uid }
      : t);
    this.bumpProfile(me.uid, now);
    this.save();
  }
  async editPost(postId: string, body: string) {
    const me = this.requireForumWriter();
    const post = this.db.forumPosts.find(p => p.id === postId);
    if (!post || post.authorUid !== me.uid) throw new Error('Solo puedes editar tus mensajes.');
    const text = body.trim();
    if (!text || text.length > 5000) throw new Error('El mensaje tiene que tener entre 1 y 5 000 caracteres.');
    this.db.forumPosts = this.db.forumPosts.map(p => p.id === postId ? { ...p, body: text, editedAt: Date.now() } : p);
    this.save();
  }
  async moderateThread(id: string, patch: Partial<Pick<ForumThread, 'pinned' | 'locked' | 'hidden' | 'boardId' | 'title' | 'tags'>>) {
    this.requireStaff();
    if (!this.db.threads.some(t => t.id === id)) throw new Error('Ese tema no existe.');
    this.db.threads = this.db.threads.map(t => t.id === id ? { ...t, ...patch } : t);
    this.save();
  }
  async hidePost(postId: string, hidden: boolean) {
    this.requireStaff();
    this.db.forumPosts = this.db.forumPosts.map(p => p.id === postId ? { ...p, hidden } : p);
    this.save();
  }
  async deleteThread(id: string) {
    this.requireAdmin();
    this.db.threads = this.db.threads.filter(t => t.id !== id);
    this.db.forumPosts = this.db.forumPosts.filter(p => p.threadId !== id);
    this.save();
  }
  async getPublicProfile(uid: string) {
    if (this.db.profiles[uid]) return structuredClone(this.db.profiles[uid]);
    const account = this.db.users.find(u => u.uid === uid);
    if (!account) return null;
    return {
      uid, nickname: account.nickname.trim() || account.displayName, role: account.role, photoURL: account.photoURL,
      signature: '', title: '', birthdayMD: account.birthday ? account.birthday.slice(5) : null, joinedAt: account.createdAt,
      postCount: 0, lastPostAt: null, groupId: null,
    };
  }
  async savePublicProfile(input: { signature: string; birthdayMD: string | null; groupId?: string | null }) {
    const me = this.requireForum();
    this.ensureProfile(me);
    const signature = input.signature.trim().slice(0, 200);
    this.db.profiles = { ...this.db.profiles, [me.uid]: { ...this.db.profiles[me.uid], signature, birthdayMD: input.birthdayMD, groupId: input.groupId?.trim() || null } };
    this.save();
  }
  async reportPost(postId: string, threadId: string, reason: string) {
    const me = this.requireForumWriter();
    const text = reason.trim();
    if (!text || text.length > 300) throw new Error('El motivo tiene que tener entre 1 y 300 caracteres.');
    this.db.reports = [...this.db.reports, {
      id: `r-${Date.now().toString(36)}`, postId, threadId, reporterUid: me.uid, reason: text, createdAt: Date.now(), status: 'open',
    }];
    this.save();
  }
  async listReports() {
    this.requireStaff();
    return this.db.reports.filter(r => r.status === 'open');
  }
  async resolveReport(id: string) {
    this.requireStaff();
    this.db.reports = this.db.reports.map(r => r.id === id ? { ...r, status: 'done' } : r);
    this.save();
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
  private requireStaff() { const u = this.requireUser(); if (!u.isStaff) throw new Error('Solo el equipo editorial.'); return u; }
  private requireForum() {
    const u = this.requireUser();
    if (!canParticipate(u)) throw new PendingAccountError();
    return u;
  }
  private requireForumWriter() {
    const u = this.requireApproved();
    return u;
  }
  private ensureProfile(me: AppUser) {
    if (this.db.profiles[me.uid]) return;
    this.db.profiles = {
      ...this.db.profiles,
      [me.uid]: {
        uid: me.uid, nickname: me.nickname.trim() || me.displayName, role: me.role, photoURL: me.photoURL,
        signature: '', title: '', birthdayMD: me.birthday ? me.birthday.slice(5) : null, joinedAt: Date.now(),
        postCount: 0, lastPostAt: null,
      },
    };
  }
  private pollFor(category: Category): Poll | null {
    const match = category.pollId
      ? this.db.polls.find(poll => poll.id === category.pollId)
      : this.db.polls.find(poll => poll.year === category.year);
    return match ?? null;
  }
  private bumpProfile(uid: string, now: number) {
    const current = this.db.profiles[uid];
    if (!current) return;
    this.db.profiles = { ...this.db.profiles, [uid]: { ...current, postCount: current.postCount + 1, lastPostAt: now } };
  }
}

const DEMO_PERSONAS: Record<DemoPersona, { uid: string; displayName: string; email: string; status: AccountStatus }> = {
  pending: { uid: 'user-kevin', displayName: 'Kevin', email: 'kevin@example.com', status: 'pending' },
  rejected: { uid: 'user-yohane', displayName: 'Yohane', email: 'yohane@example.com', status: 'rejected' },
  member: { uid: 'user-ralex', displayName: 'Ralex', email: 'ralex@example.com', status: 'approved' },
};

function mergeSeedCategories(stored: Category[] | undefined, seeded: Category[]): Category[] {
  if (!Array.isArray(stored) || stored.length === 0) return seeded;
  const refreshed = stored.map(item => {
    const seed = seeded.find(candidate => candidate.id === item.id && candidate.year === item.year);
    return seed?.choiceMode === 'text' ? { ...item, title: seed.title, description: seed.description, choiceMode: 'text' as const, nominees: [] } : item;
  });
  const missing = seeded.filter(seed => !refreshed.some(item => item.id === seed.id && item.year === seed.year));
  return [...refreshed, ...missing];
}

function uniqueChoices(nominees: string | string[]): string[] {
  const list = (Array.isArray(nominees) ? nominees : [nominees]).map(n => n.trim()).filter(Boolean);
  return [...new Set(list)];
}

function toSession(account: UserAccount, rootAdmin: boolean): AppUser {
  const role: UserRole = rootAdmin ? 'admin' : account.role;
  const approved = rootAdmin || account.status === 'approved';
  return {
    uid: account.uid,
    displayName: account.displayName,
    nickname: account.nickname,
    birthday: account.birthday,
    email: account.email,
    photoURL: account.photoURL,
    isAdmin: rootAdmin || (approved && role === 'admin'),
    isStaff: rootAdmin || (approved && (role === 'admin' || role === 'editor')),
    role,
    status: rootAdmin ? 'approved' : account.status,
    registrationError: null,
  };
}

function normalizeSession(user: AppUser | null): AppUser | null {
  if (!user) return null;
  const isAdmin = !!user.isAdmin;
  const role: UserRole = user.role === 'admin' || user.role === 'editor' || user.role === 'user' ? user.role : (isAdmin ? 'admin' : 'user');
  const status = user.status ?? (isAdmin ? 'approved' : 'pending');
  return {
    uid: user.uid,
    displayName: user.displayName,
    nickname: typeof user.nickname === 'string' ? user.nickname : user.displayName,
    birthday: storedBirthday(user.birthday),
    email: user.email ?? null,
    photoURL: user.photoURL ?? null,
    isAdmin,
    isStaff: user.isStaff ?? isAdmin,
    role,
    status: isAdmin ? 'approved' : status,
    registrationError: user.registrationError ?? null,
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
    role: raw.role === 'admin' || raw.role === 'editor' || raw.role === 'user' ? raw.role : 'user',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : seededAt,
    approvedAt: typeof raw.approvedAt === 'number' ? raw.approvedAt : null,
    approvedBy: typeof raw.approvedBy === 'string' ? raw.approvedBy : null,
  };
}
