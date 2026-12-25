import { InjectionToken } from '@angular/core';
import { Post, PostTemplate } from '../core/backend/models';

/** Lo que el admin escribe en un post. El id no cambia al editar. */
export interface PostDraft {
  title: string;
  body: string;
  tags: string[];
  image?: string | null;
  contestYear?: number | null;
  template?: PostTemplate | null;
}

/** Posts. Premios y cuentas se leen por los otros puertos. */
export interface EditorialPort {
  listPosts(): Promise<Post[]>;
  getPost(id: string): Promise<Post | null>;
  createPost(p: PostDraft): Promise<string>;
  updatePost(id: string, p: PostDraft): Promise<void>;
  deletePost(id: string): Promise<void>;
}

export const EDITORIAL = new InjectionToken<EditorialPort>('EDITORIAL');
