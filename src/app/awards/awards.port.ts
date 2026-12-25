import { InjectionToken } from '@angular/core';
import { Category, VoteResult } from '../core/backend/models';

/** Categorías, votos y conteos. El post y la cuenta no viven aquí. */
export interface AwardsPort {
  listCategories(year: number): Promise<Category[]>;
  saveCategory(cat: Omit<Category, 'id'> & { id?: string }): Promise<void>;
  deleteCategory(year: number, id: string): Promise<void>;
  setCategoryOpen(year: number, id: string, open: boolean): Promise<void>;
  myVotes(year: number): Promise<Record<string, string[]>>;
  castVote(year: number, categoryId: string, nominees: string | string[]): Promise<void>;
  tally(year: number, categoryId: string): Promise<VoteResult[]>;
}

export const AWARDS = new InjectionToken<AwardsPort>('AWARDS');
