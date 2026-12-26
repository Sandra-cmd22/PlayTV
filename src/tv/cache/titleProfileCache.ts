import type { TmdbCastMember } from '../../services/tmdb';
import type { Temporada } from '../../types/catalog';
import type { EpisodeMeta, EpisodeMetaKey } from '../hooks/useTmdbEpisodeMeta';

const PREFIX = 'playtv_title_profile_v1:';
const INDEX_KEY = 'playtv_title_profile_index_v1';
const MAX_ENTRIES = 96;

interface TitleProfileEntry {
  sinopse?: string;
  elenco?: TmdbCastMember[];
  temporadas?: Temporada[];
  episodeMeta?: Record<EpisodeMetaKey, EpisodeMeta>;
  savedAt: string;
}

const memory = new Map<string, TitleProfileEntry>();

function indexRead(): string[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as string[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function indexWrite(ids: string[]): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(ids.slice(0, MAX_ENTRIES)));
  } catch {
    /* quota */
  }
}

function loadEntry(tituloId: string): TitleProfileEntry | null {
  const mem = memory.get(tituloId);
  if (mem) return mem;
  try {
    const raw = localStorage.getItem(`${PREFIX}${tituloId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TitleProfileEntry;
    memory.set(tituloId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function saveEntry(tituloId: string, patch: Partial<TitleProfileEntry>): TitleProfileEntry {
  const prev = loadEntry(tituloId) ?? { savedAt: new Date().toISOString() };
  const next: TitleProfileEntry = {
    ...prev,
    ...patch,
    savedAt: new Date().toISOString(),
  };
  memory.set(tituloId, next);
  try {
    localStorage.setItem(`${PREFIX}${tituloId}`, JSON.stringify(next));
    let ids = indexRead().filter((id) => id !== tituloId);
    ids.unshift(tituloId);
    if (ids.length > MAX_ENTRIES) {
      const drop = ids.slice(MAX_ENTRIES);
      ids = ids.slice(0, MAX_ENTRIES);
      for (const id of drop) {
        memory.delete(id);
        localStorage.removeItem(`${PREFIX}${id}`);
      }
    }
    indexWrite(ids);
  } catch {
    /* quota — mantém só memória */
  }
  return next;
}

export function getTitleProfileSinopse(tituloId: string): string | undefined {
  return loadEntry(tituloId)?.sinopse;
}

export function getTitleProfileElenco(tituloId: string): TmdbCastMember[] | undefined {
  return loadEntry(tituloId)?.elenco;
}

export function setTitleProfileExtras(
  tituloId: string,
  data: { sinopse?: string; elenco?: TmdbCastMember[] },
): void {
  saveEntry(tituloId, data);
}

export function getTitleProfileTemporadas(tituloId: string): Temporada[] | undefined {
  return loadEntry(tituloId)?.temporadas;
}

export function setTitleProfileTemporadas(tituloId: string, temporadas: Temporada[]): void {
  saveEntry(tituloId, { temporadas });
}

export function getTitleProfileEpisodeMeta(
  tituloId: string,
): Record<EpisodeMetaKey, EpisodeMeta> | undefined {
  return loadEntry(tituloId)?.episodeMeta;
}

export function setTitleProfileEpisodeMeta(
  tituloId: string,
  episodeMeta: Record<EpisodeMetaKey, EpisodeMeta>,
): void {
  saveEntry(tituloId, { episodeMeta });
}