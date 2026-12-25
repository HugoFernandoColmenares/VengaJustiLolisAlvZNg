import { signal } from '@angular/core';
import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  DocumentData, Firestore, addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, increment, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch, initializeFirestore, persistentLocalCache,
} from 'firebase/firestore';
import {
  AlreadyVotedError, MissingNicknameError, PendingAccountError, authorLabel, birthdayProblem, canParticipate,
  categoryImageProblem, categoryIsOpen, categoryWriteProblem, choiceModeOf, cleanBirthday, commentProblem, contestPostId, displayNameProblem, firestoreErrorText,
  hasNickname, nicknameProblem, postProblem, slug, tallyFrom, voteChoices, voteId,
} from '../../awards/domain';
import { PostDraft } from '../../editorial/editorial.port';
import { DEFAULT_FORUM_BOARDS, DEFAULT_SITE } from '../../site/site-defaults';
import { Backend } from './backend';
import {
  AccountStatus, AppUser, AwardsArchive, Category, ForumBoard, ForumPost, ForumReport, ForumThread, LoreCast, LoreWorld,
  CommentSignature, NomineeImage, Poll, PollStatus, Post, PublicComment, PublicProfile, SiteConfig, UserAccount, UserRole, VoteResult,
} from './models';

type FirebaseConfig = Record<string, string>;

/**
 * Backend real: Firebase Auth (Google) + Firestore. Plan Spark (gratis).
 * Colecciones: users, categories, votes, tallies, posts, post_drafts, admins, site_config, lore, awards_archive, foro.
 */
export class FirebaseBackend implements Backend {
  readonly kind = 'firebase' as const;
  readonly user = signal<AppUser | null>(null);
  readonly ready = signal(false);
  private readonly readyPromise: Promise<void>;
  private markReady!: () => void;
  private app: FirebaseApp;
  private auth: Auth;
  private db: Firestore;
  private lastAccount: User | null = null;

  constructor(config: FirebaseConfig) {
    this.readyPromise = new Promise(resolve => { this.markReady = resolve; });
    this.app = initializeApp(config);
    this.auth = getAuth(this.app);
    this.db = initializeFirestore(this.app, { localCache: persistentLocalCache() });
    onAuthStateChanged(this.auth, async account => {
      try {
        this.lastAccount = account;
        if (!account) {
          this.user.set(null);
          return;
        }
        await this.refreshSession(account);
      } finally {
        if (!this.ready()) {
          this.ready.set(true);
          this.markReady();
        }
      }
    });
  }

  whenReady() { return this.readyPromise; }
  async signIn() { await signInWithPopup(this.auth, new GoogleAuthProvider()); }
  async signOut() { await signOut(this.auth); }
  async getIdToken(forceRefresh = false) {
    const current = this.auth.currentUser;
    if (!current) throw new Error('Inicia sesión primero.');
    return current.getIdToken(forceRefresh);
  }
  async retryRegistration() {
    const account = this.auth.currentUser ?? this.lastAccount;
    if (!account) throw new Error('Inicia sesión primero.');
    await this.refreshSession(account);
    if (this.user()?.registrationError) throw new Error(this.user()!.registrationError!);
  }

  async listPolls() {
    const categories = (await getDocs(collection(this.db, 'categories'))).docs.map(item => asCategory(item.id, item.data()));
    try {
      const pollSnap = await getDocs(collection(this.db, 'polls'));
      const polls = pollSnap.docs.map(item => withQuestions(asPoll(item.id, item.data()), categories))
        .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title, 'es'));
      if (polls.length) return polls;
    } catch { /* las reglas viejas todavía no exponen polls */ }
    const years = [...new Set(categories.map(item => item.year).filter(year => year >= 2000))];
    return years.sort((a, b) => b - a).map(year => withQuestions(synthesizedPoll(year), categories));
  }
  async getPoll(id: string) {
    try {
      const snap = await getDoc(doc(this.db, 'polls', id));
      if (snap.exists()) return withQuestions(asPoll(snap.id, snap.data()), await this.listCategories(asPoll(snap.id, snap.data()).year));
    } catch { /* respaldo por año */ }
    const year = Number(id.replace(/^premios-/, ''));
    if (year < 2000) return null;
    return withQuestions(synthesizedPoll(year), await this.listCategories(year));
  }
  async savePoll(poll: Poll) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const title = poll.title.trim();
    if (!title || title.length > 140) throw new Error('El título de la votación tiene que tener entre 1 y 140 caracteres.');
    await setDoc(doc(this.db, 'polls', poll.id), {
      title,
      description: poll.description.trim().slice(0, 2000),
      year: poll.year,
      opensAt: poll.opensAt,
      closesAt: poll.closesAt,
      status: poll.status,
      questionIds: poll.questions.map(question => question.id),
    });
  }
  async deletePoll(id: string) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    await updateDoc(doc(this.db, 'polls', id), { status: 'archived' });
  }

  async listCategories(year: number) {
    const snap = await getDocs(query(collection(this.db, 'categories'), where('year', '==', year)));
    return snap.docs.map(item => asCategory(item.id, item.data())).sort((a, b) => a.order - b.order);
  }
  async saveCategory(c: Omit<Category, 'id'> & { id?: string }) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const nominees = choiceModeOf(c) === 'text' ? [] : c.nominees.map(name => name.trim()).filter(Boolean);
    const problem = categoryWriteProblem({ ...c, nominees, choiceMode: choiceModeOf(c) });
    if (problem) throw new Error(problem);
    for (const item of c.nomineeImages ?? []) {
      if (categoryImageProblem(item.image)) throw new Error('La foto de un nominado tiene que ser un enlace https del almacenamiento del grupo.');
    }
    const id = c.id || slug(c.title);
    const ref = doc(this.db, 'categories', `${c.year}_${id}`);
    if (!c.id && (await getDoc(ref)).exists()) throw new Error('Ya existe una categoría con ese título en este año.');
    const { id: _ignored, ...fields } = c;
    await setDoc(ref, {
      ...fields,
      nominees,
      slug: id,
      choiceMode: choiceModeOf(c),
    });
  }
  async setCategoryOpen(year: number, id: string, open: boolean) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    await updateDoc(doc(this.db, 'categories', `${year}_${id}`), { open });
  }
  async deleteCategory(year: number, id: string) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const ref = doc(this.db, 'categories', `${year}_${id}`);
    if (!(await getDoc(ref)).exists()) throw new Error('No existe esa categoría.');
    await updateDoc(ref, { archived: true, open: false });
  }

  async myVotes(year: number) {
    const current = this.user();
    if (!current) return {};
    const snap = await getDocs(query(collection(this.db, 'votes'), where('uid', '==', current.uid), where('year', '==', year)));
    const mine: Record<string, string[]> = {};
    snap.docs.forEach(item => {
      const choice = asChoice(item.data());
      if (choice) mine[choice.categoryId] = choice.displayName ? [...choice.nominees, choice.displayName] : choice.nominees;
    });
    return mine;
  }

  async castVote(year: number, categoryId: string, nominees: string | string[], signature?: CommentSignature) {
    const current = this.user();
    if (!current) throw new Error('Inicia sesión primero.');
    if (!hasNickname(current)) throw new MissingNicknameError();
    if (!canParticipate(current)) throw new PendingAccountError();
    const catSnap = await getDoc(doc(this.db, 'categories', `${year}_${categoryId}`));
    if (!catSnap.exists()) throw new Error('Esa categoría no existe.');
    const cat = asCategory(catSnap.id, catSnap.data());
    if (!categoryIsOpen(cat, await this.pollFor(cat))) throw new Error('Esta encuesta ya cerró.');
    const tallyId = `${year}_${categoryId}`;
    const voteRef = doc(this.db, 'votes', voteId(year, categoryId, current.uid));
    if (choiceModeOf(cat) === 'text') {
      const text = (Array.isArray(nominees) ? nominees[0] ?? '' : nominees).trim();
      const problem = commentProblem(text);
      if (problem) throw new Error(problem);
      const showName = signature?.showName === true;
      const displayName = (showName ? current.nickname : signature?.displayName ?? '').trim();
      const nameProblem = displayNameProblem(displayName);
      if (nameProblem) throw new Error(nameProblem);
      await runTransaction(this.db, async tx => {
        if ((await tx.get(voteRef)).exists()) throw new AlreadyVotedError();
        tx.set(voteRef, { year, categoryId, uid: current.uid, nominee: '', text, displayName, showName, createdAt: serverTimestamp() });
        tx.set(doc(this.db, 'tallies', tallyId, 'comments', current.uid), { text, displayName });
      });
      return;
    }
    const picks = uniqueChoices(nominees);
    if (!picks.length) throw new Error('Elige al menos una opción.');
    if (choiceModeOf(cat) === 'single' && picks.length !== 1) throw new Error('Esta pregunta admite una sola opción.');
    for (const name of picks) {
      if (!cat.nominees.includes(name)) throw new Error('Ese nominado no está en la categoría.');
    }
    await runTransaction(this.db, async tx => {
      if ((await tx.get(voteRef)).exists()) throw new AlreadyVotedError();
      tx.set(voteRef, {
        year, categoryId, uid: current.uid, nominee: picks[0],
        ...(picks.length > 1 || choiceModeOf(cat) === 'multiple' ? { nominees: picks } : {}),
        createdAt: serverTimestamp(),
      });
      for (const name of picks) {
        tx.set(doc(this.db, 'tallies', tallyId, 'counts', name), { n: increment(1) }, { merge: true });
      }
    });
  }
  async tally(year: number, categoryId: string): Promise<VoteResult[]> {
    const tallyId = `${year}_${categoryId}`;
    const category = await getDoc(doc(this.db, 'categories', tallyId));
    const nominees = category.exists() ? stringList(category.data()['nominees']) : [];
    const legacy = await getDoc(doc(this.db, 'tallies', tallyId));
    const counts = numberMap(legacy.data()?.['counts']);
    const parts = await getDocs(collection(this.db, 'tallies', tallyId, 'counts'));
    parts.forEach(part => {
      const extra = part.data()['n'];
      if (typeof extra === 'number') counts[part.id] = (counts[part.id] ?? 0) + extra;
    });
    return tallyFrom(nominees, counts);
  }
  async listComments(year: number, categoryId: string): Promise<PublicComment[]> {
    const tallyId = `${year}_${categoryId}`;
    const category = await getDoc(doc(this.db, 'categories', tallyId));
    if (!category.exists()) return [];
    const categoryData = asCategory(category.id, category.data());
    if (categoryIsOpen(categoryData, await this.pollFor(categoryData))) return [];
    const snap = await getDocs(collection(this.db, 'tallies', tallyId, 'comments'));
    return snap.docs
      .map(item => ({
        text: typeof item.data()['text'] === 'string' ? item.data()['text'].trim() : '',
        displayName: typeof item.data()['displayName'] === 'string' && item.data()['displayName'].trim()
          ? item.data()['displayName'].trim()
          : 'Anónimo',
      }))
      .filter(item => item.text)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es') || a.text.localeCompare(b.text, 'es'));
  }

  async listPosts() {
    const snap = await getDocs(query(collection(this.db, 'posts'), orderBy('createdAt', 'desc')));
    return snap.docs.map(item => asPost(item.id, item.data()));
  }
  async getPost(id: string) {
    const snap = await getDoc(doc(this.db, 'posts', id));
    return snap.exists() ? asPost(snap.id, snap.data()) : null;
  }
  async createPost(p: PostDraft) {
    const current = this.user();
    if (!current?.isStaff) throw new Error('Solo el equipo editorial.');
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const { image, contestYear, template, ...rest } = p;
    if (contestYear != null && template !== 'awards-results') {
      if (!Number.isInteger(contestYear) || contestYear < 2000 || contestYear > 2100) throw new Error('Año de premios inválido.');
      const id = contestPostId(contestYear);
      const ref = doc(this.db, 'posts', id);
      const prev = await getDoc(ref);
      const prevData = prev.data();
      const prevImage = typeof prevData?.['image'] === 'string' ? prevData['image'] : null;
      await setDoc(ref, {
        ...rest,
        contestYear,
        template: template ?? null,
        authorUid: typeof prevData?.['authorUid'] === 'string' ? prevData['authorUid'] : current.uid,
        authorName: typeof prevData?.['authorName'] === 'string' ? prevData['authorName'] : authorLabel(current),
        createdAt: typeof prevData?.['createdAt'] === 'number' ? prevData['createdAt'] : Date.now(),
        ...(image ? { image } : prevImage ? { image: prevImage } : {}),
      });
      return id;
    }
    const created = await addDoc(collection(this.db, 'posts'), {
      ...rest, authorUid: current.uid, authorName: authorLabel(current), createdAt: Date.now(),
      contestYear: contestYear ?? null, template: template ?? null,
      ...(image ? { image } : {}),
    });
    return created.id;
  }
  async updatePost(id: string, p: PostDraft) {
    if (!this.user()?.isStaff) throw new Error('Solo el equipo editorial.');
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const ref = doc(this.db, 'posts', id);
    if (!(await getDoc(ref)).exists()) throw new Error('Ese post no existe.');
    const { image, contestYear, template, ...rest } = p;
    await updateDoc(ref, {
      ...rest,
      contestYear: contestYear ?? null,
      template: template ?? null,
      ...(image ? { image } : { image: deleteField() }),
    });
  }
  async deletePost(id: string) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const ref = doc(this.db, 'posts', id);
    if (!(await getDoc(ref)).exists()) throw new Error('Ese post no existe.');
    await deleteDoc(ref);
  }

  async listUsers() {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const snap = await getDocs(collection(this.db, 'users'));
    return snap.docs.map(item => asAccount(item.id, item.data())).sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
  }
  async setUserStatus(uid: string, status: AccountStatus) {
    const me = this.user();
    if (!me?.isAdmin) throw new Error('Solo admins.');
    await updateDoc(doc(this.db, 'users', uid), {
      status,
      approvedAt: status === 'approved' ? Date.now() : null,
      approvedBy: status === 'pending' ? null : me.uid,
    });
    if (me.uid === uid) this.user.set({ ...me, status: 'approved' });
  }
  async setUserRole(uid: string, role: UserRole) {
    const me = this.user();
    if (!me?.isAdmin) throw new Error('Solo admins.');
    if (me.uid === uid) throw new Error('No puedes cambiar tu propio rol.');
    await updateDoc(doc(this.db, 'users', uid), { role });
  }
  async updateProfile(input: { nickname: string; birthday: string | null }) {
    const me = this.user();
    if (!me) throw new Error('Inicia sesión primero.');
    const account = this.auth.currentUser;
    if (account) await this.ensureAccount(account);
    const nickname = input.nickname.trim();
    const nameProblem = nicknameProblem(nickname);
    if (nameProblem) throw new Error(nameProblem);
    const birthday = cleanBirthday(input.birthday);
    const dateProblem = birthdayProblem(birthday);
    if (dateProblem) throw new Error(dateProblem);
    try {
      await updateDoc(doc(this.db, 'users', me.uid), { nickname, birthday });
    } catch (error: unknown) {
      throw new Error(firestoreErrorText(error, 'No se pudo guardar la cuenta.'));
    }
    this.user.set({ ...me, nickname, birthday, registrationError: null });
  }

  async getSiteConfig(): Promise<SiteConfig> {
    try {
      const snap = await getDoc(doc(this.db, 'site_config', 'main'));
      return snap.exists() ? asSite(snap.data()) : structuredClone(DEFAULT_SITE);
    } catch {
      return structuredClone(DEFAULT_SITE);
    }
  }
  async saveSiteConfig(config: SiteConfig) {
    const me = this.user();
    if (!me?.isAdmin) throw new Error('Solo admins.');
    await setDoc(doc(this.db, 'site_config', 'main'), { ...config, updatedAt: Date.now(), updatedBy: me.uid });
  }
  async getLoreWorld(): Promise<LoreWorld> {
    try {
      const snap = await getDoc(doc(this.db, 'lore', 'world'));
      return snap.exists() ? asWorld(snap.data()) : emptyWorld();
    } catch {
      return emptyWorld();
    }
  }
  async saveLoreWorld(world: LoreWorld) {
    if (!this.user()?.isStaff) throw new Error('Solo el equipo editorial.');
    await setDoc(doc(this.db, 'lore', 'world'), world);
  }
  async getLoreCast(): Promise<LoreCast> {
    try {
      const snap = await getDoc(doc(this.db, 'lore', 'cast'));
      return snap.exists() ? asCast(snap.data()) : { characters: [], factions: [] };
    } catch {
      return { characters: [], factions: [] };
    }
  }
  async saveLoreCast(cast: LoreCast) {
    if (!this.user()?.isStaff) throw new Error('Solo el equipo editorial.');
    await setDoc(doc(this.db, 'lore', 'cast'), cast);
  }
  async getAwardsArchive(year: number): Promise<AwardsArchive | null> {
    try {
      const snap = await getDoc(doc(this.db, 'awards_archive', String(year)));
      if (snap.exists()) return asArchive(year, snap.data());
    } catch { /* respaldo */ }
    return null;
  }
  async saveAwardsArchive(archive: AwardsArchive) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    await setDoc(doc(this.db, 'awards_archive', String(archive.year)), archive);
  }

  async listBoards(): Promise<ForumBoard[]> {
    const me = this.user();
    if (me && canParticipate(me)) {
      try { await this.ensurePublicProfile(me); } catch { /* el foro sigue si el perfil no se pudo crear */ }
    }
    try {
      const snap = await getDocs(collection(this.db, 'forum_boards'));
      const boards = snap.docs.map(item => asBoard(item.id, item.data())).sort((a, b) => a.order - b.order);
      return boards.length ? boards : structuredClone(DEFAULT_FORUM_BOARDS);
    } catch {
      return structuredClone(DEFAULT_FORUM_BOARDS);
    }
  }
  async saveBoard(board: ForumBoard) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const { id, ...rest } = board;
    await setDoc(doc(this.db, 'forum_boards', id), rest);
  }
  async deleteBoard(id: string) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    await deleteDoc(doc(this.db, 'forum_boards', id));
  }
  async listThreads(boardId: string) {
    this.requireForum();
    const staff = this.user()?.isStaff;
    const threads = collection(this.db, 'forum_threads');
    const snap = await getDocs(staff
      ? query(threads, where('boardId', '==', boardId))
      : query(threads, where('boardId', '==', boardId), where('hidden', '==', false)));
    return snap.docs.map(item => asThread(item.id, item.data()))
      .filter(t => staff || !t.hidden)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastPostAt - a.lastPostAt);
  }
  async getThread(id: string) {
    this.requireForum();
    const snap = await getDoc(doc(this.db, 'forum_threads', id));
    if (!snap.exists()) return null;
    const thread = asThread(snap.id, snap.data());
    if (thread.hidden && !this.user()?.isStaff) return null;
    return thread;
  }
  async listThreadPosts(threadId: string) {
    this.requireForum();
    const staff = this.user()?.isStaff;
    const posts = collection(this.db, 'forum_posts');
    const snap = await getDocs(staff
      ? query(posts, where('threadId', '==', threadId))
      : query(posts, where('threadId', '==', threadId), where('hidden', '==', false)));
    return snap.docs.map(item => asForumPost(item.id, item.data()))
      .filter(p => staff || !p.hidden)
      .sort((a, b) => a.createdAt - b.createdAt);
  }
  async createThread(input: { boardId: string; title: string; body: string; tags: string[] }) {
    const me = this.requireForumWriter();
    const title = input.title.trim();
    const body = input.body.trim();
    if (title.length < 3 || title.length > 120) throw new Error('El título tiene que tener entre 3 y 120 caracteres.');
    if (!body || body.length > 5000) throw new Error('El mensaje tiene que tener entre 1 y 5 000 caracteres.');
    await this.ensurePublicProfile(me);
    const threadRef = doc(collection(this.db, 'forum_threads'));
    const postRef = doc(collection(this.db, 'forum_posts'));
    const batch = writeBatch(this.db);
    batch.set(threadRef, {
      boardId: input.boardId, title, tags: input.tags, authorUid: me.uid,
      createdAt: serverTimestamp(), lastPostAt: serverTimestamp(), lastPostId: postRef.id, lastAuthorUid: me.uid,
      replyCount: 0, pinned: false, locked: false, hidden: false,
    });
    batch.set(postRef, {
      threadId: threadRef.id, boardId: input.boardId, authorUid: me.uid, body, createdAt: serverTimestamp(), hidden: false,
    });
    batch.update(doc(this.db, 'public_profiles', me.uid), { postCount: increment(1), lastPostAt: serverTimestamp() });
    await batch.commit();
    return threadRef.id;
  }
  async reply(threadId: string, body: string, quote?: { author: string; excerpt: string } | null) {
    const me = this.requireForumWriter();
    const text = body.trim();
    if (!text || text.length > 5000) throw new Error('El mensaje tiene que tener entre 1 y 5 000 caracteres.');
    const thread = await this.getThread(threadId);
    if (!thread) throw new Error('Ese tema no existe.');
    if (thread.locked) throw new Error('Este tema está cerrado.');
    await this.ensurePublicProfile(me);
    const postRef = doc(collection(this.db, 'forum_posts'));
    const batch = writeBatch(this.db);
    batch.set(postRef, {
      threadId, boardId: thread.boardId, authorUid: me.uid, body: text, createdAt: serverTimestamp(), hidden: false,
      ...(quote ? { quote } : {}),
    });
    batch.update(doc(this.db, 'forum_threads', threadId), {
      replyCount: increment(1), lastPostAt: serverTimestamp(), lastPostId: postRef.id, lastAuthorUid: me.uid,
    });
    batch.update(doc(this.db, 'public_profiles', me.uid), { postCount: increment(1), lastPostAt: serverTimestamp() });
    await batch.commit();
  }
  async editPost(postId: string, body: string) {
    const me = this.requireForumWriter();
    const text = body.trim();
    if (!text || text.length > 5000) throw new Error('El mensaje tiene que tener entre 1 y 5 000 caracteres.');
    const ref = doc(this.db, 'forum_posts', postId);
    const snap = await getDoc(ref);
    if (!snap.exists() || snap.data()['authorUid'] !== me.uid) throw new Error('Solo puedes editar tus mensajes.');
    await updateDoc(ref, { body: text, editedAt: serverTimestamp() });
  }
  async moderateThread(id: string, patch: Partial<Pick<ForumThread, 'pinned' | 'locked' | 'hidden' | 'boardId' | 'title' | 'tags'>>) {
    if (!this.user()?.isStaff) throw new Error('Solo el equipo editorial.');
    await updateDoc(doc(this.db, 'forum_threads', id), patch);
  }
  async hidePost(postId: string, hidden: boolean) {
    if (!this.user()?.isStaff) throw new Error('Solo el equipo editorial.');
    await updateDoc(doc(this.db, 'forum_posts', postId), { hidden });
  }
  async deleteThread(id: string) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    await deleteDoc(doc(this.db, 'forum_threads', id));
  }
  async getPublicProfile(uid: string) {
    const snap = await getDoc(doc(this.db, 'public_profiles', uid));
    return snap.exists() ? asProfile(uid, snap.data()) : null;
  }
  async savePublicProfile(input: { signature: string; birthdayMD: string | null; groupId?: string | null }) {
    const me = this.requireForum();
    await this.ensurePublicProfile(me);
    await updateDoc(doc(this.db, 'public_profiles', me.uid), {
      signature: input.signature.trim().slice(0, 200),
      birthdayMD: input.birthdayMD,
      nickname: me.nickname,
      role: me.role,
      photoURL: me.photoURL,
      groupId: input.groupId?.trim() || null,
    });
  }
  async reportPost(postId: string, threadId: string, reason: string) {
    const me = this.requireForumWriter();
    const text = reason.trim();
    if (!text || text.length > 300) throw new Error('El motivo tiene que tener entre 1 y 300 caracteres.');
    await addDoc(collection(this.db, 'forum_reports'), {
      postId, threadId, reporterUid: me.uid, reason: text, createdAt: Date.now(), status: 'open',
    });
  }
  async listReports() {
    if (!this.user()?.isStaff) throw new Error('Solo el equipo editorial.');
    const snap = await getDocs(collection(this.db, 'forum_reports'));
    return snap.docs.map(item => asReport(item.id, item.data())).filter(r => r.status === 'open');
  }
  async resolveReport(id: string) {
    if (!this.user()?.isStaff) throw new Error('Solo el equipo editorial.');
    await updateDoc(doc(this.db, 'forum_reports', id), { status: 'done' });
  }

  private async pollFor(category: Category): Promise<Poll | null> {
    const id = category.pollId || `premios-${category.year}`;
    const snap = await getDoc(doc(this.db, 'polls', id));
    return snap.exists() ? asPoll(snap.id, snap.data()) : null;
  }

  private async refreshSession(account: User) {
    const admin = await getDoc(doc(this.db, 'admins', account.uid)).catch(() => null);
    const root = !!admin?.exists();
    let profile: UserAccount;
    let registrationError: string | null = null;
    try {
      profile = await this.ensureAccount(account);
    } catch (error: unknown) {
      registrationError = firestoreErrorText(error, 'No se pudo crear tu cuenta. Reintenta el registro.');
      profile = draftAccount(account);
    }
    const role: UserRole = root ? 'admin' : profile.role;
    const approved = root || profile.status === 'approved';
    this.user.set({
      uid: account.uid,
      displayName: profile.displayName,
      nickname: profile.nickname,
      birthday: profile.birthday,
      email: profile.email,
      photoURL: profile.photoURL,
      isAdmin: root || (approved && role === 'admin'),
      isStaff: root || (approved && (role === 'admin' || role === 'editor')),
      role,
      status: root ? 'approved' : profile.status,
      registrationError,
    });
  }

  private async ensureAccount(account: User): Promise<UserAccount> {
    const draft = draftAccount(account);
    const ref = doc(this.db, 'users', account.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, accountData(draft));
      const again = await getDoc(ref);
      return again.exists() ? asAccount(account.uid, again.data()) : draft;
    }
    return asAccount(account.uid, snap.data());
  }

  private requireForum() {
    const u = this.user();
    if (!u) throw new Error('Inicia sesión primero.');
    if (!canParticipate(u)) throw new PendingAccountError();
    return u;
  }
  private requireForumWriter() {
    const u = this.requireForum();
    if (!hasNickname(u)) throw new MissingNicknameError();
    return u;
  }
  private async ensurePublicProfile(me: AppUser) {
    const ref = doc(this.db, 'public_profiles', me.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      nickname: me.nickname.trim() || me.displayName,
      role: me.role,
      photoURL: me.photoURL,
      signature: '',
      title: '',
      birthdayMD: me.birthday ? me.birthday.slice(5) : null,
      joinedAt: Date.now(),
      postCount: 0,
    });
  }
}

function uniqueChoices(nominees: string | string[]): string[] {
  const list = (Array.isArray(nominees) ? nominees : [nominees]).map(n => n.trim()).filter(Boolean);
  return [...new Set(list)];
}

function draftAccount(account: User): UserAccount {
  return {
    uid: account.uid,
    email: account.email ?? null,
    displayName: (account.displayName ?? 'Sin nombre').slice(0, 80) || 'Sin nombre',
    nickname: '',
    birthday: null,
    photoURL: account.photoURL ?? null,
    status: 'pending',
    role: 'user',
    createdAt: Date.now(),
    approvedAt: null,
    approvedBy: null,
  };
}

function accountData(account: UserAccount) {
  return {
    email: account.email,
    displayName: account.displayName,
    nickname: '',
    birthday: null,
    photoURL: account.photoURL,
    status: 'pending' as const,
    role: 'user' as const,
    createdAt: account.createdAt,
    approvedAt: null,
    approvedBy: null,
  };
}

function asAccount(uid: string, data: DocumentData): UserAccount {
  const status = data['status'];
  const role = data['role'];
  return {
    uid,
    email: typeof data['email'] === 'string' ? data['email'] : null,
    displayName: typeof data['displayName'] === 'string' && data['displayName'] ? data['displayName'] : 'Sin nombre',
    nickname: typeof data['nickname'] === 'string' ? data['nickname'] : '',
    birthday: typeof data['birthday'] === 'string' && data['birthday'] && birthdayProblem(data['birthday']) == null ? data['birthday'] : null,
    photoURL: typeof data['photoURL'] === 'string' ? data['photoURL'] : null,
    status: status === 'approved' || status === 'rejected' || status === 'pending' ? status : 'pending',
    role: role === 'admin' || role === 'editor' || role === 'user' ? role : 'user',
    createdAt: typeof data['createdAt'] === 'number' ? data['createdAt'] : 0,
    approvedAt: typeof data['approvedAt'] === 'number' ? data['approvedAt'] : null,
    approvedBy: typeof data['approvedBy'] === 'string' ? data['approvedBy'] : null,
  };
}

function asCategory(docId: string, data: DocumentData): Category {
  const id = typeof data['slug'] === 'string' && data['slug'] ? data['slug'] : docId;
  const nomineeImages = asNomineeImages(data['nomineeImages']);
  return {
    id,
    year: typeof data['year'] === 'number' ? data['year'] : 0,
    title: typeof data['title'] === 'string' ? data['title'] : id,
    description: typeof data['description'] === 'string' ? data['description'] : '',
    nominees: stringList(data['nominees']),
    open: data['open'] === true,
    order: typeof data['order'] === 'number' ? data['order'] : 0,
    image: typeof data['image'] === 'string' ? data['image'] : null,
    choiceMode: data['choiceMode'] === 'multiple' || data['choiceMode'] === 'text' ? data['choiceMode'] : 'single',
    archived: data['archived'] === true,
    pollId: typeof data['pollId'] === 'string' ? data['pollId'] : null,
    ...(nomineeImages.length ? { nomineeImages } : {}),
  };
}

function asPost(id: string, data: DocumentData): Post {
  const tags = stringList(data['tags']);
  return {
    id,
    title: typeof data['title'] === 'string' ? data['title'] : 'Sin título',
    body: typeof data['body'] === 'string' ? data['body'] : '',
    authorUid: typeof data['authorUid'] === 'string' ? data['authorUid'] : '',
    authorName: typeof data['authorName'] === 'string' ? data['authorName'] : 'VengaJusti',
    createdAt: typeof data['createdAt'] === 'number' ? data['createdAt'] : 0,
    tags,
    image: typeof data['image'] === 'string' ? data['image'] : null,
    contestYear: typeof data['contestYear'] === 'number' ? data['contestYear'] : null,
    template: data['template'] === 'awards-results' ? 'awards-results' : null,
  };
}

function asChoice(data: DocumentData): { categoryId: string; nominees: string[]; displayName?: string } | null {
  const categoryId = data['categoryId'];
  if (typeof categoryId !== 'string') return null;
  const nominees = voteChoices({
    nominee: typeof data['nominee'] === 'string' ? data['nominee'] : '',
    nominees: stringList(data['nominees']),
    text: typeof data['text'] === 'string' ? data['text'] : '',
  });
  if (!nominees.length) return null;
  const displayName = typeof data['displayName'] === 'string' ? data['displayName'].trim() : '';
  return displayName ? { categoryId, nominees, displayName } : { categoryId, nominees };
}

function asNomineeImages(value: unknown): NomineeImage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    const name = record['name'];
    const image = record['image'];
    return typeof name === 'string' && typeof image === 'string' ? [{ name, image }] : [];
  });
}

function asSite(data: DocumentData): SiteConfig {
  const home = data['home'] && typeof data['home'] === 'object' ? data['home'] as Record<string, unknown> : {};
  return {
    ...DEFAULT_SITE,
    siteName: typeof data['siteName'] === 'string' ? data['siteName'] : DEFAULT_SITE.siteName,
    activeAwardsYear: typeof data['activeAwardsYear'] === 'number' ? data['activeAwardsYear'] : DEFAULT_SITE.activeAwardsYear,
    home: {
      ...DEFAULT_SITE.home,
      badge: typeof home['badge'] === 'string' ? home['badge'] : DEFAULT_SITE.home.badge,
      tagline: typeof home['tagline'] === 'string' ? home['tagline'] : DEFAULT_SITE.home.tagline,
      introTitle: typeof home['introTitle'] === 'string' ? home['introTitle'] : DEFAULT_SITE.home.introTitle,
      intro: stringList(home['intro']).length ? stringList(home['intro']) : DEFAULT_SITE.home.intro,
      quote: typeof home['quote'] === 'string' ? home['quote'] : DEFAULT_SITE.home.quote,
    },
    updatedAt: typeof data['updatedAt'] === 'number' ? data['updatedAt'] : 0,
    updatedBy: typeof data['updatedBy'] === 'string' ? data['updatedBy'] : '',
  };
}

function emptyWorld(): LoreWorld {
  return {
    tagline: '',
    gameStatus: '',
    synopsis: [],
    intro: [],
    introTitle: '',
    quote: '',
    gameplay: { title: '', paragraphs: [], bullets: [] },
    locations: [],
  };
}

function asWorld(data: DocumentData): LoreWorld {
  const gameplay = data['gameplay'] && typeof data['gameplay'] === 'object' ? data['gameplay'] as DocumentData : {};
  const locations = Array.isArray(data['locations']) ? data['locations'] as DocumentData[] : [];
  return {
    tagline: typeof data['tagline'] === 'string' ? data['tagline'] : '',
    gameStatus: typeof data['gameStatus'] === 'string' ? data['gameStatus'] : '',
    synopsis: stringList(data['synopsis']),
    intro: stringList(data['intro']),
    introTitle: typeof data['introTitle'] === 'string' ? data['introTitle'] : '',
    quote: typeof data['quote'] === 'string' ? data['quote'] : '',
    gameplay: {
      title: typeof gameplay['title'] === 'string' ? gameplay['title'] : '',
      paragraphs: stringList(gameplay['paragraphs']),
      bullets: stringList(gameplay['bullets']),
    },
    locations: locations.map(item => ({
      id: typeof item['id'] === 'string' ? item['id'] : '',
      name: typeof item['name'] === 'string' ? item['name'] : '',
      paragraphs: stringList(item['paragraphs']),
      quote: typeof item['quote'] === 'string' ? item['quote'] : '',
    })).filter(item => item.id || item.name),
  };
}

function asCast(data: DocumentData): LoreCast {
  return {
    characters: Array.isArray(data['characters']) ? data['characters'] as LoreCast['characters'] : [],
    factions: Array.isArray(data['factions']) ? data['factions'] as LoreCast['factions'] : [],
  };
}

function asArchive(year: number, data: DocumentData): AwardsArchive {
  return {
    year,
    title: typeof data['title'] === 'string' ? data['title'] : `Premios ${year}`,
    closedAt: typeof data['closedAt'] === 'number' ? data['closedAt'] : 0,
    categories: Array.isArray(data['categories']) ? data['categories'] as AwardsArchive['categories'] : [],
    opinions: Array.isArray(data['opinions']) ? data['opinions'] as AwardsArchive['opinions'] : [],
  };
}

function asBoard(id: string, data: DocumentData): ForumBoard {
  return {
    id,
    name: typeof data['name'] === 'string' ? data['name'] : id,
    description: typeof data['description'] === 'string' ? data['description'] : '',
    order: typeof data['order'] === 'number' ? data['order'] : 0,
    tint: typeof data['tint'] === 'string' ? data['tint'] : '#00BFFF',
  };
}

function asThread(id: string, data: DocumentData): ForumThread {
  return {
    id,
    boardId: typeof data['boardId'] === 'string' ? data['boardId'] : '',
    title: typeof data['title'] === 'string' ? data['title'] : 'Sin título',
    tags: stringList(data['tags']),
    authorUid: typeof data['authorUid'] === 'string' ? data['authorUid'] : '',
    createdAt: asTime(data['createdAt']),
    lastPostAt: asTime(data['lastPostAt']),
    lastPostId: typeof data['lastPostId'] === 'string' ? data['lastPostId'] : '',
    lastAuthorUid: typeof data['lastAuthorUid'] === 'string' ? data['lastAuthorUid'] : '',
    replyCount: typeof data['replyCount'] === 'number' ? data['replyCount'] : 0,
    pinned: data['pinned'] === true,
    locked: data['locked'] === true,
    hidden: data['hidden'] === true,
  };
}

function asForumPost(id: string, data: DocumentData): ForumPost {
  const quote = data['quote'] && typeof data['quote'] === 'object' ? data['quote'] as { author?: string; excerpt?: string } : null;
  return {
    id,
    threadId: typeof data['threadId'] === 'string' ? data['threadId'] : '',
    boardId: typeof data['boardId'] === 'string' ? data['boardId'] : '',
    authorUid: typeof data['authorUid'] === 'string' ? data['authorUid'] : '',
    body: typeof data['body'] === 'string' ? data['body'] : '',
    createdAt: asTime(data['createdAt']),
    editedAt: data['editedAt'] ? asTime(data['editedAt']) : null,
    hidden: data['hidden'] === true,
    quote: quote && typeof quote.author === 'string' && typeof quote.excerpt === 'string' ? { author: quote.author, excerpt: quote.excerpt } : null,
  };
}

function asProfile(uid: string, data: DocumentData): PublicProfile {
  const role = data['role'];
  return {
    uid,
    nickname: typeof data['nickname'] === 'string' ? data['nickname'] : '',
    role: role === 'admin' || role === 'editor' || role === 'user' ? role : 'user',
    photoURL: typeof data['photoURL'] === 'string' ? data['photoURL'] : null,
    signature: typeof data['signature'] === 'string' ? data['signature'] : '',
    title: typeof data['title'] === 'string' ? data['title'] : '',
    birthdayMD: typeof data['birthdayMD'] === 'string' ? data['birthdayMD'] : null,
    joinedAt: typeof data['joinedAt'] === 'number' ? data['joinedAt'] : 0,
    postCount: typeof data['postCount'] === 'number' ? data['postCount'] : 0,
    lastPostAt: data['lastPostAt'] ? asTime(data['lastPostAt']) : null,
    groupId: typeof data['groupId'] === 'string' ? data['groupId'] : null,
  };
}

function asPoll(id: string, data: DocumentData): Poll {
  const status = data['status'];
  return {
    id,
    title: typeof data['title'] === 'string' ? data['title'] : id,
    description: typeof data['description'] === 'string' ? data['description'] : '',
    year: typeof data['year'] === 'number' ? data['year'] : 0,
    opensAt: typeof data['opensAt'] === 'number' ? data['opensAt'] : null,
    closesAt: typeof data['closesAt'] === 'number' ? data['closesAt'] : null,
    status: status === 'draft' || status === 'closed' || status === 'archived' || status === 'open' ? status : 'draft',
    questions: [],
  };
}

function withQuestions(poll: Poll, categories: Category[]): Poll {
  const questions = categories
    .filter(category => !category.archived && (category.pollId ? category.pollId === poll.id : category.year === poll.year))
    .sort((a, b) => a.order - b.order)
    .map(category => ({ id: category.id, title: category.title }));
  return { ...poll, questions };
}

function synthesizedPoll(year: number): Poll {
  return {
    id: `premios-${year}`,
    title: `Premios ${year}`,
    description: `Votación de los premios ${year}.`,
    year,
    opensAt: null,
    closesAt: null,
    status: 'open' as PollStatus,
    questions: [],
  };
}

function asReport(id: string, data: DocumentData): ForumReport {
  return {
    id,
    postId: typeof data['postId'] === 'string' ? data['postId'] : '',
    threadId: typeof data['threadId'] === 'string' ? data['threadId'] : '',
    reporterUid: typeof data['reporterUid'] === 'string' ? data['reporterUid'] : '',
    reason: typeof data['reason'] === 'string' ? data['reason'] : '',
    createdAt: typeof data['createdAt'] === 'number' ? data['createdAt'] : 0,
    status: data['status'] === 'done' ? 'done' : 'open',
  };
}

function asTime(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function numberMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [key, votes] of Object.entries(value)) {
    if (typeof votes === 'number') out[key] = votes;
  }
  return out;
}
