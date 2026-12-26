import { useEffect, useState } from 'react';
import { isSerieParaUi } from '../../lib/mediaKind';
import type { AnyTitulo, Temporada } from '../../types/catalog';
import { fetchTmdbSeasonEpisodes, tmdbConfigured } from '../../services/tmdb';
import {
  getTitleProfileEpisodeMeta,
  setTitleProfileEpisodeMeta,
} from '../cache/titleProfileCache';

export type EpisodeMetaKey = `${number}-${number}`;

export type EpisodeMeta = {
  titulo?: string;
  duracaoMin?: number;
  dataExibicao?: string;
  stillUrl?: string;
};

export function episodeMetaKey(temporada: number, episodio: number): EpisodeMetaKey {
  return `${temporada}-${episodio}`;
}

export function useTmdbEpisodeMeta(titulo: AnyTitulo, temporadas: Temporada[]) {
  const cachedMeta = getTitleProfileEpisodeMeta(titulo.id);
  const [meta, setMeta] = useState<Record<EpisodeMetaKey, EpisodeMeta>>(cachedMeta ?? {});

  useEffect(() => {
    const cached = getTitleProfileEpisodeMeta(titulo.id);
    setMeta(cached ?? {});
    if (
      !isSerieParaUi(titulo) ||
      !titulo.tmdbId ||
      !tmdbConfigured() ||
      !temporadas.length
    ) {
      return;
    }
    if (cached && Object.keys(cached).length > 0) return;

    let cancelled = false;

    (async () => {
      const next: Record<EpisodeMetaKey, EpisodeMeta> = {};
      for (const temp of temporadas) {
        try {
          const eps = await fetchTmdbSeasonEpisodes(titulo.tmdbId!, temp.numero);
          for (const e of eps) {
            const key = episodeMetaKey(temp.numero, e.numero);
            next[key] = {
              titulo: e.titulo,
              duracaoMin: e.duracaoMin,
              dataExibicao: e.dataExibicao,
              stillUrl: e.stillUrl,
            };
          }
        } catch {
          /* temporada indisponível no TMDB */
        }
      }
      if (!cancelled) {
        setMeta(next);
        if (Object.keys(next).length) setTitleProfileEpisodeMeta(titulo.id, next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [titulo.id, titulo.tmdbId, titulo.tipo, temporadas]);

  return meta;
}