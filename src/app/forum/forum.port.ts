import { InjectionToken } from '@angular/core';
import { ForumBoard, ForumPost, ForumReport, ForumThread, PublicProfile } from '../core/backend/models';

export interface ForumPort {
  listBoards(): Promise<ForumBoard[]>;
  saveBoard(board: ForumBoard): Promise<void>;
  deleteBoard(id: string): Promise<void>;
  listThreads(boardId: string): Promise<ForumThread[]>;
  getThread(id: string): Promise<ForumThread | null>;
  listThreadPosts(threadId: string): Promise<ForumPost[]>;
  createThread(input: { boardId: string; title: string; body: string; tags: string[] }): Promise<string>;
  reply(threadId: string, body: string, quote?: { author: string; excerpt: string } | null): Promise<void>;
  editPost(postId: string, body: string): Promise<void>;
  moderateThread(id: string, patch: Partial<Pick<ForumThread, 'pinned' | 'locked' | 'hidden' | 'boardId' | 'title' | 'tags'>>): Promise<void>;
  hidePost(postId: string, hidden: boolean): Promise<void>;
  deleteThread(id: string): Promise<void>;
  getPublicProfile(uid: string): Promise<PublicProfile | null>;
  savePublicProfile(input: { signature: string; birthdayMD: string | null; groupId?: string | null }): Promise<void>;
  reportPost(postId: string, threadId: string, reason: string): Promise<void>;
  listReports(): Promise<ForumReport[]>;
  resolveReport(id: string): Promise<void>;
}

export const FORUM = new InjectionToken<ForumPort>('FORUM');
