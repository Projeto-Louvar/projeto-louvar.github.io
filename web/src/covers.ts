import type { CatalogIndex } from './catalogIndex';
import { COVER_BY_NAME, normName } from './coverNames';
import coverData from './coverData.json';

export interface Cover { file: string; name: string; artist: string; license: string; page: string; person?: boolean }
export type CoverMap = Record<string, Cover>;

const defaultCovers = coverData as CoverMap;

// nome da pasta (normalizado) → foto, pelo mapa de nomes do acervo novo
const byName = new Map<string, Cover>();
for (const [folder, owner] of Object.entries(COVER_BY_NAME)) {
  const cover = Object.values(defaultCovers).find((c) => c.name === owner);
  if (cover) byName.set(normName(folder), cover);
}

const ownCover = (covers: CoverMap, c: { id: string; name: string }): Cover | undefined =>
  covers[c.id] ?? (covers === defaultCovers ? byName.get(normName(c.name)) : undefined);

// fotos que não entram no sorteio: as do bônus (levam o selo "Bônus") e as infantis
const NOT_IN_POOL = /lan[cç]amentos?|organizada por momento|para cada momento|b[oô]nus|infantis/i;

const hashOf =(s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

/**
 * Foto da coleção (pelo id ou pelo nome da pasta). Sem foto própria, herda a do ancestral mais próximo,
 * EXCETO quando há várias irmãs sem foto (os cantores, os "Vol."): aí cada uma recebe uma foto diferente
 * do acervo de fotos, para a grade não ficar com a mesma imagem repetida.
 */
export function coverFor(idx: CatalogIndex, id: string, covers: CoverMap = defaultCovers): Cover | null {
  const c = idx.collection(id);
  if (!c) return null;
  const own = ownCover(covers, c);
  if (own) return own;
  const parent = c.parentId ? idx.collection(c.parentId) : undefined;
  if (!parent) return null;
  const inherited = coverFor(idx, parent.id, covers);
  const siblings = parent.childIds.map((k) => idx.collection(k)).filter((s): s is NonNullable<typeof s> => !!s);
  const bare = siblings.filter((s) => !ownCover(covers, s));
  if (bare.length < 2) return inherited;
  const taken = new Set([inherited?.file, ...siblings.map((s) => ownCover(covers, s)?.file)]);
  const pool = [...new Map(Object.values(covers).map((v) => [v.file, v])).values()]
    .filter((v) => !taken.has(v.file) && !v.person && !NOT_IN_POOL.test(v.name)) // foto de cantor fica só na pasta dele
    .sort((a, b) => a.file.localeCompare(b.file));
  if (!pool.length) return inherited;
  const i = bare.findIndex((s) => s.id === c.id);
  return pool[(hashOf(parent.id) + i) % pool.length];
}

export interface Credit { collection: string; artist: string; license: string; page: string }

/** Créditos de todas as fotos, em ordem alfabética do nome da coleção. */
export function creditList(idx: CatalogIndex, covers: CoverMap = defaultCovers): Credit[] {
  return Object.entries(covers)
    .map(([id, c]) => ({
      collection: idx.collection(id)?.name ?? c.name,
      artist: c.artist || 'autor não informado',
      license: c.license,
      page: c.page,
    }))
    .sort((a, b) => a.collection.localeCompare(b.collection, 'pt-BR'));
}
