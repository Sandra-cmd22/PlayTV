import type { AnyTitulo, CatalogoCompleto, Filme, MediaTipo, Serie } from '../types/catalog';
import { normalizeFilme, normalizeSerie, repartitionCatalogByMediaTipo } from './importExport';
import { probeTmdbMediaTipo, tmdbConfigured } from './tmdb';

const CACHE_KEY = 'playtv_tmdb_media_tipo_v1';
const PROBE_DELAY_MS = 120;

function readCache(): Record<string, MediaTipo> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, MediaTipo>;
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, MediaTipo>): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* quota */
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

async function resolveMediaTipo(
  item: AnyTitulo,
  cache: Record<string, MediaTipo>,
): Promise<MediaTipo> {
  if (item.tmdbId && tmdbConfigured()) {
    const key = String(item.tmdbId);
    const cached = cache[key];
    if (cached) return cached;

    const probed = await probeTmdbMediaTipo(item.tmdbId);
    if (probed) {
      cache[key] = probed;
      return probed;
    }
  }
  if (item.fonteMediaTipo === 'series' || item.tipo === 'series') return 'series';
  return 'movie';
}

export interface ClassifyProgress {
  done: number;
  total: number;
}

/**
 * Reorganiza filmes/séries usando o TMDB como fonte de verdade para cada tmdbId.
 */
export async function classifyCatalogWithTmdb(
  catalog: CatalogoCompleto,
  onProgress?: (p: ClassifyProgress) => void,
): Promise<CatalogoCompleto> {
  if (!tmdbConfigured()) {
    return repartitionCatalogByMediaTipo(catalog);
  }

  const cache = readCache();
  const all = [...catalog.filmes, ...catalog.series];
  const byId = new Map<string, AnyTitulo>();
  for (const t of all) {
    byId.set(t.id, t);
  }
  const targets = [...byId.values()].filter(
    (t) => t.tmdbId && (!t.fonteMediaTipo || t.fonteMediaTipo !== t.tipo),
  );
  const progress: ClassifyProgress = { done: 0, total: targets.length };
  onProgress?.(progress);

  const tipoById = new Map<string, MediaTipo>();

  for (const item of byId.values()) {
    const origem = item.mediaTypeOrigem?.toLowerCase();
    if (origem === 'movie' || origem === 'tv') {
      tipoById.set(item.id, origem === 'tv' ? 'series' : 'movie');
      continue;
    }
    if (item.fonteMediaTipo) {
      tipoById.set(item.id, item.fonteMediaTipo);
    } else if (item.tipo === 'series') {
      tipoById.set(item.id, 'series');
    } else {
      tipoById.set(item.id, 'movie');
    }
  }

  for (let i = 0; i < targets.length; i++) {
    const item = targets[i];
    const tipo = await resolveMediaTipo(item, cache);
    tipoById.set(item.id, tipo);
    progress.done = i + 1;
    onProgress?.({ ...progress });
    const key = item.tmdbId ? String(item.tmdbId) : '';
    if (key && !cache[key]) {
      await sleep(PROBE_DELAY_MS);
    }
  }

  writeCache(cache);

  const filmes: Filme[] = [];
  const series: Serie[] = [];

  for (const item of byId.values()) {
    const tipo = tipoById.get(item.id) || 'movie';
    if (tipo === 'series') {
      series.push(
        normalizeSerie({ ...item, tipo: 'series', fonteMediaTipo: 'series' } as Partial<Serie>),
      );
    } else {
      filmes.push(
        normalizeFilme({ ...item, tipo: 'movie', fonteMediaTipo: 'movie' } as Partial<Filme>),
      );
    }
  }

  return {
    ...catalog,
    filmes,
    series,
    meta: {
      ...catalog.meta,
      atualizadoEm: new Date().toISOString(),
      origem: [catalog.meta.origem, 'tmdb-classify'].filter(Boolean).join('+'),
    },
  };
}