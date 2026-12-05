import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { environment } from '../environments/environment';
import { adminGuard } from './identity/admin.guard';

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
  { path: 'personajes', title: 'Personajes y facciones — VengaJustiLolis', loadComponent: () => import('./lore/characters').then(m => m.CharactersPage) },
  { path: 'posts', title: 'Posts — VengaJustiLolis', loadComponent: () => import('./editorial/posts').then(m => m.PostsPage) },
  { path: 'posts/:id', title: 'Post — VengaJustiLolis', loadComponent: () => import('./editorial/post-detail').then(m => m.PostDetailPage) },
  { path: 'cuenta', title: 'Tu cuenta — VengaJustiLolis', loadComponent: () => import('./identity/account-page').then(m => m.AccountPage) },
  { path: 'admin', title: 'Admin — VengaJustiLolis', canActivate: [adminGuard], loadComponent: () => import('./pages/admin').then(m => m.AdminPage) },
  { path: '**', title: 'Te perdiste en la Grieta', loadComponent: () => import('./pages/not-found').then(m => m.NotFoundPage) },
];
