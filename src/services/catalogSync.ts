import { publicAssetUrl } from '../lib/publicAssetUrl';
import { migrateCatalogMediaFields } from './importExport';
import { applyExternalCatalogMerge } from './mergeExternalCatalog';
import { loadSyncRegistry } from './syncRegistry';
import type { CatalogoCompleto } from '../types/catalog';

export const CATALOG_SYNC_META_URL = publicAssetUrl('catalogo/sync_meta.json');
export const CATALOG_SYNC_JSON_URL = publicAssetUrl('catalogo/acervo_playtv.json');
export const CATALOG_SYNC_INTERVAL_MS = 30 * 60 * 1000;

const STATE_KEY = 'playtv_sync_state_v1';
const CACHE_JSON_KEY = 'playtv_sync_cache_json_v1';
const CACHE_META_KEY = 'playtv_sync_cache_meta_v1';

export interface SyncMetaRemota {
  ultimaAtualizacao?: string;
  ultimaAtualizacaoOk?: boolean;
  totalTitulos?: number;
  publicacaoOk?: boolean;
}

export interface SyncState {
  ultimaAtualizacaoRemota: string | null;
  ultimaSyncOk: string | null;
  ultimoErro: string | null;
}

export interface CatalogSyncResult {
  updated: boolean;
  skipped: boolean;
  catalog: CatalogoCompleto;
  error?: string;
}

export function loadSyncState(): SyncState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) {
      return { ultimaAtualizacaoRemota: null, ultimaSyncOk: null, ultimoErro: null };
    }
    return JSON.parse(raw) as SyncState;
  } catch {
    return { ultimaAtualizacaoRemota: null, ultimaSyncOk: null, ultimoErro: null };
  }
}

function saveSyncState(state: SyncState): void {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

function saveCache(meta: SyncMetaRemota, jsonText: string): void {
  try {
    localStorage.setItem(CACHE_META_KEY, JSON.stringify(meta));
    localStorage.setItem(CACHE_JSON_KEY, jsonText);
  } catch {
    /* quota — ignora */
  }
}

function loadCachedJson(): string | null {
  try {
    return localStorage.getItem(CACHE_JSON_KEY);
  } catch {
    return null;
  }
}

async function fetchJson<T>(url: string, timeoutMs = 25000): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchText(url: string, timeoutMs = 20_000): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function metaFingerprint(meta: SyncMetaRemota): string | null {
  const u = meta.ultimaAtualizacao?.trim();
  if (!u) return null;
  return `${u}|${meta.totalTitulos ?? 0}`;
}

export async function syncExternalCatalog(
  baseCatalog: CatalogoCompleto,
): Promise<CatalogSyncResult> {
  const state = loadSyncState();
  let catalog = baseCatalog;

  const meta = await fetchJson<SyncMetaRemota>(CATALOG_SYNC_META_URL);
  if (!meta?.ultimaAtualizacao) {
    const cached = loadCachedJson();
    if (cached) {
      try {
        const { catalog: merged } = applyExternalCatalogMerge(baseCatalog, cached);
        return {
          updated: false,
          skipped: true,
          catalog: migrateCatalogMediaFields(merged),
          error: 'Sem rede ou meta indisponível; usando último cache local.',
        };
      } catch {
        /* fallthrough */
      }
    }
    saveSyncState({
      ...state,
      ultimoErro: 'Não foi possível ler sync_meta.json',
    });
    return {
      updated: false,
      skipped: true,
      catalog: baseCatalog,
      error: 'Falha ao consultar sync_meta.json',
    };
  }

  const fp = metaFingerprint(meta);
  if (fp && fp === state.ultimaAtualizacaoRemota) {
    saveSyncState({ ...state, ultimoErro: null });
    return { updated: false, skipped: true, catalog: baseCatalog };
  }

  const jsonText = await fetchText(CATALOG_SYNC_JSON_URL);
  if (!jsonText) {
    const cached = loadCachedJson();
    saveSyncState({
      ...state,
      ultimoErro: 'Falha ao baixar acervo_playtv.json',
    });
    if (cached) {
      try {
        const { catalog: merged } = applyExternalCatalogMerge(baseCatalog, cached);
        return {
          updated: false,
          skipped: true,
          catalog: migrateCatalogMediaFields(merged),
          error: 'Download falhou; catálogo em cache.',
        };
      } catch {
        /* ignore */
      }
    }
    return {
      updated: false,
      skipped: true,
      catalog: baseCatalog,
      error: 'Falha ao baixar acervo_playtv.json',
    };
  }

  try {
    const { catalog: merged, changed } = applyExternalCatalogMerge(baseCatalog, jsonText);
    catalog = migrateCatalogMediaFields(merged);
    saveCache(meta, jsonText);
    saveSyncState({
      ultimaAtualizacaoRemota: fp,
      ultimaSyncOk: new Date().toISOString(),
      ultimoErro: null,
    });
    return { updated: changed, skipped: false, catalog };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao mesclar catálogo';
    saveSyncState({ ...state, ultimoErro: msg });
    return { updated: false, skipped: true, catalog: baseCatalog, error: msg };
  }
}

export function getSyncRegistryForUi() {
  return loadSyncRegistry();
}