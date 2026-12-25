import { InjectionToken } from '@angular/core';
import { Category, Poll, VoteResult } from '../core/backend/models';

/** Categorías, votos y conteos. El post y la cuenta no viven aquí. */
export interface AwardsPort {
  listPolls(): Promise<Poll[]>;
  getPoll(id: string): Promise<Poll | null>;
  savePoll(poll: Poll): Promise<void>;
  deletePoll(id: string): Promise<void>;
  listCategories(year: number): Promise<Category[]>;
  saveCategory(cat: Omit<Category, 'id'> & { id?: string }): Promise<void>;
  deleteCategory(year: number, id: string): Promise<void>;
  setCategoryOpen(year: number, id: string, open: boolean): Promise<void>;
  myVotes(year: number): Promise<Record<string, string[]>>;
  castVote(year: number, categoryId: string, nominees: string | string[]): Promise<void>;
  tally(year: number, categoryId: string): Promise<VoteResult[]>;
}

export const AWARDS = new InjectionToken<AwardsPort>('AWARDS');
