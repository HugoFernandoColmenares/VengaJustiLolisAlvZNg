import { signal } from '@angular/core';
import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  DocumentData, Firestore, addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, increment, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import {
  AlreadyVotedError, MissingNicknameError, PendingAccountError, authorLabel, birthdayProblem, canParticipate,
  categoryImageProblem, categoryWriteProblem, cleanBirthday, contestPostId, hasNickname, nicknameProblem, postProblem, slug, tallyFrom, voteId,
} from '../../awards/domain';
import { PostDraft } from '../../editorial/editorial.port';
import { Backend } from './backend';
import { AccountStatus, AppUser, Category, NomineeImage, Post, UserAccount, VoteResult } from './models';

type FirebaseConfig = Record<string, string>;

/**
 * Backend real: Firebase Auth (Google) + Firestore. Plan Spark (gratis).
 * Colecciones: users, categories, votes, tallies, posts, post_drafts, admins. Ver firestore.rules.
 * El conteo nuevo vive en `tallies/{id}/counts/{nominado}` para poder sumar sin leer el total mientras la categoría sigue abierta.
 * El mapa viejo de `tallies/{id}.counts`, si existe, se suma al cerrar.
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

  constructor(config: FirebaseConfig) {
    this.readyPromise = new Promise(resolve => { this.markReady = resolve; });
    this.app = initializeApp(config);
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);
    onAuthStateChanged(this.auth, async account => {
      try {
        if (!account) {
          this.user.set(null);
          return;
        }
        const admin = await getDoc(doc(this.db, 'admins', account.uid)).catch(() => null);
        const isAdmin = !!admin?.exists();
        const profile = await this.ensureAccount(account);
        this.user.set({
          uid: account.uid,
          displayName: profile.displayName,
          nickname: profile.nickname,
          birthday: profile.birthday,
          email: profile.email,
          photoURL: profile.photoURL,
          isAdmin,
          status: isAdmin ? 'approved' : profile.status,
        });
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

  async listCategories(year: number) {
    const snap = await getDocs(query(collection(this.db, 'categories'), where('year', '==', year)));
    return snap.docs.map(item => asCategory(item.id, item.data())).sort((a, b) => a.order - b.order);
  }
  async saveCategory(c: Omit<Category, 'id'> & { id?: string }) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const nominees = c.nominees.map(name => name.trim()).filter(Boolean);
    const problem = categoryWriteProblem({ ...c, nominees });
    if (problem) throw new Error(problem);
    for (const item of c.nomineeImages ?? []) {
      if (categoryImageProblem(item.image)) throw new Error('La foto de un nominado tiene que ser un enlace https del almacenamiento del grupo.');
    }
    const id = c.id || slug(c.title);
    const { id: _ignored, ...fields } = c;
    await setDoc(doc(this.db, 'categories', `${c.year}_${id}`), { ...fields, nominees, slug: id });
  }
  async setCategoryOpen(year: number, id: string, open: boolean) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    await updateDoc(doc(this.db, 'categories', `${year}_${id}`), { open });
  }
  async deleteCategory(year: number, id: string) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const ref = doc(this.db, 'categories', `${year}_${id}`);
    if (!(await getDoc(ref)).exists()) throw new Error('No existe esa categoría.');
    await deleteDoc(ref);
  }

  async myVotes(year: number) {
    const current = this.user();
    if (!current) return {};
    const snap = await getDocs(query(collection(this.db, 'votes'), where('uid', '==', current.uid), where('year', '==', year)));
    const mine: Record<string, string> = {};
    snap.docs.forEach(item => {
      const choice = asChoice(item.data());
      if (choice) mine[choice.categoryId] = choice.nominee;
    });
    return mine;
  }

  /** Crea el voto y suma 1 en el conteo del nominado, sin leer el total. */
  async castVote(year: number, categoryId: string, nominee: string) {
    const current = this.user();
    if (!current) throw new Error('Inicia sesión primero.');
    if (!hasNickname(current)) throw new MissingNicknameError();
    if (!canParticipate(current)) throw new PendingAccountError();
    const tallyId = `${year}_${categoryId}`;
    const voteRef = doc(this.db, 'votes', voteId(year, categoryId, current.uid));
    const countRef = doc(this.db, 'tallies', tallyId, 'counts', nominee);
    await runTransaction(this.db, async tx => {
      if ((await tx.get(voteRef)).exists()) throw new AlreadyVotedError();
      tx.set(voteRef, { year, categoryId, uid: current.uid, nominee, createdAt: serverTimestamp() });
      tx.set(countRef, { n: increment(1) }, { merge: true });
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
    if (!current?.isAdmin) throw new Error('Solo admins.');
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const { image, contestYear, ...rest } = p;
    if (contestYear != null) {
      if (!Number.isInteger(contestYear) || contestYear < 2000 || contestYear > 2100) throw new Error('Año de premios inválido.');
      const id = contestPostId(contestYear);
      const ref = doc(this.db, 'posts', id);
      const prev = await getDoc(ref);
      const prevData = prev.data();
      const prevImage = typeof prevData?.['image'] === 'string' ? prevData['image'] : null;
      await setDoc(ref, {
        ...rest,
        contestYear,
        authorUid: typeof prevData?.['authorUid'] === 'string' ? prevData['authorUid'] : current.uid,
        authorName: typeof prevData?.['authorName'] === 'string' ? prevData['authorName'] : authorLabel(current),
        createdAt: typeof prevData?.['createdAt'] === 'number' ? prevData['createdAt'] : Date.now(),
        ...(image ? { image } : prevImage ? { image: prevImage } : {}),
      });
      return id;
    }
    const created = await addDoc(collection(this.db, 'posts'), {
      ...rest, authorUid: current.uid, authorName: authorLabel(current), createdAt: Date.now(),
      ...(image ? { image } : {}),
    });
    return created.id;
  }
  async updatePost(id: string, p: PostDraft) {
    if (!this.user()?.isAdmin) throw new Error('Solo admins.');
    const problem = postProblem(p);
    if (problem) throw new Error(problem);
    const ref = doc(this.db, 'posts', id);
    if (!(await getDoc(ref)).exists()) throw new Error('Ese post no existe.');
    const { image, contestYear, ...rest } = p;
    await updateDoc(ref, {
      ...rest,
      contestYear: contestYear ?? null,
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
  async updateProfile(input: { nickname: string; birthday: string | null }) {
    const me = this.user();
    if (!me) throw new Error('Inicia sesión primero.');
    const nickname = input.nickname.trim();
    const nameProblem = nicknameProblem(nickname);
    if (nameProblem) throw new Error(nameProblem);
    const birthday = cleanBirthday(input.birthday);
    const dateProblem = birthdayProblem(birthday);
    if (dateProblem) throw new Error(dateProblem);
    await updateDoc(doc(this.db, 'users', me.uid), { nickname, birthday });
    this.user.set({ ...me, nickname, birthday });
  }

  /**
   * Crea `users/{uid}` en `pending` si no existe. Si las reglas todavía no están
   * publicadas, la escritura falla y la sesión queda pendiente (los admins siguen aprobados).
   */
  private async ensureAccount(account: User): Promise<UserAccount> {
    const draft: UserAccount = {
      uid: account.uid,
      email: account.email ?? null,
      displayName: (account.displayName ?? 'Sin nombre').slice(0, 80) || 'Sin nombre',
      nickname: '',
      birthday: null,
      photoURL: account.photoURL ?? null,
      status: 'pending',
      createdAt: Date.now(),
      approvedAt: null,
      approvedBy: null,
    };
    const ref = doc(this.db, 'users', account.uid);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        try { await setDoc(ref, accountData(draft)); } catch { /* carrera o reglas aún no publicadas */ }
        const again = await getDoc(ref);
        return again.exists() ? asAccount(account.uid, again.data()) : draft;
      }
      return asAccount(account.uid, snap.data());
    } catch {
      return draft;
    }
  }
}

function accountData(account: UserAccount) {
  return {
    email: account.email,
    displayName: account.displayName,
    nickname: '',
    birthday: null,
    photoURL: account.photoURL,
    status: 'pending' as const,
    createdAt: account.createdAt,
    approvedAt: null,
    approvedBy: null,
  };
}

function asAccount(uid: string, data: DocumentData): UserAccount {
  const status = data['status'];
  return {
    uid,
    email: typeof data['email'] === 'string' ? data['email'] : null,
    displayName: typeof data['displayName'] === 'string' && data['displayName'] ? data['displayName'] : 'Sin nombre',
    nickname: typeof data['nickname'] === 'string' ? data['nickname'] : '',
    birthday: typeof data['birthday'] === 'string' && data['birthday'] && birthdayProblem(data['birthday']) == null ? data['birthday'] : null,
    photoURL: typeof data['photoURL'] === 'string' ? data['photoURL'] : null,
    status: status === 'approved' || status === 'rejected' || status === 'pending' ? status : 'pending',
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
  };
}

function asChoice(data: DocumentData): { categoryId: string; nominee: string } | null {
  const categoryId = data['categoryId'];
  const nominee = data['nominee'];
  if (typeof categoryId !== 'string' || typeof nominee !== 'string') return null;
  return { categoryId, nominee };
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
