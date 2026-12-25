import type { Category, Post, UserAccount, Vote } from './models';

/** Mediodía UTC, igual que `calendarNoonUtc`. Este archivo no importa Angular para que el conector lo lea. */
const noon = (year: number, monthIndex: number, day: number) => Date.UTC(year, monthIndex, day, 12);

const seededAt = noon(2026, 0, 15);

export const DEMO_USERS: UserAccount[] = [
  { uid: 'demo-user', email: 'admin@example.com', displayName: 'Admin de prueba', nickname: 'Feith', birthday: '1996-04-12', photoURL: null, status: 'approved', role: 'admin', createdAt: seededAt, approvedAt: seededAt, approvedBy: 'console' },
  { uid: 'user-kevin', email: 'kevin@example.com', displayName: 'Kevin', nickname: 'Kevin', birthday: null, photoURL: null, status: 'pending', role: 'user', createdAt: seededAt, approvedAt: null, approvedBy: null },
  { uid: 'user-ralex', email: 'ralex@example.com', displayName: 'Ralex', nickname: 'Ralex', birthday: '1998-06-21', photoURL: null, status: 'pending', role: 'user', createdAt: seededAt, approvedAt: null, approvedBy: null },
  { uid: 'user-yohane', email: 'yohane@example.com', displayName: 'Yohane', nickname: 'Yohane', birthday: null, photoURL: null, status: 'pending', role: 'user', createdAt: seededAt, approvedAt: null, approvedBy: null },
];

export const DEMO_CATEGORIES: Category[] = [
  { id: 'miembro-del-ano', year: 2026, title: 'Miembro del Año', description: 'El alma (o el caos) del chat.', nominees: ['Feith Noir', 'Kevin', 'Ralex', 'Migueru-san', 'Yohane'], open: true, order: 1, choiceMode: 'single' },
  { id: 'momento-destacado', year: 2026, title: 'Momento Destacado', description: 'Lo que nadie vio venir.', nominees: ['Propuesta 1', 'Propuesta 2', 'Propuesta 3'], open: true, order: 2, choiceMode: 'single' },
  { id: 'admin-del-ano', year: 2026, title: 'Admin del Año', description: 'Quien manejó el caos con maestría. Esta categoría ya cerró: se ven los resultados.', nominees: ['Feith Noir', 'Ralex', 'Rue'], open: false, order: 3, choiceMode: 'single' },
  { id: 'comentario-del-ano', year: 2026, title: 'Por último, ¿Quieres dejar un comentario acerca del año, el grupo, la vida o los gachas?', description: 'Escribe lo que quieras. Puedes firmar con tu nombre o con un mote aleatorio. El comentario es definitivo.', nominees: [], open: true, order: 4, choiceMode: 'text' },
];

export const DEMO_VOTES: Record<string, Vote> = {
  '2026_admin-del-ano_user-kevin': { year: 2026, categoryId: 'admin-del-ano', uid: 'user-kevin', nominee: 'Feith Noir', createdAt: seededAt },
  '2026_admin-del-ano_user-ralex': { year: 2026, categoryId: 'admin-del-ano', uid: 'user-ralex', nominee: 'Feith Noir', createdAt: seededAt },
  '2026_admin-del-ano_user-yohane': { year: 2026, categoryId: 'admin-del-ano', uid: 'user-yohane', nominee: 'Ralex', createdAt: seededAt },
};

export const DEMO_POSTS: Post[] = [
  {
    id: 'premios-2026', title: 'Premios VengaJusti 2026', authorUid: 'demo-user', authorName: 'Sistema',
    createdAt: noon(2026, 10, 1), tags: ['premios', 'votacion'], contestYear: 2026,
    body: 'Categorías y nominados de este año. Vota mientras la categoría siga abierta. Si ya cerró, aquí están los resultados.',
  },
  {
    id: 'premios-2025', title: 'Premios VengaJusti 2025', authorUid: 'demo-user', authorName: 'Sistema',
    createdAt: noon(2025, 11, 20), tags: ['premios', 'resultados'], contestYear: 2025, template: 'awards-results',
    body: 'Resultados oficiales de 2025, con gráficos y la voz del pueblo. La votación de ese año ya cerró.',
  },
  {
    id: 'bienvenida', title: 'Modo demo activo', authorUid: 'demo', authorName: 'Sistema', createdAt: noon(2026, 9, 1), tags: ['demo'],
    body: 'Este post vive solo en tu navegador (localStorage). Cuando se configure Firebase, los posts y votos serán compartidos por todo el grupo.',
  },
];
