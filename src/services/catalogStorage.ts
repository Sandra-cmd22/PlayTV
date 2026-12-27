import { GENEROS_PADRAO } from '../data/generosPadrao';
import { publicAssetUrl } from '../lib/publicAssetUrl';
import { posterForTitulo } from '../lib/mediaImages';
import type { CatalogoCompleto, Filme, Genero, Serie } from '../types/catalog';
import { mergeCatalog, migrateCatalogMediaFields, parseCatalogJson } from './importExport';

const STORAGE_KEY = 'playtv_catalog_v1';

export function catalogoVazio(): CatalogoCompleto {
  const now = new Date().toISOString();
  return {
    meta: { version: 1, atualizadoEm: now, origem: 'play-tv-local' },
    generos: [...GENEROS_PADRAO],
    filmes: [],
    series: [],
  };
}

function mergeGeneros(base: Genero[], incoming: Genero[]): Genero[] {
  const map = new Map<string, Genero>();
  base.forEach((g) => map.set(g.slug, g));
  incoming.forEach((g) => {
    if (!map.has(g.slug)) map.set(g.slug, g);
  });
  return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function normalizarCatalogo(raw: Partial<CatalogoCompleto>): CatalogoCompleto {
  const base = catalogoVazio();
  const draft: CatalogoCompleto = {
    meta: { ...base.meta, ...(raw.meta || {}), atualizadoEm: new Date().toISOString() },
    generos: mergeGeneros(base.generos, raw.generos || []),
    filmes: (raw.filmes || []) as Filme[],
    series: (raw.series || []) as Serie[],
  };
  return migrateCatalogMediaFields(draft);
}

export function loadCatalogFromStorage(): CatalogoCompleto | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizarCatalogo(JSON.parse(raw) as CatalogoCompleto);
  } catch {
    return null;
  }
}

export function saveCatalogToStorage(catalog: CatalogoCompleto): void {
  const payload: CatalogoCompleto = {
    ...catalog,
    meta: { ...catalog.meta, atualizadoEm: new Date().toISOString() },
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 12_000,
  init?: RequestInit,
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return res;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function loadJsonArray<T>(url: string): Promise<T[]> {
  try {
    const res = await fetchWithTimeout(url);
    if (!res?.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

let seedLoadPromise: Promise<CatalogoCompleto> | null = null;

function tituloTemPoster(t: Filme | Serie): boolean {
  return Boolean(posterForTitulo(t as Filme & Record<string, unknown>)?.trim());
}

async function loadSeedCatalogFromNetwork(): Promise<CatalogoCompleto> {
  let merged: Partial<CatalogoCompleto> = catalogoVazio();
  try {
    const res = await fetchWithTimeout(publicAssetUrl('data/catalogo_completo.json'));
    if (res?.ok) {
      merged = (await res.json()) as Partial<CatalogoCompleto>;
    }
  } catch {
    /* mantém base vazia */
  }

  const [filmesFile, seriesFile, generosFile] = await Promise.all([
    loadJsonArray<Filme>(publicAssetUrl('data/filmes.json')),
    loadJsonArray<Serie>(publicAssetUrl('data/series.json')),
    loadJsonArray<Genero>(publicAssetUrl('data/generos.json')),
  ]);

  if (filmesFile.length) merged.filmes = filmesFile;
  if (seriesFile.length) merged.series = seriesFile;
  if (generosFile.length) merged.generos = generosFile;

  return normalizarCatalogo(merged);
}

export async function loadSeedCatalog(): Promise<CatalogoCompleto> {
  if (!seedLoadPromise) {
    seedLoadPromise = loadSeedCatalogFromNetwork();
  }
  return seedLoadPromise;
}

function storedHasTitles(cat: CatalogoCompleto | null): boolean {
  return Boolean(cat && (cat.filmes.length > 0 || cat.series.length > 0));
}

async function mergeSeedPostersIfNeeded(stored: CatalogoCompleto): Promise<CatalogoCompleto> {
  try {
    const seed = await loadSeedCatalog();
    const seedHasTitles = seed.filmes.length > 0 || seed.series.length > 0;
    if (!seedHasTitles) return stored;

    const titulos = [...stored.filmes, ...stored.series];
    const algumSemCapa = titulos.some((t) => !tituloTemPoster(t));
    const seedTemCapas = [...seed.filmes, ...seed.series].some((t) => tituloTemPoster(t));
    if (algumSemCapa && seedTemCapas) {
      return migrateCatalogMediaFields(mergeCatalog(stored, seed, 'seed-capa-repair'));
    }
  } catch {
    /* seed opcional */
  }
  return stored;
}

/** Catálogo local primeiro; JSON em public/data só quando necessário (não bloqueia a TV). */
export async function bootstrapCatalog(): Promise<CatalogoCompleto> {
  let stored = loadCatalogFromStorage();

  if (storedHasTitles(stored)) {
    const repaired = migrateCatalogMediaFields(stored!);
    void mergeSeedPostersIfNeeded(repaired).then((next) => {
      if (next !== repaired) {
        try {
          saveCatalogToStorage(next);
        } catch {
          /* quota */
        }
      }
    });
    return repaired;
  }

  const seed = await loadSeedCatalog();
  const seedHasTitles = seed.filmes.length > 0 || seed.series.length > 0;
  const storedEmpty =
    !stored || (stored.filmes.length === 0 && stored.series.length === 0);

  if (!stored) {
    saveCatalogToStorage(seed);
    return seed;
  }

  if (storedEmpty && seedHasTitles) {
    saveCatalogToStorage(seed);
    return seed;
  }

  const repaired = migrateCatalogMediaFields(stored);
  saveCatalogToStorage(repaired);
  return repaired;
}

/** Limpa cache local e recarrega a partir dos JSON em public/data. */
export async function reloadCatalogFromFiles(): Promise<CatalogoCompleto> {
  localStorage.removeItem(STORAGE_KEY);
  seedLoadPromise = null;
  const fresh = await loadSeedCatalog();
  saveCatalogToStorage(fresh);
  return fresh;
}

const SYNC_CACHE_KEYS = [
  'playtv_sync_state_v1',
  'playtv_sync_cache_json_v1',
  'playtv_sync_cache_meta_v1',
] as const;

function clearCatalogSyncCache(): void {
  for (const key of SYNC_CACHE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

/** Notebook/dev: lê acervo_playtv.json e substitui o catálogo local (limpa cache de sync). */
export async function reloadCatalogFromAcervo(): Promise<CatalogoCompleto> {
  localStorage.removeItem(STORAGE_KEY);
  seedLoadPromise = null;
  clearCatalogSyncCache();

  const res = await fetchWithTimeout(publicAssetUrl('catalogo/acervo_playtv.json'), 25_000, {
    cache: 'no-store',
  });
  if (!res?.ok) {
    throw new Error('Não foi possível carregar catalogo/acervo_playtv.json');
  }
  const text = await res.text();
  const parsed = migrateCatalogMediaFields(parseCatalogJson(text));
  saveCatalogToStorage(parsed);
  return parsed;
}

export function splitExports(catalog: CatalogoCompleto): {
  filmes: Filme[];
  series: Serie[];
  generos: Genero[];
  catalogo_completo: CatalogoCompleto;
} {
  return {
    filmes: catalog.filmes,
    series: catalog.series,
    generos: catalog.generos,
    catalogo_completo: catalog,
  };
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}