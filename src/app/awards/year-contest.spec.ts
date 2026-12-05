import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AppUser, Category, VoteResult } from '../core/backend/models';
import { IDENTITY, IdentityPort } from '../identity/identity.port';
import { AWARDS, AwardsPort } from './awards.port';
import { YearContest } from './year-contest';

const member: AppUser = {
  uid: 'aprobada', displayName: 'Aprobada', nickname: 'Aprobada', birthday: null, email: null, photoURL: null, isAdmin: false, status: 'approved',
};

function awardsFor(category: Category, mine: Record<string, string>, tally: VoteResult[]): AwardsPort {
  return {
    listCategories: async () => [category],
    saveCategory: async () => undefined,
    deleteCategory: async () => undefined,
    setCategoryOpen: async () => undefined,
    myVotes: async () => mine,
    castVote: async () => undefined,
    tally: async () => tally,
  };
}

function identityFor(user: AppUser | null): IdentityPort {
  return {
    kind: 'local',
    user: signal(user),
    ready: signal(true),
    whenReady: () => Promise.resolve(),
    signIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
    getIdToken: () => Promise.reject(new Error('demo')),
    listUsers: () => Promise.resolve([]),
    setUserStatus: () => Promise.resolve(),
    updateProfile: () => Promise.resolve(),
  };
}

describe('YearContest', () => {
  const open: Category = {
    id: 'miembro-del-ano', year: 2026, title: 'Miembro del Año', description: 'El alma del chat.',
    nominees: ['Feith Noir', 'Kevin'], open: true, order: 1,
  };

  async function render(port: AwardsPort, user: AppUser | null) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [YearContest],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IDENTITY, useValue: identityFor(user) },
        { provide: AWARDS, useValue: port },
      ],
    });
    const fixture = TestBed.createComponent(YearContest);
    fixture.componentRef.setInput('year', 2026);
    await fixture.whenStable();
    return fixture;
  }

  it('no muestra el gráfico mientras la categoría está abierta', async () => {
    const tally = vi.fn(async () => [{ name: 'Feith Noir', votes: 1 }]);
    const fixture = await render({ ...awardsFor(open, { 'miembro-del-ano': 'Feith Noir' }, []), tally }, member);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Ya votaste por');
    expect(text).toContain('Feith Noir');
    expect(fixture.nativeElement.querySelector('app-bar-chart')).toBeNull();
    expect(tally).not.toHaveBeenCalled();
  });

  it('pide el apodo antes de abrir la boleta', async () => {
    const fixture = await render(awardsFor(open, {}, []), { ...member, nickname: '' });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Tu cuenta');
    expect(fixture.nativeElement.querySelector('fieldset')?.disabled).toBe(true);
  });

  it('muestra el gráfico cuando la categoría ya cerró', async () => {
    const closed = { ...open, open: false };
    const fixture = await render(awardsFor(closed, {}, [{ name: 'Feith Noir', votes: 2 }, { name: 'Kevin', votes: 0 }]), member);
    expect(fixture.nativeElement.querySelector('app-bar-chart')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-winner-slab')).not.toBeNull();
  });
});
