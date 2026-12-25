import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppUser } from '../core/backend/models';
import { IDENTITY, IdentityPort } from './identity.port';
import { FORUM, ForumPort } from '../forum/forum.port';
import { SITE, SitePort } from '../site/site.port';
import { DEFAULT_SITE } from '../site/site-defaults';
import { AccountPage } from './account-page';

const forum = {
  getPublicProfile: async () => null,
  savePublicProfile: async () => undefined,
} as unknown as ForumPort;

const kevin: AppUser = {
  uid: 'user-kevin', displayName: 'Kevin', nickname: 'Kevin', birthday: null,
  email: 'kevin@example.com', photoURL: null, isAdmin: false, isStaff: false, role: 'user', status: 'pending', registrationError: null,
};

function identityFor(user: AppUser | null, updateProfile = async () => undefined, kind: IdentityPort['kind'] = 'local'): IdentityPort {
  return {
    kind,
    user: signal(user),
    ready: signal(true),
    whenReady: () => Promise.resolve(),
    signIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
    getIdToken: () => Promise.reject(new Error('demo')),
    listUsers: () => Promise.resolve([]),
    setUserStatus: () => Promise.resolve(),
    setUserRole: () => Promise.resolve(),
    retryRegistration: () => Promise.resolve(),
    updateProfile,
  };
}

describe('AccountPage', () => {
  async function render(port: IdentityPort) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AccountPage],
      providers: [
        provideZonelessChangeDetection(), provideRouter([]),
        { provide: IDENTITY, useValue: port }, { provide: FORUM, useValue: forum },
        { provide: SITE, useValue: { getSiteConfig: async () => DEFAULT_SITE, getLoreCast: async () => ({ characters: [], factions: [] }) } as unknown as SitePort },
      ],
    });
    const fixture = TestBed.createComponent(AccountPage);
    await fixture.whenStable();
    return fixture;
  }

  it('sin sesión ofrece Google y, en demo, las cuentas de prueba', async () => {
    const fixture = await render(identityFor(null));
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Entrar como admin de prueba');
    expect(text).toContain('Entrar como Kevin (pendiente)');
    expect(fixture.nativeElement.querySelector('input[type="email"]')).toBeNull();
  });

  it('el correo se lee y el apodo vacío no se guarda', async () => {
    const updateProfile = async () => undefined;
    const fixture = await render(identityFor(kevin, updateProfile));
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('kevin@example.com');
    expect(text).toContain('Sin fecha');
    expect(text).toContain('Pendiente');
    expect(fixture.nativeElement.querySelector('input[name="nickname"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[name="email"]')).toBeNull();
    const nick = fixture.nativeElement.querySelector('input[name="nickname"]') as HTMLInputElement;
    nick.value = '   ';
    nick.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const save = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
  });

  it('si Google falla, muestra el aviso y no se queda callada', async () => {
    const port = identityFor(null, async () => undefined, 'firebase');
    port.signIn = async () => {
      throw Object.assign(new Error('popup'), { code: 'auth/popup-blocked' });
    };
    const fixture = await render(port);
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((node: HTMLButtonElement) =>
      node.textContent?.includes('Iniciar sesión con Google'),
    ) as HTMLButtonElement;
    button.click();
    await fixture.whenStable();
    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert?.textContent).toContain('bloqueó la ventana');
  });
});
