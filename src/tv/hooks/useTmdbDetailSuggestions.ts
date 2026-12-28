import { useEffect, useMemo, useState } from 'react';
import { pickTmdbSearchResult } from '../../lib/tmdbPosterCache';
import type { AnyTitulo, CatalogoCompleto, MediaTipo } from '../../types/catalog';
import {
  fetchTmdbCollection,
  fetchTmdbDetails,
  fetchTmdbRecommendations,
  searchTmdb,
  tmdbConfigured,
  type TmdbCollectionPart,
  type TmdbRecommendationItem,
} from '../../services/tmdb';
import type { TvRow } from '../lib/rows';

function catalogByTmdbId(catalog: CatalogoCompleto | null): Map<number, AnyTitulo> {
  const map = new Map<number, AnyTitulo>();
  if (!catalog) return map;
  for (const f of catalog.filmes) {
    if (f.tmdbId) map.set(f.tmdbId, f);
  }
  for (const s of catalog.series) {
    if (s.tmdbId) map.set(s.tmdbId, s);
  }
  return map;
}

/** Só títulos que existem no catálogo (filmes + séries), por gênero em comum. */
function suggestByGenreFromCatalog(
  titulo: AnyTitulo,
  catalog: CatalogoCompleto | null,
  limit: number,
): AnyTitulo[] {
  if (!catalog) return [];
  const pool = [...catalog.filmes, ...catalog.series].filter((t) => t.id !== titulo.id);
  const genres = new Set((titulo.generos ?? []).map((g) => g.toLowerCase()));
  if (!genres.size) return pool.slice(0, limit);
  return pool
    .map((t) => ({
      t,
      score: (t.generos ?? []).filter((g) => genres.has(g.toLowerCase())).length,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.t.ano ?? 0) - (a.t.ano ?? 0))
    .map((x) => x.t)
    .slice(0, limit);
}

function partYear(part: TmdbCollectionPart, tipo: MediaTipo): number | undefined {
  const raw = tipo === 'movie' ? part.release_date : part.first_air_date ?? part.release_date;
  if (!raw || raw.length < 4) return undefined;
  const y = Number(raw.slice(0, 4));
  return Number.isFinite(y) ? y : undefined;
}

export function useTmdbDetailSuggestions(
  titulo: AnyTitulo,
  catalog: CatalogoCompleto | null,
  kind: MediaTipo,
  enrichMovieByTitle: boolean,
): { row: TvRow | null; loading: boolean } {
  const tmdbMap = useMemo(() => catalogByTmdbId(catalog), [catalog]);
  const [row, setRow] = useState<TvRow | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const localFallback = (): TvRow | null => {
      const items = suggestByGenreFromCatalog(titulo, catalog, 14);
      return items.length
        ? { id: `suggest:${titulo.id}`, title: 'Títulos semelhantes', items }
        : null;
    };

    setRow(localFallback());
    if (!tmdbConfigured()) return;

    let cancelled = false;
    setLoading(true);

    const resolveToRow = (
      title: string,
      tmdbIds: number[],
    ): TvRow | null => {
      const items: AnyTitulo[] = [];
      const seen = new Set<string>([titulo.id]);
      for (const tmdbId of tmdbIds) {
        if (tmdbId === titulo.tmdbId) continue;
        const fromCat = tmdbMap.get(tmdbId);
        if (!fromCat || seen.has(fromCat.id)) continue;
        items.push(fromCat);
        seen.add(fromCat.id);
      }
      return items.length ? { id: `suggest:${titulo.id}`, title, items } : null;
    };

    (async () => {
      try {
        const tipo: MediaTipo = kind;
        let tmdbId = titulo.tmdbId;

        if (!tmdbId && enrichMovieByTitle && kind === 'movie') {
          const q = titulo.titulo?.trim();
          if (q && q.length >= 2) {
            const results = await searchTmdb(q, 'movie');
            const hit = pickTmdbSearchResult(results, titulo.ano ?? undefined);
            if (hit?.id) tmdbId = hit.id;
          }
        }

        if (!tmdbId) {
          if (!cancelled) setRow(localFallback());
          return;
        }

        const details = await fetchTmdbDetails(tmdbId, tipo);
        let rowTitle = 'Títulos semelhantes';
        let orderedIds: number[] = [];

        if (kind === 'movie' && details.belongs_to_collection?.id) {
          const col = await fetchTmdbCollection(details.belongs_to_collection.id);
          const parts = [...col.parts]
            .filter((p) => p.id && p.id !== tmdbId)
            .sort((a, b) => {
              const da = partYear(a, 'movie') ?? 0;
              const db = partYear(b, 'movie') ?? 0;
              return da - db;
            });
          if (parts.length > 0) {
            rowTitle = col.name?.trim() || details.belongs_to_collection.name?.trim() || rowTitle;
            orderedIds = parts.map((p) => p.id);
          }
        }

        if (!orderedIds.length) {
          const recs: TmdbRecommendationItem[] = await fetchTmdbRecommendations(tmdbId, tipo);
          orderedIds = recs.filter((r) => r.id !== tmdbId).map((r) => r.id);
        }

        let built = orderedIds.length ? resolveToRow(rowTitle, orderedIds) : null;
        if (!built) built = localFallback();
        if (!cancelled) setRow(built);
      } catch {
        if (!cancelled) setRow(localFallback());
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    titulo.id,
    titulo.tmdbId,
    titulo.titulo,
    titulo.ano,
    titulo.generos,
    catalog,
    kind,
    enrichMovieByTitle,
    tmdbMap,
  ]);

  return { row, loading };
}