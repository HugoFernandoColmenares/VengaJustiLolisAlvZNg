import { Meta, Title } from '@angular/platform-browser';

export const SITE_ORIGIN = 'https://hugofernandocolmenares.github.io/VengaJustiLolisAlvZNg';
export const DEFAULT_TITLE = 'VengaJustiLolis Alv Z — Premios, lore y caos de la Grieta';
export const DEFAULT_DESCRIPTION = 'Sitio oficial de VengaJustiLolis Alv Z: los premios anuales del grupo, la votación, los posts y el lore de la Grieta.';
const DEFAULT_SOCIAL = 'Premios anuales, votación y lore de la Grieta. Caos dimensional garantizado.';

/** Descripción corta para la etiqueta del post. El cuerpo sigue siendo texto plano. */
export function postDescription(body: string): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length <= 160 ? flat : `${flat.slice(0, 157)}…`;
}

export function applyPageMeta(title: Title, meta: Meta, page: { title: string; description: string; path: string }) {
  const url = `${SITE_ORIGIN}${page.path}`;
  title.setTitle(page.title);
  meta.updateTag({ name: 'description', content: page.description });
  meta.updateTag({ property: 'og:title', content: page.title });
  meta.updateTag({ property: 'og:description', content: page.description });
  meta.updateTag({ property: 'og:url', content: url });
  meta.updateTag({ name: 'twitter:title', content: page.title });
  meta.updateTag({ name: 'twitter:description', content: page.description });
  setCanonical(url);
}

export function restorePageMeta(title: Title, meta: Meta) {
  applyPageMeta(title, meta, { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: '/' });
  meta.updateTag({ property: 'og:description', content: DEFAULT_SOCIAL });
  meta.updateTag({ name: 'twitter:description', content: DEFAULT_SOCIAL });
}

function setCanonical(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}
