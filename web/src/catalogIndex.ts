import { BONUS_PATTERN, bonusIds, exclusiveIds, withExclusiveBonus } from '../../shared/bonus';
import type { Catalog, Collection, Track } from '../../shared/catalog';

export { BONUS_PATTERN };

export interface HomeSection { title: string; collections: Collection[] }

/** Mesma música = mesma chave (catálogos antigos, sem songId, usam o arquivo). */
export const songKey = (t: Track) => t.songId ?? t.md5;

// Pastas de lançamentos formam a seção Bônus (ver shared/bonus.ts).
export const BONUS_TITLE = 'Bônus';

// Ajustes de nome feitos no site, sem precisar renomear a pasta no Drive
const RENAMES: [RegExp, string][] = [
  [/lan[cç]amentos 2026/i, 'Lançamentos 2027'],
  // "Top 100" prometeria 100 músicas; sem repetições as pastas têm menos
  [/\btop\s*\d+\s+/i, 'Top '],
];

/** Nome para mostrar: tira prefixos de organização do Drive ("Bônus 1 - ", "Louvores - ") e aplica RENAMES. */
export function displayName(name: string): string {
  for (const [re, to] of RENAMES) name = name.replace(re, to);
  return name.replace(/^\s*b[oô]nus\s*\d*\s*[-–:]\s*/i, '').replace(/^\s*louvores\s*[-–:]\s*/i, '').trim() || name;
}

export class CatalogIndex {
  private cols: Map<string, Collection>;
  private trks: Map<string, Track>;
  private totals = new Map<string, number>();
  private locked: Set<string>;

  readonly data: Catalog;
  private lockedTrks: Track[];

  /** lockBonus: versão pública, em que as coleções bônus aparecem trancadas. */
  constructor(catalog: Catalog, opts: { lockBonus?: boolean } = {}) {
    // Música repetida fica só no bônus (o build já aplica; aqui garante o mesmo em testes e no modo dev)
    const data = (this.data = withExclusiveBonus(catalog));
    this.cols = new Map(data.collections.map((c) => [c.id, { ...c, name: displayName(c.name) }]));
    this.locked = opts.lockBonus ? bonusIds(data.collections, data.rootId) : new Set();
    // Na versão trancada, as músicas bônus não tocam nem entram nas listas; só aparecem trancadas na busca
    this.trks = new Map(data.tracks.filter((t) => !this.locked.has(t.collectionId)).map((t) => [t.id, t]));
    this.lockedTrks = data.tracks.filter((t) => this.locked.has(t.collectionId));
    this.allById = new Map(data.tracks.map((t) => [t.id, t]));
  }
  private allById: Map<string, Track>;
  private songSets = new Map<string, Set<string>>();
  private where?: Map<string, Collection[]>;

  get root(): Collection {
    return this.cols.get(this.data.rootId)!;
  }

  collection(id: string): Collection | undefined {
    return this.cols.get(id);
  }

  track(id: string): Track | undefined {
    return this.trks.get(id);
  }

  isLocked(id: string): boolean {
    return this.locked.has(id);
  }

  /** Músicas que podem ser buscadas e tocadas nesta versão do site. */
  get playableTracks(): Track[] {
    // sempre a mesma lista: a busca monta o índice uma vez só
    return (this.playable ??= [...this.trks.values()]);
  }
  private playable?: Track[];

  /** Para a busca: as liberadas e, na versão grátis, também as do bônus (que aparecem trancadas). */
  get searchableTracks(): Track[] {
    // uma entrada por música: a liberada, se houver; senão a do bônus (aparece trancada)
    if (!this.searchable) {
      const seen = new Set<string>();
      this.searchable = [...this.playableTracks, ...this.lockedTrks].filter((t) => !seen.has(songKey(t)) && !!seen.add(songKey(t)));
    }
    return this.searchable;
  }

  /** Playlists em que a música está (com ou sem cadeado), na ordem do acervo. */
  playlistsOf(t: Track): Collection[] {
    if (!this.where) {
      this.where = new Map();
      for (const col of this.cols.values()) {
        if (col.id === this.data.rootId) continue;
        const keys = new Set(col.trackIds.map((id) => this.allById.get(id)).filter((x): x is Track => !!x).map(songKey));
        for (const k of keys) (this.where.get(k) ?? this.where.set(k, []).get(k)!).push(col);
      }
    }
    return this.where.get(songKey(t)) ?? [];
  }
  private searchable?: Track[];

  /** A música é do bônus e está trancada nesta versão? */
  isLockedTrack(t: Track): boolean {
    return this.locked.has(t.collectionId);
  }

  /** Todas as músicas da coleção e das subpastas, sem repetir o mesmo áudio. */
  allTracksUnder(id: string): Track[] {
    const out: Track[] = [];
    const seen = new Set<string>();
    const walk = (cid: string) => {
      for (const t of this.tracksOf(cid)) if (!seen.has(songKey(t))) { seen.add(songKey(t)); out.push(t); }
      for (const k of this.cols.get(cid)?.childIds ?? []) walk(k);
    };
    walk(id);
    return out;
  }

  tracksOf(id: string): Track[] {
    // dentro da mesma playlist, cada música uma vez só (o sync já faz; aqui garante para catálogos antigos)
    const seen = new Set<string>();
    return (this.cols.get(id)?.trackIds ?? []).map((t) => this.trks.get(t))
      .filter((t): t is Track => !!t && !seen.has(songKey(t)) && !!seen.add(songKey(t)));
  }

  /** Músicas diferentes na coleção e nas subpastas (com ou sem cadeado). */
  private songsUnder(id: string): Set<string> {
    const hit = this.songSets.get(id);
    if (hit) return hit;
    const c = this.cols.get(id);
    const set = new Set<string>();
    for (const tid of c?.trackIds ?? []) { const t = this.allById.get(tid); if (t) set.add(songKey(t)); }
    for (const k of c?.childIds ?? []) for (const s of this.songsUnder(k)) set.add(s);
    this.songSets.set(id, set);
    return set;
  }

  childrenOf(id: string): Collection[] {
    // coleção que ficou vazia (todas as músicas foram para o bônus) não aparece
    return (this.cols.get(id)?.childIds ?? []).map((c) => this.cols.get(c)).filter((c): c is Collection => !!c && this.totalTracks(c.id) > 0);
  }


  totalTracks(id: string): number {
    // quantas músicas diferentes (sem contar repetição entre as subpastas)
    const hit = this.totals.get(id);
    if (hit !== undefined) return hit;
    const n = this.songsUnder(id).size;
    this.totals.set(id, n);
    return n;
  }

  /** Coleções do bônus (só a mais externa de cada ramo), na ordem do acervo. */
  bonusCollections(): Collection[] {
    const isBonus = (c: Collection) => c.id !== this.root.id && BONUS_PATTERN.test(c.name);
    return [...this.cols.values()].filter((c) => {
      if (!isBonus(c)) return false;
      for (let p = c.parentId ? this.cols.get(c.parentId) : undefined; p; p = p.parentId ? this.cols.get(p.parentId) : undefined) {
        if (isBonus(p)) return false;
      }
      return true;
    });
  }

  /** Todas as músicas do bônus, sem repetir. */
  bonusTracks(): Track[] {
    const seen = new Set<string>();
    return this.bonusCollections().flatMap((c) => this.allTracksUnder(c.id)).filter((t) => !seen.has(songKey(t)) && !!seen.add(songKey(t)));
  }

  /** Lançamentos exclusivos: músicas das pastas exclusivas que não estão em nenhuma playlist grátis (sem repetição). */
  exclusiveCount(): number {
    const excl = exclusiveIds(this.data.collections, this.data.rootId);
    const lockedAll = bonusIds(this.data.collections, this.data.rootId);
    const freeSongs = new Set(this.data.tracks.filter((t) => !lockedAll.has(t.collectionId)).map(songKey));
    return new Set(this.data.tracks.filter((t) => excl.has(t.collectionId) && !freeSongs.has(songKey(t))).map(songKey)).size;
  }

  bonusCount(): number {
    const all = new Set<string>();
    for (const c of this.bonusCollections()) for (const s of this.songsUnder(c.id)) all.add(s);
    return all.size;
  }

  /** Seções da tela inicial. O bônus não é seção: vira um cartão único dentro da biblioteca (ver renderHome). */
  homeSections(): HomeSection[] {
    const isBonus = (c: Collection) => c.id !== this.root.id && BONUS_PATTERN.test(c.name);
    const sections: HomeSection[] = [];
    const loose: Collection[] = [];
    if (this.root.trackIds.length) loose.push(this.root);
    for (const c of this.childrenOf(this.root.id)) {
      if (isBonus(c)) continue;
      const kids = this.childrenOf(c.id).filter((k) => !isBonus(k));
      // Pasta "Louvores - Bônus" do Drive: o que não é bônus pago (ex.: Hinos Infantis) vai para a biblioteca
      if (/^b[oô]nus$/i.test(c.name)) loose.push(...kids);
      else if (c.childIds.length) sections.push({ title: c.name, collections: kids });
      if (c.trackIds.length) loose.push(c);
    }
    // Coleções soltas na pasta principal (ex.: Hinos Infantis) entram na biblioteca, não num canto à parte
    if (loose.length) {
      if (sections.length) sections[0] = { ...sections[0], collections: [...sections[0].collections, ...loose] };
      else sections.push({ title: 'Biblioteca', collections: loose });
    }
    return sections;
  }

  backTarget(id: string): string | null {
    const c = this.cols.get(id);
    const p = c?.parentId ? this.cols.get(c.parentId) : undefined;
    if (!p || p.id === this.data.rootId) return null;
    if (p.parentId === this.data.rootId && p.trackIds.length === 0) return null;
    return p.id;
  }
}

export async function loadCatalog(fetchFn: typeof fetch = fetch, url = './catalog.json'): Promise<Catalog> {
  const res = await fetchFn(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Catalog;
}
