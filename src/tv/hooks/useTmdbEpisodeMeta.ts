import { useEffect, useState } from 'react';
import { isSerieParaUi } from '../../lib/mediaKind';
import type { AnyTitulo, Temporada } from '../../types/catalog';
import { fetchTmdbSeasonEpisodes, tmdbConfigured } from '../../services/tmdb';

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
  const [meta, setMeta] = useState<Record<EpisodeMetaKey, EpisodeMeta>>({});

  useEffect(() => {
    setMeta({});
    if (
      !isSerieParaUi(titulo) ||
      !titulo.tmdbId ||
      !tmdbConfigured() ||
      !temporadas.length
    ) {
      return;
    }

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
      if (!cancelled) setMeta(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [titulo.id, titulo.tmdbId, titulo.tipo, temporadas]);

  return meta;
}