import type { Track } from '../../shared/catalog';
import { h } from './dom';
import type { CatalogIndex } from './catalogIndex';
import type { Platform } from './downloads';
import { countLabel } from './format';
import type { InstallState } from './install';
import { installPanel } from './installView';
import type { Player } from './player';
import { hrefFor } from './router';
import { searchTracks } from './search';
import { bonusTile, coverImage, downloadAll, lockBadge, searchForm, tileGrid, trackList } from './components';
import { FULL_EDITION, PIX, PRICES, WHATSAPP_URL } from './edition';
import { ICONS } from './icons';
import { shuffled } from './shuffle';
import { creditList } from './covers';

export interface Ctx {
  idx: CatalogIndex;
  player: Player;
  platform: Platform;
  install: InstallState;
  onCleanup(fn: () => void): void;
}

const page = (...children: (Node | null)[]) => h('main', { class: 'page', id: 'conteudo' }, ...children);
const backLink = (href: string) => h('a', { class: 'btn back', href }, '← Voltar');

export function renderHome(ctx: Ctx): HTMLElement {
  return page(
    h('h1', { class: 'site-title', tabindex: '-1' }, 'Projeto Louvar'),
    searchForm(''),
    ...ctx.idx.homeSections().map((s, i) =>
      h('section', { class: 'section' },
        h('h2', {}, s.title),
        // o Bônus entra como o último cartão da primeira seção (Louvores)
        tileGrid(ctx.idx, s.collections, i === 0 ? bonusTile(ctx.idx, !FULL_EDITION) : null))),
    h('p', { class: 'site-foot' }, FULL_EDITION
      ? h('a', { class: 'btn', href: hrefFor({ name: 'install' }) }, 'Instalar no celular')
      : h('a', { class: 'btn', href: hrefFor({ name: 'install' }) }, '🎁 Instalar no celular · Bônus do apoiador')),
    // Exigência das licenças das fotos (CC BY / BY-SA): indicar onde estão os autores
    h('p', { class: 'photo-note' }, 'Fotos das capas: Wikimedia Commons, licenças Creative Commons. Autores em projeto-louvar.github.io/#/creditos'),
  );
}

export function renderInstall(ctx: Ctx): HTMLElement {
  if (!FULL_EDITION) {
    return page(
      backLink(hrefFor({ name: 'home' })),
      h('h1', { tabindex: '-1' }, 'Instalar no celular'),
      h('p', { class: 'note' }, 'Com o Louvar instalado, ele fica com um ícone na tela do celular, igual a um aplicativo. Essa opção faz parte do Bônus do apoiador, o presente de quem contribui com o projeto.'),
      unlockPanel(),
    );
  }
  return page(
    backLink(hrefFor({ name: 'home' })),
    h('h1', { tabindex: '-1' }, 'Instalar no celular'),
    h('p', { class: 'note' }, 'O Louvar fica com um ícone na tela do celular, igual a um aplicativo. Não ocupa espaço e não pede cadastro.'),
    installPanel(ctx),
  );
}

export function renderCredits(ctx: Ctx): HTMLElement {
  return page(
    backLink(hrefFor({ name: 'home' })),
    h('h1', { tabindex: '-1' }, 'Créditos das fotos'),
    h('p', { class: 'note' }, 'As fotos das capas vêm do Wikimedia Commons e são de uso livre. Obrigado aos autores:'),
    h('ul', { class: 'credits' }, ...creditList(ctx.idx).map((c) =>
      h('li', {},
        h('p', {}, h('b', {}, c.collection), h('br'), `Foto de ${c.artist} · licença ${c.license}`),
        h('a', { class: 'btn btn-small', href: c.page, target: '_blank', rel: 'noopener', 'aria-label': `Ver a foto de ${c.collection}` }, 'Ver a foto')))),
  );
}

export function renderCollection(ctx: Ctx, id: string): HTMLElement {
  const c = ctx.idx.collection(id);
  if (!c) {
    return page(
      backLink(hrefFor({ name: 'home' })),
      h('h1', { tabindex: '-1' }, 'Coleção não encontrada'),
      h('p', { class: 'note' }, 'Ela pode ter sido renomeada ou removida. Volte ao início para escolher outra.'),
    );
  }
  const back = ctx.idx.backTarget(id);
  if (ctx.idx.isLocked(id)) return renderLocked(ctx, id, back);
  const tracks = ctx.idx.tracksOf(id);
  const kids = ctx.idx.childrenOf(id);
  return page(
    backLink(back ? hrefFor({ name: 'collection', id: back }) : hrefFor({ name: 'home' })),
    h('header', { class: 'col-header' },
      coverImage(ctx.idx, id, 'col-img'),
      h('div', { class: 'col-title' },
        h('h1', { tabindex: '-1' }, c.name),
        h('p', {}, countLabel(ctx.idx.totalTracks(id))))),
    tracks.length || kids.length
      ? h('div', { class: 'actions' },
          tracks.length
            ? h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => ctx.player.playQueue(tracks, 0) }, '▶ Tocar tudo')
            : null,
          shuffleButton(ctx, id, !tracks.length),
          // baixar em qualquer etapa: pasta só com subpastas baixa tudo o que está dentro (sem repetir)
          downloadAll(ctx, tracks.length ? c.zipUrls : [], tracks.length ? tracks : ctx.idx.allTracksUnder(id)))
      : null,
    kids.length
      ? h('section', { class: 'section' }, tracks.length ? h('h2', {}, 'Coleções') : null, tileGrid(ctx.idx, kids))
      : null,
    tracks.length ? trackList(ctx, tracks) : null,
  );
}

export function renderBonus(ctx: Ctx): HTMLElement {
  const cols = ctx.idx.bonusCollections();
  const locked = !FULL_EDITION;
  const cover = cols.find((c) => /lan[cç]amento/i.test(c.name)) ?? cols[0];
  const exclusive = ctx.idx.exclusiveCount();
  return page(
    backLink(hrefFor({ name: 'home' })),
    h('header', { class: 'col-header' },
      cover ? (locked ? h('span', { class: 'col-media' }, coverImage(ctx.idx, cover.id, 'col-img'), lockBadge()) : coverImage(ctx.idx, cover.id, 'col-img')) : null,
      h('div', { class: 'col-title' },
        h('h1', { tabindex: '-1' }, 'Bônus'),
        // total de músicas do bônus (sem repetir) + quantos são lançamentos exclusivos
        h('p', {}, [countLabel(ctx.idx.bonusCount()),
          exclusive ? `${exclusive} lançamento${exclusive === 1 ? '' : 's'} exclusivo${exclusive === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')))),
    h('p', { class: 'bonus-intro' }, 'Playlists prontas para cada momento do dia + lançamentos exclusivos + o Louvar instalado no celular, como um aplicativo.'),
    locked
      ? unlockPanel()
      : h('div', { class: 'actions' }, shuffleButton(ctx, () => ctx.idx.bonusTracks(), true), downloadAll(ctx, [], ctx.idx.bonusTracks())),
    cols.length ? h('section', { class: 'section' }, h('h2', {}, locked ? 'O que vem no bônus' : 'Coleções'), tileGrid(ctx.idx, cols)) : null,
  );
}

/** "Tocar aleatório": embaralha todas as músicas da coleção, inclusive das subpastas. */
function shuffleButton(ctx: Ctx, source: string | (() => Track[]), primary: boolean): HTMLElement {
  const icon = h('span', { class: 'btn-icon', 'aria-hidden': 'true' });
  icon.innerHTML = ICONS.shuffle;
  return h('button', {
    class: primary ? 'btn btn-primary btn-big' : 'btn btn-big', type: 'button',
    onclick: () => { const all = typeof source === 'string' ? ctx.idx.allTracksUnder(source) : source(); if (all.length) ctx.player.playQueue(shuffled(all), 0); },
  }, icon, 'Tocar aleatório');
}

function renderLocked(ctx: Ctx, id: string, back: string | null): HTMLElement {
  const c = ctx.idx.collection(id)!;
  return page(
    backLink(back ? hrefFor({ name: 'collection', id: back }) : hrefFor({ name: 'home' })),
    h('header', { class: 'col-header' },
      h('span', { class: 'col-media' }, coverImage(ctx.idx, id, 'col-img'), lockBadge()),
      h('div', { class: 'col-title' },
        h('h1', { tabindex: '-1' }, c.name),
        h('p', {}, countLabel(ctx.idx.totalTracks(id))))),
    unlockPanel(),
  );
}

/** Como ganhar o bônus do apoiador: escolher o valor, fazer o Pix, mandar o comprovante no WhatsApp, receber o link completo. */
function unlockPanel(): HTMLElement {
  const step = (n: number, ...body: (Node | string | null)[]) =>
    h('li', { class: 'unlock-step' }, h('span', { class: 'step-num', 'aria-hidden': 'true' }, String(n)), h('div', { class: 'unlock-body' }, ...body));
  const prices = PRICES.length
    ? h('ul', { class: 'prices' }, ...PRICES.map((p) =>
        h('li', { class: 'price' },
          p.icon ? h('span', { class: 'price-icon', 'aria-hidden': 'true' }, p.icon) : null,
          h('span', { class: 'price-value' },
            p.was ? h('s', { class: 'price-was' }, p.was) : null,
            p.value),
          p.label ? h('span', { class: 'price-label' }, p.label) : null)))
    : null;
  const pix = PIX ? pixBox(PIX) : null;
  return h('section', { class: 'locked-panel' },
    h('h2', {}, 'Bônus do apoiador'),
    h('p', {}, 'Quem contribui com o Projeto Louvar ganha de presente: playlists prontas para cada momento do dia + lançamentos exclusivos + o Louvar instalado no celular.'),
    h('ol', { class: 'unlock-steps' },
      step(1, h('p', {}, PRICES.length > 1 ? 'Escolha o valor da contribuição:' : prices ? 'Valor da contribuição:' : 'Faça sua contribuição.'), prices),
      pix ? step(2, h('p', {}, 'Faça o Pix para esta chave:'), pix) : null,
      step(pix ? 3 : 2, h('p', {}, 'Envie o comprovante pelo WhatsApp.'),
        WHATSAPP_URL
          ? h('a', { class: 'btn btn-primary btn-big', href: WHATSAPP_URL, target: '_blank', rel: 'noopener' }, 'Enviar comprovante pelo WhatsApp')
          : h('p', { class: 'note' }, 'Fale com quem enviou o link do Projeto Louvar.')),
      step(pix ? 4 : 3, h('p', {}, 'Você recebe de presente um link novo, com todo o bônus.'))));
}

function pixBox(pix: NonNullable<typeof PIX>): HTMLElement {
  const status = h('p', { class: 'pix-status', role: 'status' });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pix.copy);
      status.textContent = 'Chave copiada! Agora abra o aplicativo do banco e cole na área do Pix.';
    } catch {
      status.textContent = `Não deu para copiar sozinho. Digite a chave no banco: ${pix.copy}`;
    }
  };
  return h('div', { class: 'pix' },
    h('p', { class: 'pix-kind' }, pix.kind ? `Chave Pix · ${pix.kind}` : 'Chave Pix'),
    h('p', { class: 'pix-key' }, pix.display),
    pix.name ? h('p', { class: 'pix-name' }, pix.name) : null,
    h('button', { class: 'btn', type: 'button', onclick: () => void copy() }, 'Copiar chave Pix'),
    status);
}

export function renderSearch(ctx: Ctx, q: string): HTMLElement {
  const results = q ? searchTracks(ctx.idx.searchableTracks, q) : [];
  const summary = !q
    ? null
    : results.length
      ? h('p', { class: 'note', role: 'status' }, `${countLabel(results.length)} encontrada${results.length === 1 ? '' : 's'} para “${q}”`)
      : h('p', { class: 'note', role: 'status' }, `Nenhuma música encontrada para “${q}”. Tente só uma palavra do nome.`);
  return page(
    backLink(hrefFor({ name: 'home' })),
    h('h1', { tabindex: '-1' }, 'Buscar'),
    searchForm(q),
    summary,
    results.length ? trackList(ctx, results, { showPlaylists: true }) : null,
  );
}

export function renderError(retry: () => void): HTMLElement {
  return h('main', { class: 'page error-screen' },
    h('h1', {}, 'Sem conexão'),
    h('p', {}, 'Não foi possível carregar as músicas. Verifique a internet e tente de novo.'),
    h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: retry }, 'Tentar de novo'));
}
