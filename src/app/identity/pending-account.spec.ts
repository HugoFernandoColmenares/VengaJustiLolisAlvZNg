import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDENTITY, IdentityPort } from './identity.port';
import { PendingAccount } from './pending-account';

describe('PendingAccount', () => {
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

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PendingAccount],
      providers: [provideZonelessChangeDetection(), { provide: IDENTITY, useValue: identity }],
    });
  });

  it('dice rechazada o pendiente según el estado', async () => {
    const fixture = TestBed.createComponent(PendingAccount);
    fixture.componentRef.setInput('status', 'rejected');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Tu solicitud fue rechazada');
    expect(fixture.nativeElement.textContent).not.toContain('tiene que aceptarte');

    fixture.componentRef.setInput('status', 'pending');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Tu cuenta está pendiente de aprobación');
    expect(fixture.nativeElement.textContent).toContain('tiene que aceptarte');
  });
});
