import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDENTITY, IdentityPort } from '../identity/identity.port';
import { AWARDS, AwardsPort } from './awards.port';
import { CategoryForm } from './category-form';

const awards: AwardsPort = {
  listPolls: async () => [],
  getPoll: async () => null,
  savePoll: async () => undefined,
  deletePoll: async () => undefined,
  listCategories: async () => [],
  saveCategory: async () => undefined,
  deleteCategory: async () => undefined,
  setCategoryOpen: async () => undefined,
  myVotes: async () => ({}),
  castVote: async () => undefined,
  tally: async () => [],
  listComments: async () => [],
};

const identity: IdentityPort = {
  kind: 'local',
  user: signal(null),
  ready: signal(true),
  whenReady: () => Promise.resolve(),
  signIn: () => Promise.resolve(),
  signOut: () => Promise.resolve(),
  getIdToken: () => Promise.reject(new Error('demo')),
  listUsers: () => Promise.resolve([]),
  setUserStatus: () => Promise.resolve(),
  setUserRole: () => Promise.resolve(),
  retryRegistration: () => Promise.resolve(),
  updateProfile: () => Promise.resolve(),
};

describe('CategoryForm', () => {
  it('explica por qué no se puede guardar un nominado con punto', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [CategoryForm],
      providers: [
        provideZonelessChangeDetection(),
        { provide: AWARDS, useValue: awards },
        { provide: IDENTITY, useValue: identity },
      ],
    });
    const fixture = TestBed.createComponent(CategoryForm);
    fixture.componentRef.setInput('year', 2026);
    await fixture.whenStable();
    const create = [...fixture.nativeElement.querySelectorAll('button')].find(button => button.textContent?.includes('Crear pregunta')) as HTMLButtonElement;
    create.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const title = fixture.nativeElement.querySelector('#ct') as HTMLInputElement;
    const names = fixture.nativeElement.querySelector('#cn') as HTMLTextAreaElement;
    title.value = 'Rara';
    title.dispatchEvent(new Event('input'));
    names.value = 'Dra. Arándanos';
    names.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('punto');
    const save = [...fixture.nativeElement.querySelectorAll('button')].find(button => button.textContent?.includes('Guardar'));
    expect(save?.disabled).toBe(true);
  });
});
