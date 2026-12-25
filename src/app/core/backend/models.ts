export interface VoteResult { name: string; votes: number }

/** Categoría con resultados cerrados (histórico, p. ej. 2025). */
export interface AwardCategoryResult {
  id: string; title: string; winner: string; description: string; tie?: boolean;
  flavor: string; image: string | null; results: VoteResult[];
}
export interface OpinionBlock { title: string; comments: string[] }

/** Comentario público de una pregunta de texto, ya cerrado. */
export interface PublicComment { text: string; displayName: string }

/** Cómo firmar un comentario: apodo de la cuenta o mote aleatorio. */
export interface CommentSignature { showName: boolean; displayName: string }

/** Foto de un nominado. Lista, no mapa: el nombre puede llevar puntos y Firestore no los acepta en claves. */
export interface NomineeImage { name: string; image: string }

export type ChoiceMode = 'single' | 'multiple' | 'text';
export type UserRole = 'admin' | 'editor' | 'user';
/** Plantilla visual del post. Null o ausente = publicación simple. */
export type PostTemplate = 'awards-results';

/** Categoría votable de un año (colección `categories`). */
export interface Category {
  id: string; year: number; title: string; description: string; nominees: string[]; open: boolean; order: number;
  /** URL pública de la portada (Supabase Storage). */
  image?: string | null;
  pollId?: string | null;
  /** Fotos opcionales. El voto sigue usando `nominees` (solo el nombre). */
  nomineeImages?: NomineeImage[];
  /** Selección única (radio), múltiple (casillas) o texto libre. */
  choiceMode?: ChoiceMode;
  archived?: boolean;
}

export type PollStatus = 'draft' | 'open' | 'closed' | 'archived';

/** Pregunta de una votación. Vive en `categories` y se referencia desde el poll. */
export interface PollQuestion {
  id: string;
  title: string;
}

/** Votación única, separada del post. Las preguntas siguen en `categories`. */
export interface Poll {
  id: string;
  title: string;
  description: string;
  year: number;
  opensAt: number | null;
  closesAt: number | null;
  status: PollStatus;
  questions: PollQuestion[];
}

/** Voto: id del documento = `${year}_${categoryId}_${uid}` → 1 voto por usuario/categoría/año. */
export interface Vote {
  year: number; categoryId: string; uid: string; nominee: string; createdAt: number;
  /** Presente cuando la categoría es de selección múltiple. */
  nominees?: string[];
  /** Presente cuando la pregunta es de texto libre. */
  text?: string;
  /** Nombre público del comentario: apodo o mote. */
  displayName?: string;
  /** true si el comentario usa el apodo de la cuenta. */
  showName?: boolean;
}

export interface Post {
  id: string; title: string; body: string; authorUid: string; authorName: string; createdAt: number; tags: string[];
  /** URL pública de la portada (Supabase Storage). */
  image?: string | null;
  /**
   * Si viene, este post es el de premios de ese año: muestra la votación mientras
   * haya categorías abiertas y los resultados cuando se cierran.
   * El id estable es `premios-{año}` (rutas viejas redirigen ahí).
   */
  contestYear?: number | null;
  /** Resultados de premios usa el mismo armado visual que 2025. */
  template?: PostTemplate | null;
}

export type AccountStatus = 'pending' | 'approved' | 'rejected';

/** Documento `users/{uid}`. El alta la hace el propio usuario; el estado solo lo cambia un admin. */
export interface UserAccount {
  uid: string;
  email: string | null;
  /** Nombre de Google. La lista de admin lo conserva; el grupo ve `nickname`. */
  displayName: string;
  /** Nombre público. Vacío hasta que la persona lo guarda en `/cuenta`. */
  nickname: string;
  /** `YYYY-MM-DD` o null. No decide quién vota. */
  birthday: string | null;
  photoURL: string | null;
  status: AccountStatus;
  role: UserRole;
  createdAt: number;
  approvedAt: number | null;
  approvedBy: string | null;
}

export interface AppUser {
  uid: string;
  displayName: string;
  nickname: string;
  birthday: string | null;
  email: string | null;
  photoURL: string | null;
  isAdmin: boolean;
  isStaff: boolean;
  role: UserRole;
  /** Quien tiene doc en `admins/{uid}` se trata como `approved`. */
  status: AccountStatus;
  /** Si el alta en Firestore falló, el motivo visible. Null si el documento existe. */
  registrationError: string | null;
}

export interface SiteCta { label: string; path: string }
export interface SiteNavItem { label: string; path: string }

export interface SiteConfig {
  siteName: string;
  activeAwardsYear: number;
  home: {
    badge: string;
    tagline: string;
    introTitle: string;
    intro: string[];
    quote: string;
    cta: SiteCta[];
  };
  nav: SiteNavItem[];
  banner: { enabled: boolean; text: string; tone: 'info' | 'warn' };
  footer: { quote: string; credit: string; github: string };
  sections: { forum: boolean; voting: boolean; lore: boolean };
  updatedAt: number;
  updatedBy: string;
}

export interface LoreCharacter {
  id: string; name: string; color: string; bio: string; image?: string | null; order: number; visible: boolean;
}
export interface LoreFaction { name: string; color: string; text: string }
export interface LoreLocation { id: string; name: string; paragraphs: string[]; quote: string }

export interface LoreWorld {
  tagline: string;
  gameStatus: string;
  synopsis: string[];
  intro: string[];
  introTitle: string;
  quote: string;
  gameplay: { title: string; paragraphs: string[]; bullets: string[] };
  locations: LoreLocation[];
}

export interface LoreCast {
  characters: LoreCharacter[];
  factions: LoreFaction[];
}

export interface AwardsArchive {
  year: number;
  title: string;
  closedAt: number;
  categories: AwardCategoryResult[];
  opinions: OpinionBlock[];
}

export interface ForumBoard {
  id: string; name: string; description: string; order: number; tint: string;
}

export interface ForumThread {
  id: string; boardId: string; title: string; tags: string[]; authorUid: string;
  createdAt: number; lastPostAt: number; lastPostId: string; lastAuthorUid: string;
  replyCount: number; pinned: boolean; locked: boolean; hidden: boolean;
}

export interface ForumQuote { author: string; excerpt: string }

export interface ForumPost {
  id: string; threadId: string; boardId: string; authorUid: string; body: string;
  createdAt: number; editedAt: number | null; hidden: boolean; quote: ForumQuote | null;
}

export interface PublicProfile {
  uid: string; nickname: string; role: UserRole; photoURL: string | null;
  signature: string; title: string; birthdayMD: string | null; joinedAt: number;
  postCount: number; lastPostAt: number | null;
  /** Id del grupo organizado elegido en el perfil. */
  groupId?: string | null;
}

export interface ForumReport {
  id: string; postId: string; threadId: string; reporterUid: string; reason: string; createdAt: number; status: 'open' | 'done';
}
