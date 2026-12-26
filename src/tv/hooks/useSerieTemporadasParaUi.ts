import { useEffect, useMemo, useState } from 'react';
import type { AnyTitulo, CatalogoCompleto, Temporada } from '../../types/catalog';
import { isSerieParaUi } from '../../lib/mediaKind';
import {
  temporadasEstruturadas,
  temporadasFallbackFromLinks,
  temporadasFromTmdbAndLinks,
} from '../../lib/serieTemporadasUi';
import type { Serie } from '../../types/catalog';
import { tmdbConfigured } from '../../services/tmdb';

export function useSerieTemporadasParaUi(titulo: AnyTitulo, catalog: CatalogoCompleto | null) {
  const [fromTmdb, setFromTmdb] = useState<Temporada[] | null>(null);
  const [loading, setLoading] = useState(false);

  const base = useMemo(
    () => temporadasEstruturadas(titulo, catalog),
    [titulo, catalog],
  );

  const isSeries = isSerieParaUi(titulo, catalog);

  useEffect(() => {
    setFromTmdb(null);
    if (!isSeries || base.length > 0) {
      setLoading(false);
      return;
    }
    const serie = titulo as Serie;
    const fallback = temporadasFallbackFromLinks(serie);
    if (fallback.length > 0) {
      setLoading(false);
      return;
    }
    if (!serie.tmdbId || !tmdbConfigured()) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    temporadasFromTmdbAndLinks(serie)
      .then((temps) => {
        if (!cancelled) setFromTmdb(temps);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [titulo.id, titulo.tmdbId, isSeries, base.length, titulo]);

  const seasons = useMemo(() => {
    if (base.length > 0) return base;
    if (fromTmdb?.length) return fromTmdb;
    return temporadasFallbackFromLinks(titulo as Serie);
  }, [base, fromTmdb, titulo]);

  return { seasons, loading, isSeries };
}