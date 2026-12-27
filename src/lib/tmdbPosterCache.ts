import { parseTmdbId, posterForTituloCard } from './mediaImages';
import type { AnyTitulo, MediaTipo } from '../types/catalog';
import { fetchTmdbDetails, posterUrl, searchTmdb, tmdbConfigured } from '../services/tmdb';

const resolvedCache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

function mediaTipoForPoster(item: AnyTitulo): MediaTipo {
  if (item.tipo === 'series') return 'series';
  if (item.fonteMediaTipo === 'series') return 'series';
  if (item.mediaTypeOrigem?.toLowerCase() === 'tv') return 'series';
  return 'movie';
}

export function pickTmdbSearchResult(
  results: Awaited<ReturnType<typeof searchTmdb>>,
  ano?: number,
): (typeof results)[number] | undefined {
  if (!results.length) return undefined;
  if (ano != null) {
    const byYear = results.find((r) => {
      const d = (r.release_date || r.first_air_date || '').slice(0, 4);
      return d === String(ano);
    });
    if (byYear) return byYear;
  }
  return results[0];
}

async function fetchPosterForTitulo(item: AnyTitulo): Promise<string> {
  if (!tmdbConfigured()) return '';

  const tmdbId = item.tmdbId ?? parseTmdbId(item as unknown as Record<string, unknown>);
  const tipo = mediaTipoForPoster(item);

  try {
    if (tmdbId) {
      const d = await fetchTmdbDetails(tmdbId, tipo);
      if (d.poster_path) return posterUrl(d.poster_path, 'w342');
    }
  } catch {
    /* tenta busca por título */
  }

  const q = item.titulo?.trim();
  if (!q || q.length < 2) return '';

  try {
    const results = await searchTmdb(q, tipo);
    const hit = pickTmdbSearchResult(results, item.ano);
    if (hit?.poster_path) return posterUrl(hit.poster_path, 'w342');
  } catch {
    return '';
  }
  return '';
}

/** Busca capa TMDB para título sem `capa` no catálogo (com cache). */
export function fetchMoviePosterCached(item: AnyTitulo): Promise<string> {
  const staticUrl = posterForTituloCard(item as AnyTitulo & Record<string, unknown>);
  if (staticUrl) return Promise.resolve(staticUrl);

  const key = item.id;
  if (resolvedCache.has(key)) return Promise.resolve(resolvedCache.get(key) ?? '');

  const pending = inflight.get(key);
  if (pending) return pending;

  const job = fetchPosterForTitulo(item)
    .then((url) => {
      resolvedCache.set(key, url);
      return url;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, job);
  return job;
}