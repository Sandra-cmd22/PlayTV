import { useEffect, useState } from 'react';
import type { AnyTitulo, MediaTipo } from '../../types/catalog';
import {
  fetchTmdbCredits,
  fetchTmdbDetails,
  tmdbConfigured,
  type TmdbCastMember,
} from '../../services/tmdb';

export function useTmdbDetailExtras(titulo: AnyTitulo) {
  const [sinopse, setSinopse] = useState(titulo.sinopse?.trim() || '');
  const [elenco, setElenco] = useState<TmdbCastMember[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSinopse(titulo.sinopse?.trim() || '');
    setElenco([]);
    if (!titulo.tmdbId || !tmdbConfigured()) return;

    const tipo: MediaTipo = titulo.tipo === 'series' ? 'series' : 'movie';
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const jobs: Promise<void>[] = [];

        if (!titulo.sinopse?.trim()) {
          jobs.push(
            fetchTmdbDetails(titulo.tmdbId!, tipo).then((d) => {
              if (!cancelled && d.overview?.trim()) {
                setSinopse(d.overview.trim());
              }
            }),
          );
        }

        jobs.push(
          fetchTmdbCredits(titulo.tmdbId!, tipo).then((cast) => {
            if (!cancelled) setElenco(cast);
          }),
        );

        await Promise.all(jobs);
      } catch {
        /* TMDB indisponível — mantém local */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [titulo.id, titulo.tmdbId, titulo.sinopse, titulo.tipo]);

  return { sinopse, elenco, loading };
}