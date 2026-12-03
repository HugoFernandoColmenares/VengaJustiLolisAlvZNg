import { Component, computed, effect, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IDENTITY } from '../identity/identity.port';
import { PendingAccount } from '../identity/pending-account';
import { AWARDS } from './awards.port';
import { Awards2025Page, settleAwardFragment } from './awards-2025';
import { BarChart } from './bar-chart';
import { AlreadyVotedError, PendingAccountError, canParticipate, errorText } from './domain';
import { WinnerSlab } from './winner-slab';
import { VoteResult } from '../core/backend/models';
import { httpsImageUrl } from '../media/image-optimize.data';

@Component({
  selector: 'app-year-contest',
  imports: [BarChart, RouterLink, PendingAccount, WinnerSlab, Awards2025Page],
  template: `
    @if (data.value()?.archive) {
      <app-awards-2025 />
    } @else {
      <div class="stack">
        <p class="kicker">Un voto por categoría. Cuando cierra, aquí quedan los resultados.</p>

        @if (openCount() > 0) {
          @if (identity.user(); as u) {
            @if (!allowed()) { <app-pending-account [status]="u.status" /> }
          } @else {
            <div class="card card__body center">
              <p>Para votar necesitas iniciar sesión{{ identity.kind === 'local' ? '' : ' con Google' }}.</p>
              <div class="actions">
                <button class="btn btn--pink" type="button" (click)="login()">
                  {{ identity.kind === 'local' ? 'Entrar como admin de prueba' : 'Iniciar sesión con Google' }}
                </button>
                @if (identity.kind === 'local') {
                  <button class="btn" type="button" (click)="loginPending()">Entrar como cuenta pendiente</button>
                }
              </div>
            </div>
          }
        }

        @if (data.isLoading()) { <p class="notice" role="status">Cargando categorías…</p> }
        @if (data.error()) { <p class="notice notice--error" role="alert">No se pudieron cargar las categorías.</p> }
        @if (message(); as m) { <p class="notice" [class.notice--error]="m.error" [class.notice--ok]="!m.error" role="status">{{ m.text }}</p> }

        @if (data.value(); as d) {
          @for (c of d.categories; track c.id) {
            <section class="card" [id]="c.id" [attr.aria-labelledby]="'c-' + c.id">
              <h2 class="card__head" [id]="'c-' + c.id">{{ c.title }}</h2>
              <div class="card__body">
                @if (cover(c.image); as src) { <img class="cover" [src]="src" [alt]="'Portada de ' + c.title"> }
                <p>{{ c.description }}</p>
                @if (!c.open) {
                  <app-winner-slab [label]="tied(d.tallies[c.id]) ? 'Empate' : 'Resultado'" [name]="winner(d.tallies[c.id])" />
                  <app-bar-chart [results]="d.tallies[c.id] ?? []" [label]="'Resultados de ' + c.title" />
                } @else if (d.mine[c.id]; as voted) {
                  <p class="notice notice--ok">✅ Ya votaste por <strong>{{ voted }}</strong>.</p>
                } @else {
                  <fieldset [disabled]="busy() || !allowed()">
                    <legend class="sr-only">Elige tu nominado para {{ c.title }}</legend>
                    <div class="options">
                      @for (n of c.nominees; track n) {
                        <label class="option">
                          <input type="radio" [name]="c.id" [value]="n" (change)="pick(c.id, n)" [checked]="picked()[c.id] === n">
                          @if (photo(c.nomineeImages, n); as src) { <img [src]="src" alt="" width="48" height="48"> }
                          <span>{{ n }}</span>
                        </label>
                      }
                    </div>
                    <button class="btn btn--yellow" type="button" [disabled]="!picked()[c.id] || !allowed()"
                            aria-label="Confirmar voto. No se puede cambiar después." (click)="vote(c.id)">Confirmar voto</button>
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
    .actions { display: flex; flex-wrap: wrap; gap: 1rem; justify-content: center; }
    fieldset { border: 0; padding: 0; margin: 0; }
    fieldset:disabled { opacity: .6; }
    fieldset:disabled .option { cursor: not-allowed; }
    .options { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr)); margin-bottom: 2rem; }
    .option { display: flex; align-items: center; gap: 1rem; border: var(--bw) solid #000; padding: 1rem 1.4rem; background: #fff; cursor: pointer; font-weight: 700; min-height: 4.8rem; overflow-wrap: anywhere; }
    .option:has(input:checked) { background: var(--c-yellow); box-shadow: var(--sh-sm); }
    .option input { width: 2rem; height: 2rem; accent-color: #000; flex: 0 0 auto; }
    .option img, .cover { object-fit: cover; border: 2px solid #000; }
    .option img { width: 4.8rem; height: 4.8rem; }
    .cover { width: 100%; max-height: 24rem; border-width: var(--bw); margin-bottom: 1.6rem; }
    app-winner-slab { display: block; margin-bottom: 1.6rem; }
  `,
})
export class YearContest {
  readonly year = input.required<number>();
  protected readonly identity = inject(IDENTITY);
  private readonly awards = inject(AWARDS);
  protected readonly picked = signal<Record<string, string>>({});
  protected readonly busy = signal(false);
  protected readonly message = signal<{ text: string; error: boolean } | null>(null);
  protected readonly allowed = computed(() => canParticipate(this.identity.user()));

  protected readonly data = resource({
    params: () => ({
      year: this.year(),
      uid: this.identity.user()?.uid ?? null,
      status: this.identity.user()?.status ?? null,
      admin: this.identity.user()?.isAdmin ?? false,
    }),
    loader: async ({ params }) => {
      const categories = await this.awards.listCategories(params.year);
      if (params.year === 2025 && categories.length === 0) {
        return { archive: true, categories: [], mine: {} as Record<string, string>, tallies: {} as Record<string, VoteResult[]> };
      }
      const mine = await this.awards.myVotes(params.year);
      const tallies: Record<string, VoteResult[]> = {};
      await Promise.all(categories.map(async category => {
        if (!category.open) tallies[category.id] = await this.awards.tally(params.year, category.id);
      }));
      return { archive: false, categories, mine, tallies };
    },
  });

  protected readonly openCount = computed(() => this.data.value()?.categories.filter(c => c.open).length ?? 0);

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

  protected cover(url: string | null | undefined) { return httpsImageUrl(url); }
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
  protected login() {
    this.identity.signIn().catch((error: unknown) => this.message.set({ text: errorText(error, 'No se pudo entrar.'), error: true }));
  }
  protected loginPending() {
    const enter = this.identity.signInPending;
    if (!enter) return;
    enter.call(this.identity).catch((error: unknown) => this.message.set({ text: errorText(error, 'No se pudo entrar.'), error: true }));
  }
  protected pick(cat: string, n: string) { this.picked.update(p => ({ ...p, [cat]: n })); }
  protected async vote(cat: string) {
    const n = this.picked()[cat];
    if (!n || !this.allowed()) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      await this.awards.castVote(this.year(), cat, n);
      this.message.set({ text: `¡Voto registrado por ${n}!`, error: false });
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
