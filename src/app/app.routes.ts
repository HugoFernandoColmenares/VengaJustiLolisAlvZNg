import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { environment } from '../environments/environment';
import { roleGuard, staffGuard } from './identity/admin.guard';

const contestRedirect = (year: string, fragment: string | null) => {
  if (!/^\d{4}$/.test(year)) return '/posts';
  return inject(Router).createUrlTree(['/posts', `premios-${year}`], { fragment: fragment ?? undefined });
};

export const routes: Routes = [
  { path: '', title: 'VengaJustiLolis Alv Z — Premios, lore y caos de la Grieta', loadComponent: () => import('./pages/home').then(m => m.HomePage) },
  { path: 'premios', pathMatch: 'full', redirectTo: 'posts/premios-2025' },
  { path: 'premios/:year', redirectTo: ({ params, fragment }) => contestRedirect(String(params['year'] ?? ''), fragment) },
  { path: 'votar', pathMatch: 'full', redirectTo: ({ fragment }) => contestRedirect(String(environment.votingYear), fragment) },
  { path: 'lore', title: 'La Grieta — Lore de VengaJustiLolis', loadComponent: () => import('./lore/lore').then(m => m.LorePage) },
  { path: 'personajes', pathMatch: 'full', redirectTo: 'lore/elenco' },
  { path: 'lore/elenco', title: 'Elenco — Lore de VengaJustiLolis', loadComponent: () => import('./lore/characters').then(m => m.CharactersPage), data: { section: 'cast' } },
  { path: 'lore/grupos', title: 'Grupos — Lore de VengaJustiLolis', loadComponent: () => import('./lore/characters').then(m => m.CharactersPage), data: { section: 'groups' } },
  { path: 'posts', title: 'Posts — VengaJustiLolis', loadComponent: () => import('./editorial/posts').then(m => m.PostsPage) },
  { path: 'posts/:id', title: 'Post — VengaJustiLolis', loadComponent: () => import('./editorial/post-detail').then(m => m.PostDetailPage) },
  { path: 'cuenta', title: 'Tu cuenta — VengaJustiLolis', loadComponent: () => import('./identity/account-page').then(m => m.AccountPage) },
  { path: 'foro', title: 'Foro — VengaJustiLolis', loadComponent: () => import('./forum/forum-pages').then(m => m.ForumIndexPage) },
  { path: 'foro/:boardId', title: 'Tablero — Foro VJL', loadComponent: () => import('./forum/forum-pages').then(m => m.ForumBoardPage) },
  { path: 'foro/:boardId/:threadId', title: 'Tema — Foro VJL', loadComponent: () => import('./forum/forum-pages').then(m => m.ForumThreadPage) },
  {
    path: 'admin',
    title: 'Admin — VengaJustiLolis',
    canActivate: [staffGuard],
    loadComponent: () => import('./pages/admin').then(m => m.AdminPage),
    children: [
      { path: '', loadComponent: () => import('./pages/admin').then(m => m.AdminHomePage) },
      { path: 'usuarios', canActivate: [roleGuard(['admin'])], loadComponent: () => import('./pages/admin-modules').then(m => m.AdminUsersPage) },
      { path: 'blog', loadComponent: () => import('./pages/admin-modules').then(m => m.AdminBlogPage) },
      { path: 'votaciones', canActivate: [roleGuard(['admin'])], loadComponent: () => import('./pages/admin-modules').then(m => m.AdminVotesPage) },
      { path: 'archivo', canActivate: [roleGuard(['admin'])], loadComponent: () => import('./pages/admin-modules').then(m => m.AdminArchivePage) },
      { path: 'lore', loadComponent: () => import('./pages/admin-modules').then(m => m.AdminLorePage) },
      { path: 'sitio', canActivate: [roleGuard(['admin'])], loadComponent: () => import('./pages/admin-modules').then(m => m.AdminSitePage) },
      { path: 'foro', loadComponent: () => import('./pages/admin-modules').then(m => m.AdminForumPage) },
    ],
  },
  { path: '**', title: 'Te perdiste en la Grieta', loadComponent: () => import('./shared/not-found').then(m => m.NotFoundPage) },
];
