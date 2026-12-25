import { Component, computed, effect, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DemoSignIn } from '../identity/demo-sign-in';
import { IDENTITY } from '../identity/identity.port';
import { PendingAccount } from '../identity/pending-account';
import { AWARDS } from './awards.port';
import { Awards2025Page, awardFragmentHref, scrollToAwardFragment, settleAwardFragment } from './awards-2025';
import { BarChart } from './bar-chart';
import { AlreadyVotedError, PendingAccountError, canVote, categoryIsOpen, choiceModeOf, errorText, hasNickname } from './domain';
import { WinnerSlab } from './winner-slab';
import { Category, Poll, VoteResult } from '../core/backend/models';
import { httpsImageUrl } from '../media/image-optimize.data';
import { SITE } from '../site/site.port';
import { comicHero } from '../shared/comic-fill';
import { daysUntil } from '../shared/list-query';

@Component({
  selector: 'app-year-contest',
  imports: [BarChart, RouterLink, PendingAccount, WinnerSlab, Awards2025Page, DemoSignIn],
  template: `
    @if (data.value()?.archive) {
      <app-awards-2025 />
    } @else {
      <div class="stack">
        @if (data.value()?.poll; as poll) {
          <section class="card card__body">
            <h2 class="section-title">{{ poll.title }}</h2>
            <p>{{ poll.description }}</p>
            <p class="hint">Estado: {{ statusLabel(poll.status) }}@if (daysLeft() !== null) { · {{ daysLeft() }} días para finalizar }</p>
          </section>
        }
        <p class="kicker">Un voto por categoría. El voto es definitivo: no se puede cambiar después.</p>

        @if (openCount() > 0) {
          <p class="notice" role="status">{{ votedCount() }} de {{ openCount() }} votadas</p>
          <nav class="jump" aria-label="Categorías de este año">
            @for (c of data.value()?.categories ?? []; track c.id) {
              <a class="btn" [href]="fragmentHref(c.id)" (click)="go($event, c.id)">{{ c.title }}</a>
            }
          </nav>
        }

        @if (openCount() > 0) {
          @if (identity.user(); as u) {
            @if (!named()) {
              <p class="notice">Elige un apodo en <a routerLink="/cuenta">Tu cuenta</a> para poder votar. La aprobación de un admin sigue siendo aparte.</p>
            } @else if (!allowed()) { <app-pending-account [status]="u.status" /> }
          } @else {
            <div class="card card__body center">
              <p>Para votar necesitas iniciar sesión{{ identity.kind === 'local' ? '' : ' con Google' }}.</p>
              <div class="actions">
                <button class="btn btn--pink" type="button" (click)="login()">
                  {{ identity.kind === 'local' ? 'Entrar como admin de prueba' : 'Iniciar sesión con Google' }}
                </button>
                <app-demo-sign-in />
              </div>
            </div>
          }
        }

        @if (data.isLoading()) { <p class="notice" role="status">Cargando categorías…</p> }
        @if (data.error()) { <p class="notice notice--error" role="alert">No se pudieron cargar las categorías.</p> }
        @if (message(); as m) { <p class="notice" [class.notice--error]="m.error" [class.notice--ok]="!m.error" role="status">{{ m.text }}</p> }

        @if (data.value(); as d) {
          @for (c of d.categories; track c.id; let i = $index) {
            <section class="card" [id]="c.id" [attr.aria-labelledby]="'c-' + c.id">
              <h2 class="card__head hero" [id]="'c-' + c.id" [style.background-image]="hero(c, i)">{{ c.title }}</h2>
              <div class="card__body">
                @if (cover(c.image); as src) { <img class="cover" [src]="src" [alt]="'Portada de ' + c.title"> }
                <p>{{ c.description }}</p>
                <p class="hint">{{ choiceModeOf(c) === 'multiple' ? 'Puedes marcar varias opciones.' : 'Elige una sola opción.' }}</p>
                @if (!isOpen(c)) {
                  <app-winner-slab [label]="tied(d.tallies[c.id]) ? 'Empate' : 'Resultado'" [name]="winner(d.tallies[c.id])" />
                  <app-bar-chart [results]="d.tallies[c.id] ?? []" [label]="'Resultados de ' + c.title" />
                } @else if (d.mine[c.id]; as voted) {
                  <p class="stamp">Votado</p>
                  <p class="notice notice--ok">Ya votaste por <strong>{{ voted.join(', ') }}</strong>.</p>
                } @else {
                  <fieldset [disabled]="busy() || !allowed()">
                    <legend class="sr-only">Elige para {{ c.title }}</legend>
                    @if (!allowed()) { <p class="notice">Inicia sesión para marcar.</p> }
                    <div class="options">
                      @for (n of c.nominees; track n) {
                        <label class="option">
                          @if (choiceModeOf(c) === 'multiple') {
                            <input type="checkbox" [name]="c.id" [value]="n" (change)="toggle(c.id, n, $event)" [checked]="pickedMulti(c.id, n)">
                          } @else {
                            <input type="radio" [name]="c.id" [value]="n" (change)="pick(c.id, n)" [checked]="picked()[c.id]?.[0] === n">
                          }
                          @if (photo(c.nomineeImages, n); as src) { <img [src]="src" alt="" width="48" height="48"> }
                          <span>{{ n }}</span>
                        </label>
                      }
                    </div>
                    <p class="hint">Al confirmar, el voto no se puede cambiar.</p>
                    @if (confirming() === c.id) {
                      <p class="notice">Vas a votar por <strong>{{ (picked()[c.id] ?? []).join(', ') }}</strong>. ¿Confirmas?</p>
                      <div class="actions">
                        <button class="btn btn--yellow" type="button" (click)="vote(c.id)">Sí, confirmar voto</button>
                        <button class="btn" type="button" (click)="confirming.set(null)">Cancelar</button>
                      </div>
                    } @else {
                      <button class="btn btn--yellow" type="button" [disabled]="!(picked()[c.id]?.length) || !allowed()"
                              (click)="confirming.set(c.id)">Confirmar voto</button>
                    }
                  </fieldset>
                }
              </div>
            </section>
          } @empty {
            <p class="notice">Todavía no hay categorías para {{ year() }}. Un admin debe crearlas en <a routerLink="/admin">Admin</a>.</p>
          }
        }
      </div>
    }
  `,
  styles: `
    .center { text-align: center; }
    .actions, .jump { display: flex; flex-wrap: wrap; gap: 1rem; }
    .jump { justify-content: center; }
    .jump .btn { font-size: 1.6rem; min-height: 4.4rem; }
    fieldset { border: 0; padding: 0; margin: 0; }
    .options { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr)); margin-bottom: 1.6rem; }
    .option { display: flex; align-items: center; gap: 1rem; border: var(--bw) solid #000; padding: 1rem 1.4rem; background: #fff; cursor: pointer; font-weight: 700; min-height: 4.8rem; overflow-wrap: anywhere; }
    .option:has(input:checked) { background: var(--c-yellow); box-shadow: var(--sh-sm); }
    .option input { width: 2rem; height: 2rem; accent-color: #000; flex: 0 0 auto; }
    .option img, .cover { object-fit: cover; border: 2px solid #000; }
    .option img { width: 4.8rem; height: 4.8rem; }
    .cover { width: 100%; max-height: 24rem; border-width: var(--bw); margin-bottom: 1.6rem; }
    .hero { color: #fff; text-shadow: 2px 2px 0 #000; background-size: cover; background-position: center; min-height: 8rem; }
    .stamp { display: inline-block; font-family: var(--f-display); border: var(--bw) solid #000; padding: .2rem 1rem; background: var(--c-yellow); transform: rotate(-4deg); }
    app-winner-slab { display: block; margin-bottom: 1.6rem; }
  `,
})
export class YearContest {
  readonly year = input.required<number>();
  protected readonly identity = inject(IDENTITY);
  private readonly awards = inject(AWARDS);
  private readonly site = inject(SITE);
  protected readonly picked = signal<Record<string, string[]>>({});
  protected readonly confirming = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly message = signal<{ text: string; error: boolean } | null>(null);
  protected readonly allowed = computed(() => canVote(this.identity.user()));
  protected readonly named = computed(() => hasNickname(this.identity.user()));
  protected readonly choiceModeOf = choiceModeOf;

  protected readonly data = resource({
    params: () => ({
      year: this.year(),
      uid: this.identity.user()?.uid ?? null,
      status: this.identity.user()?.status ?? null,
      admin: this.identity.user()?.isAdmin ?? false,
    }),
    loader: async ({ params }) => {
      const archive = await this.site.getAwardsArchive(params.year);
      const categories = (await this.awards.listCategories(params.year)).filter(c => !c.archived);
      if (archive && categories.length === 0) {
        return { archive: true, poll: null as Poll | null, categories: [], mine: {} as Record<string, string[]>, tallies: {} as Record<string, VoteResult[]> };
      }
      const polls = await this.awards.listPolls();
      const poll = polls.find(item => item.year === params.year) ?? await this.awards.getPoll(`premios-${params.year}`);
      const mine = await this.awards.myVotes(params.year);
      const tallies: Record<string, VoteResult[]> = {};
      await Promise.all(categories.map(async category => {
        if (!categoryIsOpen(category)) tallies[category.id] = await this.awards.tally(params.year, category.id);
      }));
      return { archive: false, poll, categories, mine, tallies };
    },
  });

  protected readonly openCount = computed(() => this.data.value()?.categories.filter(c => categoryIsOpen(c)).length ?? 0);
  protected readonly votedCount = computed(() => {
    const d = this.data.value();
    if (!d) return 0;
    return d.categories.filter(c => categoryIsOpen(c) && d.mine[c.id]?.length).length;
  });

  constructor() {
    let settled = false;
    effect(() => {
      const ready = this.data.value();
      if (settled || !ready || ready.archive) return;
      const id = location.hash.replace(/^#/, '');
      if (!id || !ready.categories.some(category => category.id === id)) return;
      settled = true;
      settleAwardFragment(id);
    });
  }

  protected fragmentHref(id: string): string {
    return awardFragmentHref(location.pathname, id);
  }
  protected go(e: Event, id: string) {
    e.preventDefault();
    scrollToAwardFragment(id);
    history.replaceState(null, '', `${location.pathname}#${id}`);
  }
  protected isOpen(c: Category) { return categoryIsOpen(c); }
  protected cover(url: string | null | undefined) { return httpsImageUrl(url); }
  protected hero(c: Category, i: number) { return comicHero(httpsImageUrl(c.image), i); }
  protected photo(images: { name: string; image: string }[] | undefined, name: string) {
    return httpsImageUrl(images?.find(item => item.name === name)?.image);
  }
  protected winner(results: VoteResult[] | undefined) {
    const top = results?.filter(r => r.votes > 0) ?? [];
    if (!top.length) return 'Sin votos todavía';
    const best = top[0]?.votes ?? 0;
    return top.filter(r => r.votes === best).map(r => r.name).join(', ');
  }
  protected tied(results: VoteResult[] | undefined) {
    return this.winner(results).includes(', ');
  }
  protected daysLeft() { return daysUntil(this.data.value()?.poll?.closesAt); }
  protected statusLabel(status: string) {
    if (status === 'open') return 'Abierta';
    if (status === 'closed') return 'Cerrada';
    if (status === 'archived') return 'Archivada';
    return 'Borrador';
  }
  protected login() {
    this.identity.signIn().catch((error: unknown) => this.message.set({ text: errorText(error, 'No se pudo entrar.'), error: true }));
  }
  protected pick(cat: string, n: string) { this.picked.update(p => ({ ...p, [cat]: [n] })); this.confirming.set(null); }
  protected pickedMulti(cat: string, n: string) { return this.picked()[cat]?.includes(n) ?? false; }
  protected toggle(cat: string, n: string, event: Event) {
    const on = (event.target as HTMLInputElement).checked;
    this.picked.update(p => {
      const current = new Set(p[cat] ?? []);
      if (on) current.add(n); else current.delete(n);
      return { ...p, [cat]: [...current] };
    });
    this.confirming.set(null);
  }
  protected async vote(cat: string) {
    const picks = this.picked()[cat] ?? [];
    if (!picks.length || !this.allowed()) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      await this.awards.castVote(this.year(), cat, picks);
      this.message.set({ text: `Voto registrado por ${picks.join(', ')}.`, error: false });
      this.confirming.set(null);
    } catch (error: unknown) {
      const text = error instanceof AlreadyVotedError || error instanceof PendingAccountError
        ? error.message
        : 'No se pudo registrar el voto. ' + errorText(error, 'Inténtalo otra vez.');
      this.message.set({ text, error: true });
    } finally {
      this.busy.set(false);
      this.data.reload();
    }
  }
}
