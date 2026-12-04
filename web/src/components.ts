import type { Collection, Track } from '../../shared/catalog';
import type { CatalogIndex } from './catalogIndex';
import { h } from './dom';
import { coverFor } from './covers';
import { collectionDownloadMode, downloadSequential } from './downloads';
import { countLabel } from './format';
import { hrefFor } from './router';
import type { Ctx } from './views';

export function searchForm(q: string): HTMLFormElement {
  const input = h('input', {
    type: 'search', name: 'q', value: q, placeholder: 'Música ou cantor',
    'aria-label': 'Buscar música', enterkeyhint: 'search', autocomplete: 'off',
  });
  return h('form', {
    class: 'search', role: 'search',
    onsubmit: (e: Event) => {
      e.preventDefault();
      const value = input.value.trim();
      if (value) location.hash = hrefFor({ name: 'search', q: value });
    },
  }, input, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Buscar'));
}

/** Foto da capa (decorativa: o nome da coleção já está escrito ao lado ou embaixo). */
export function coverImage(idx: CatalogIndex, id: string, cls: string): HTMLElement {
  const cover = coverFor(idx, id);
  return cover
    ? h('img', { class: cls, src: cover.file, alt: '', loading: 'lazy', decoding: 'async', width: '600', height: '600' })
    : h('span', { class: `${cls} is-empty`, 'aria-hidden': 'true' });
}

export function lockBadge(): HTMLElement {
  const b = h('span', { class: 'lock-badge', 'aria-hidden': 'true' }); // o texto "para apoiadores" já informa
  b.innerHTML = GIFT_SVG + '<span>Bônus</span>';
  return b;
}
const GIFT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z"/></svg>';

/** Cartão único do Bônus, encaixado na grade da biblioteca. Trancado na versão grátis. */
export function bonusTile(idx: CatalogIndex, locked: boolean): HTMLElement | null {
  const cols = idx.bonusCollections();
  if (!cols.length) return null;
  const cover = cols.find((c) => /lan[cç]amento/i.test(c.name)) ?? cols[0];
  const count = countLabel(idx.bonusCount()); // músicas do bônus, cada uma contada uma vez
  return h('a', { class: locked ? 'tile is-locked is-bonus' : 'tile is-bonus', href: hrefFor({ name: 'bonus' }) },
    h('span', { class: 'tile-media' }, coverImage(idx, cover.id, 'tile-img'), locked ? lockBadge() : null),
    h('span', { class: 'tile-body' },
      h('span', { class: 'tile-name' }, 'Bônus'),
      h('span', { class: 'tile-count' }, locked ? `${count} · para apoiadores` : count)));
}

/** Grade de cartões. "extra" (o cartão do Bônus) entra por último, depois de todas as pastas. */
export function tileGrid(idx: CatalogIndex, cols: Collection[], extra: HTMLElement | null = null): HTMLElement {
  // pastas trancadas (Bônus) sempre depois das liberadas, mantendo a ordem do Drive em cada grupo
  const ordered = [...cols.filter((c) => !idx.isLocked(c.id)), ...cols.filter((c) => idx.isLocked(c.id))];
  const tiles = ordered.map((c) => {
    const locked = idx.isLocked(c.id);
    return h('a', { class: locked ? 'tile is-locked' : 'tile', href: hrefFor({ name: 'collection', id: c.id }) },
      h('span', { class: 'tile-media' }, coverImage(idx, c.id, 'tile-img'), locked ? lockBadge() : null),
      h('span', { class: 'tile-body' },
        h('span', { class: 'tile-name' }, c.name),
        h('span', { class: 'tile-count' }, locked ? `${countLabel(idx.totalTracks(c.id))} · para apoiadores` : countLabel(idx.totalTracks(c.id)))));
  });
  if (extra) tiles.push(extra as HTMLAnchorElement);
  return h('div', { class: 'tiles' }, ...tiles);
}

export function trackList(ctx: Ctx, all: Track[], opts: { showPlaylists?: boolean } = {}): HTMLElement {
  // músicas do bônus (versão grátis) aparecem trancadas e ficam fora da fila do tocador
  const tracks = all.filter((t) => !ctx.idx.isLockedTrack(t));
  let n = 0;
  const withPlaylists = (li: HTMLElement, t: Track) => { if (opts.showPlaylists) { const d = playlistsBox(ctx, t); if (d) li.append(d); } return li; };
  const list = h('ol', { class: 'tracks' }, ...all.map((t) => ctx.idx.isLockedTrack(t) ? withPlaylists(lockedRow(t, ++n), t) : withPlaylists((() => {
    const i = tracks.indexOf(t);
    return h('li', { class: 'track', 'data-id': t.id },
      h('button', {
        class: 'track-play', type: 'button', 'aria-label': `Tocar ${t.title}`,
        onclick: () => ctx.player.playQueue(tracks, i),
      },
        h('span', { class: 'track-num', 'aria-hidden': 'true' }, ++n),
        h('span', { class: 'track-text' },
          h('span', { class: 'track-title' }, t.title),
          t.artist ? h('span', { class: 'track-artist' }, t.artist) : null)),
      h('a', { class: 'btn btn-small', href: t.url, download: t.fileName, 'aria-label': `Baixar ${t.title}` }, 'Baixar'));
  })(), t)));
  ctx.onCleanup(ctx.player.subscribe((s) => {
    for (const li of Array.from(list.children) as HTMLElement[]) {
      li.classList.toggle('is-current', !!li.dataset.id && li.dataset.id === s.current?.id); // linha trancada não tem id
    }
  }));
  return list;
}

/** "Está em 5 playlists": botão com caixa que abre a lista de playlists (cada uma também um botão). */
function playlistsBox(ctx: Ctx, t: Track): HTMLElement | null {
  const cols = ctx.idx.playlistsOf(t);
  if (!cols.length) return null;
  const label = cols.length === 1 ? 'Está em 1 playlist' : `Está em ${cols.length} playlists`;
  return h('details', { class: 'in-playlists' },
    h('summary', { class: 'btn btn-small' }, label),
    h('div', { class: 'in-playlists-list' }, ...cols.map((c) =>
      h('a', { class: 'btn btn-small', href: hrefFor({ name: 'collection', id: c.id }) }, ctx.idx.isLocked(c.id) ? `🎁 ${c.name}` : c.name))));
}

/** Música do bônus na busca da versão grátis: nome, presente e botão para ver como ganhar. */
function lockedRow(t: Track, n: number): HTMLElement {
  const lock = h('span', { class: 'track-lock', 'aria-hidden': 'true' });
  lock.innerHTML = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z"/></svg>';
  return h('li', { class: 'track is-locked' },
    h('div', { class: 'track-play' },
      h('span', { class: 'track-num', 'aria-hidden': 'true' }, n),
      h('span', { class: 'track-text' },
        h('span', { class: 'track-title' }, lock, t.title),
        h('span', { class: 'track-artist' }, t.artist ? `${t.artist} · Bônus do apoiador` : 'Bônus do apoiador'))),
    h('a', { class: 'btn btn-small btn-unlock', href: hrefFor({ name: 'bonus' }), 'aria-label': `Ver como ganhar ${t.title}` }, 'Ver como ganhar'));
}

export function downloadAll(ctx: Ctx, zipUrls: string[], all: Track[]): HTMLElement | null {
  const tracks = all.filter((t) => t.url && !ctx.idx.isLockedTrack(t)); // só o que dá para baixar nesta versão
  if (!tracks.length) return null;
  const mode = collectionDownloadMode(ctx.platform, zipUrls.length > 0);
  if (mode === 'none') {
    return h('p', { class: 'note' }, 'No iPhone, baixe uma música por vez no botão “Baixar”.');
  }
  if (mode === 'zip') {
    return h('div', { class: 'zip-links' }, ...zipUrls.map((url, i) =>
      h('a', { class: 'btn btn-big', href: url, download: '' },
        zipUrls.length === 1 ? '⬇ Baixar todas (.zip)' : `⬇ Baixar parte ${i + 1} de ${zipUrls.length} (.zip)`)));
  }
  const status = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' });
  const button: HTMLButtonElement = h('button', {
    class: 'btn btn-big', type: 'button',
    onclick: async () => {
      button.disabled = true;
      try {
        await downloadSequential(tracks.map((t) => t.url), (done, total) => {
          status.textContent = done < total
            ? `Baixando ${done + 1} de ${total}… Se aparecer uma pergunta, toque em “Permitir”.`
            : `Pronto! ${countLabel(total)} enviadas para a pasta Downloads.`;
        });
      } catch {
        status.textContent = 'Não foi possível baixar todas. Tente de novo.';
      } finally {
        button.disabled = false;
      }
    },
  }, `⬇ Baixar todas (${countLabel(tracks.length)})`);
  return h('div', { class: 'download-all' }, button, status);
}
