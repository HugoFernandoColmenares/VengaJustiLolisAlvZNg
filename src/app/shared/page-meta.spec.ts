import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { applyPageMeta, postDescription, restorePageMeta, SITE_ORIGIN } from './page-meta';

describe('page meta', () => {
  it('recorta la descripción del post y publica la URL canónica', () => {
    TestBed.configureTestingModule({});
    const title = TestBed.inject(Title);
    const meta = TestBed.inject(Meta);
    applyPageMeta(title, meta, {
      title: 'Bitácora — VengaJustiLolis',
      description: postDescription(`${'a'.repeat(200)}`),
      path: '/posts/bitacora',
    });
    expect(title.getTitle()).toBe('Bitácora — VengaJustiLolis');
    expect(meta.getTag('name="description"')?.content).toHaveLength(158);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE_ORIGIN}/posts/bitacora`);
    restorePageMeta(title, meta);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE_ORIGIN}/`);
  });
});
