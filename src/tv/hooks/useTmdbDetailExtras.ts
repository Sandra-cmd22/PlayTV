import { useEffect, useState } from 'react';
import type { AnyTitulo, MediaTipo } from '../../types/catalog';
import {
  fetchTmdbCredits,
  fetchTmdbDetails,
  tmdbConfigured,
  type TmdbCastMember,
} from '../../services/tmdb';
import {
  getTitleProfileElenco,
  getTitleProfileSinopse,
  setTitleProfileExtras,
} from '../cache/titleProfileCache';

export function useTmdbDetailExtras(titulo: AnyTitulo) {
  const cachedSinopse = getTitleProfileSinopse(titulo.id);
  const cachedElenco = getTitleProfileElenco(titulo.id);
  const [sinopse, setSinopse] = useState(
    titulo.sinopse?.trim() || cachedSinopse || '',
  );
  const [elenco, setElenco] = useState<TmdbCastMember[]>(cachedElenco ?? []);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const baseSinopse = titulo.sinopse?.trim() || getTitleProfileSinopse(titulo.id) || '';
    const baseElenco = getTitleProfileElenco(titulo.id) ?? [];
    setSinopse(baseSinopse);
    setElenco(baseElenco);
    if (!titulo.tmdbId || !tmdbConfigured()) return;

    const needSinopse = !baseSinopse;
    const needElenco = baseElenco.length === 0;
    if (!needSinopse && !needElenco) return;

    const tipo: MediaTipo = titulo.tipo === 'series' ? 'series' : 'movie';
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const jobs: Promise<void>[] = [];

        if (needSinopse) {
          jobs.push(
            fetchTmdbDetails(titulo.tmdbId!, tipo).then((d) => {
              if (!cancelled && d.overview?.trim()) {
                setSinopse(d.overview.trim());
              }
            }),
          );
        }

        if (needElenco) {
          jobs.push(
            fetchTmdbCredits(titulo.tmdbId!, tipo).then((cast) => {
              if (!cancelled) setElenco(cast);
            }),
          );
        }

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

  useEffect(() => {
    if (!sinopse && !elenco.length) return;
    setTitleProfileExtras(titulo.id, {
      sinopse: sinopse || undefined,
      elenco: elenco.length ? elenco : undefined,
    });
  }, [titulo.id, sinopse, elenco]);

  return { sinopse, elenco, loading };
}