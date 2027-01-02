import { loadSyncState } from '../../services/catalogSync';
import type { CatalogoCompleto } from '../../types/catalog';
import type { AnyTitulo } from '../../types/catalog';
import { enrichRowTitleLogo } from '../lib/homeTopicLogos';
import type { HomeFeedFilter, TvRow } from '../lib/rows';

const STORAGE_KEY = 'playtv_browse_layout_v1';
const MAX_LAYOUTS = 12;

interface CachedRow {
  id: string;
  title: string;
  itemIds: string[];
}

export interface BrowseLayoutCache {
  fingerprint: string;
  heroIds: string[];
  rows: CachedRow[];
  savedAt: string;
}

type LayoutStore = Record<string, BrowseLayoutCache>;

let memoryStore: LayoutStore | null = null;

function readStore(): LayoutStore {
  if (memoryStore) return memoryStore;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memoryStore = {};
      return memoryStore;
    }
    const parsed = JSON.parse(raw) as LayoutStore | BrowseLayoutCache;
    if (parsed && typeof parsed === 'object' && 'fingerprint' in parsed && 'rows' in parsed) {
      const legacy = parsed as BrowseLayoutCache;
      memoryStore = { [legacy.fingerprint]: legacy };
      return memoryStore;
    }
    memoryStore = (parsed as LayoutStore) ?? {};
    return memoryStore;
  } catch {
    memoryStore = {};
    return memoryStore;
  }
}

function writeStore(store: LayoutStore): void {
  const keys = Object.keys(store);
  if (keys.length > MAX_LAYOUTS) {
    const sorted = keys
      .map((k) => ({ k, savedAt: store[k]?.savedAt ?? '' }))
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      .slice(MAX_LAYOUTS);
    const drop = new Set(keys.filter((k) => !sorted.some((s) => s.k === k)));
    for (const k of drop) delete store[k];
  }
  memoryStore = store;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* quota */
  }
}

export function browseCacheFingerprint(input: {
  catalog: CatalogoCompleto | null;
  tituloCount: number;
  section: string;
  generoSlug: string | null;
  homeFilter: HomeFeedFilter;
  recentIds: string[];
  /** Incrementa quando tags TMDB da home são atualizadas. */
  homeTopicsRev?: number;
}): string {
  const sync = loadSyncState();
  const meta = input.catalog?.meta;
  const parts = [
    'home-curated-v4-streaming-collections',
    meta?.atualizadoEm ?? 'no-meta',
    sync.ultimaAtualizacaoRemota ?? 'no-sync',
    String(input.tituloCount),
    input.section,
    input.generoSlug ?? '',
    input.homeFilter,
    input.recentIds.slice(0, 32).join(','),
    String(input.homeTopicsRev ?? 0),
  ];
  return parts.join('|');
}

export function readBrowseLayoutCache(fingerprint: string): BrowseLayoutCache | null {
  const store = readStore();
  const cached = store[fingerprint];
  if (!cached?.fingerprint || !Array.isArray(cached.rows)) return null;
  return cached;
}

export function writeBrowseLayoutCache(
  fingerprint: string,
  heroItems: AnyTitulo[],
  rows: TvRow[],
): void {
  const payload: BrowseLayoutCache = {
    fingerprint,
    heroIds: heroItems.map((t) => t.id),
    rows: rows.map((r) => ({
      id: r.id,
      title: r.title,
      itemIds: r.items.map((t) => t.id),
    })),
    savedAt: new Date().toISOString(),
  };
  const store = readStore();
  store[fingerprint] = payload;
  writeStore(store);
}

export function invalidateBrowseLayoutCache(): void {
  memoryStore = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function hydrateBrowseRows(
  cached: BrowseLayoutCache,
  byId: Map<string, AnyTitulo>,
): TvRow[] | null {
  const rows: TvRow[] = [];
  for (const row of cached.rows) {
    const items: AnyTitulo[] = [];
    for (const id of row.itemIds) {
      const t = byId.get(id);
      if (!t) return null;
      items.push(t);
    }
    if (items.length) rows.push(enrichRowTitleLogo({ id: row.id, title: row.title, items }));
  }
  return rows.length ? rows : null;
}

export function hydrateHeroItems(
  cached: BrowseLayoutCache,
  byId: Map<string, AnyTitulo>,
): AnyTitulo[] | null {
  const items: AnyTitulo[] = [];
  for (const id of cached.heroIds) {
    const t = byId.get(id);
    if (!t) return null;
    items.push(t);
  }
  return items.length ? items : null;
}
