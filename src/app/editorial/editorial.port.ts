import { InjectionToken } from '@angular/core';
import { Post } from '../core/backend/models';

/** Posts. Premios y cuentas se leen por los otros puertos. */
export interface EditorialPort {
  listPosts(): Promise<Post[]>;
  getPost(id: string): Promise<Post | null>;
  createPost(p: { title: string; body: string; tags: string[]; image?: string | null; contestYear?: number | null }): Promise<string>;
}

export const EDITORIAL = new InjectionToken<EditorialPort>('EDITORIAL');
