import { AWARDS_2025, OPINIONS_2025 } from '../awards/awards-2025.data';
import {
  CHARACTERS, FACTIONS, GAMEPLAY, GAME_STATUS, INTRO_2025, INTRO_QUOTE, LOCATIONS, SYNOPSIS, TAGLINE,
} from '../lore/lore.data';
import { AwardsArchive, ForumBoard, LoreCast, LoreWorld, SiteConfig } from '../core/backend/models';

export const DEFAULT_SITE: SiteConfig = {
  siteName: 'VengaJustiLolis Alv Z',
  activeAwardsYear: 2026,
  home: {
    badge: 'Premios · Lore · Caos nacido en WhatsApp',
    tagline: TAGLINE,
    introTitle: 'El caos detrás de la Grieta',
    intro: INTRO_2025,
    quote: INTRO_QUOTE,
    cta: [
      { label: 'Votar Premios 2026', path: '/posts/premios-2026' },
      { label: 'Ganadores 2025', path: '/posts/premios-2025' },
      { label: 'Entrar al lore', path: '/lore' },
    ],
  },
  nav: [
    { label: 'Inicio', path: '/' },
    { label: 'Posts', path: '/posts' },
    { label: 'Lore', path: '/lore' },
    { label: 'Elenco', path: '/personajes' },
    { label: 'Foro', path: '/foro' },
  ],
  banner: { enabled: false, text: '', tone: 'info' },
  footer: {
    quote: '"Pinches calenturientos, como los quiero"',
    credit: 'Desarrollado con amor y caos por',
    github: 'https://github.com/FeithNoir',
  },
  sections: { forum: true, voting: true, lore: true },
  updatedAt: 0,
  updatedBy: '',
};

export const DEFAULT_LORE_WORLD: LoreWorld = {
  tagline: TAGLINE,
  gameStatus: GAME_STATUS,
  synopsis: SYNOPSIS,
  intro: INTRO_2025,
  introTitle: 'El caos detrás de la Grieta',
  quote: INTRO_QUOTE,
  gameplay: GAMEPLAY,
  locations: LOCATIONS,
};

export const DEFAULT_LORE_CAST: LoreCast = {
  characters: CHARACTERS.map((c, i) => ({ ...c, image: null, order: i + 1, visible: true })),
  factions: FACTIONS,
};

export const DEFAULT_ARCHIVE_2025: AwardsArchive = {
  year: 2025,
  title: 'Premios VJL 2025',
  closedAt: Date.UTC(2025, 11, 20, 12),
  categories: AWARDS_2025,
  opinions: OPINIONS_2025,
};

export const DEFAULT_FORUM_BOARDS: ForumBoard[] = [
  { id: 'general', name: 'General / La Grieta', description: 'Charla del grupo y lore', order: 1, tint: '#00BFFF' },
  { id: 'proyectos', name: 'Proyectos y Arte', description: 'Dibujos, escritos, juegos en desarrollo', order: 2, tint: '#FFCC00' },
  { id: 'juegos', name: 'Juegos y Anime', description: 'Recomendaciones y debates', order: 3, tint: '#EC4899' },
  { id: 'sugerencias', name: 'Sugerencias y Eventos', description: 'Premios, ideas, quedadas', order: 4, tint: '#22C55E' },
  { id: 'offtopic', name: 'Off-topic', description: 'Todo lo demás', order: 5, tint: '#CC65FE' },
];

export const KNOWN_PATHS = new Set(['/', '/posts', '/lore', '/personajes', '/foro', '/cuenta', '/admin', '/posts/premios-2025', '/posts/premios-2026']);
