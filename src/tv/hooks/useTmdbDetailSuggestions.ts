import { useEffect, useMemo, useState } from 'react';
import { pickTmdbSearchResult } from '../../lib/tmdbPosterCache';
import type { AnyTitulo, CatalogoCompleto, MediaTipo } from '../../types/catalog';
import {
  fetchTmdbCollection,
  fetchTmdbDetails,
  fetchTmdbRecommendations,
  posterUrl,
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

function suggestByGenreFromCatalog(
  titulo: AnyTitulo,
  catalog: CatalogoCompleto | null,
  kind: MediaTipo,
  limit: number,
): AnyTitulo[] {
  if (!catalog) return [];
  const pool = (kind === 'series' ? catalog.series : catalog.filmes).filter(
    (t) => t.id !== titulo.id,
  );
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

function partLabel(part: TmdbCollectionPart, tipo: MediaTipo): string {
  if (tipo === 'movie') return part.title?.trim() || 'Sem título';
  return part.name?.trim() || part.title?.trim() || 'Sem título';
}

function partYear(part: TmdbCollectionPart, tipo: MediaTipo): number | undefined {
  const raw = tipo === 'movie' ? part.release_date : part.first_air_date ?? part.release_date;
  if (!raw || raw.length < 4) return undefined;
  const y = Number(raw.slice(0, 4));
  return Number.isFinite(y) ? y : undefined;
}

function recLabel(rec: TmdbRecommendationItem, tipo: MediaTipo): string {
  if (tipo === 'movie') return rec.title?.trim() || 'Sem título';
  return rec.name?.trim() || rec.title?.trim() || 'Sem título';
}

function recYear(rec: TmdbRecommendationItem, tipo: MediaTipo): number | undefined {
  const raw = tipo === 'movie' ? rec.release_date : rec.first_air_date ?? rec.release_date;
  if (!raw || raw.length < 4) return undefined;
  const y = Number(raw.slice(0, 4));
  return Number.isFinite(y) ? y : undefined;
}

function stubTitulo(
  tmdbId: number,
  tipo: MediaTipo,
  titulo: string,
  capa: string,
  ano?: number,
): AnyTitulo {
  const now = new Date().toISOString();
  const base = {
    id: `tmdb-suggest:${tmdbId}`,
    titulo,
    capa: capa || undefined,
    ano,
    generos: [] as string[],
    links: [] as AnyTitulo['links'],
    favorito: false,
    criadoEm: now,
    atualizadoEm: now,
    tmdbId,
  };
  if (tipo === 'series') {
    return { ...base, tipo: 'series', temporadas: [] };
  }
  return { ...base, tipo: 'movie' };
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
      const items = suggestByGenreFromCatalog(titulo, catalog, kind, 14);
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
      entries: { tmdbId: number; label: string; poster: string; ano?: number }[],
    ): TvRow | null => {
      const items: AnyTitulo[] = [];
      const seen = new Set<string>([titulo.id]);
      for (const e of entries) {
        if (e.tmdbId === titulo.tmdbId) continue;
        const fromCat = tmdbMap.get(e.tmdbId);
        if (fromCat) {
          if (seen.has(fromCat.id)) continue;
          items.push(fromCat);
          seen.add(fromCat.id);
        } else {
          const stub = stubTitulo(e.tmdbId, kind, e.label, e.poster, e.ano);
          if (seen.has(stub.id)) continue;
          items.push(stub);
          seen.add(stub.id);
        }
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
        let entries: { tmdbId: number; label: string; poster: string; ano?: number }[] = [];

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
            entries = parts.map((p) => ({
              tmdbId: p.id,
              label: partLabel(p, 'movie'),
              poster: posterUrl(p.poster_path, 'w342'),
              ano: partYear(p, 'movie'),
            }));
          }
        }

        if (!entries.length) {
          const recs = await fetchTmdbRecommendations(tmdbId, tipo);
          entries = recs
            .filter((r) => r.id !== tmdbId)
            .map((r) => ({
              tmdbId: r.id,
              label: recLabel(r, tipo),
              poster: posterUrl(r.poster_path, 'w342'),
              ano: recYear(r, tipo),
            }));
        }

        let built = entries.length ? resolveToRow(rowTitle, entries) : null;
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