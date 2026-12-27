import { useEffect, useState } from 'react';
import { pickTmdbSearchResult } from '../../lib/tmdbPosterCache';
import type { AnyTitulo, MediaTipo } from '../../types/catalog';
import {
  durationFromTmdb,
  fetchTmdbCredits,
  fetchTmdbDetails,
  fetchTmdbMovieCertification,
  fetchTmdbSeriesCertification,
  posterUrl,
  searchTmdb,
  tmdbConfigured,
  yearFromTmdb,
  type TmdbDetails,
  type TmdbCastMember,
} from '../../services/tmdb';
import {
  getTitleProfileElenco,
  getTitleProfileSinopse,
  setTitleProfileExtras,
} from '../cache/titleProfileCache';

export interface TmdbDetailExtras {
  sinopse: string;
  elenco: TmdbCastMember[];
  posterUrl: string;
  backdropUrl: string;
  generos: string[];
  ano?: number;
  tituloOriginal?: string;
  duracaoMin?: number;
  classificacao?: string;
  loading: boolean;
}

export function useTmdbDetailExtras(
  titulo: AnyTitulo,
  /** Filmes sem `tmdbId` (ex.: import Drive): busca TMDB pelo título. Séries: ignorado. */
  enrichMovieByTitle = false,
): TmdbDetailExtras {
  const cachedSinopse = getTitleProfileSinopse(titulo.id);
  const cachedElenco = getTitleProfileElenco(titulo.id);
  const [sinopse, setSinopse] = useState(
    titulo.sinopse?.trim() || cachedSinopse || '',
  );
  const [elenco, setElenco] = useState<TmdbCastMember[]>(cachedElenco ?? []);
  const [posterUrlResolved, setPosterUrlResolved] = useState('');
  const [backdropUrl, setBackdropUrl] = useState('');
  const [generos, setGeneros] = useState<string[]>([]);
  const [ano, setAno] = useState<number | undefined>(titulo.ano);
  const [tituloOriginal, setTituloOriginal] = useState<string | undefined>(
    titulo.tituloOriginal,
  );
  const [duracaoMin, setDuracaoMin] = useState<number | undefined>(titulo.duracaoMin);
  const [classificacao, setClassificacao] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const baseSinopse = titulo.sinopse?.trim() || getTitleProfileSinopse(titulo.id) || '';
    const baseElenco = getTitleProfileElenco(titulo.id) ?? [];
    setSinopse(baseSinopse);
    setElenco(baseElenco);
    setPosterUrlResolved('');
    setBackdropUrl('');
    setGeneros(titulo.generos?.length ? [...titulo.generos] : []);
    setAno(titulo.ano);
    setTituloOriginal(titulo.tituloOriginal);
    setDuracaoMin(titulo.duracaoMin);
    setClassificacao(undefined);

    if (!tmdbConfigured()) return;

    const tipo: MediaTipo = titulo.tipo === 'series' ? 'series' : 'movie';
    let cancelled = false;
    setLoading(true);

    const applyDetails = (d: TmdbDetails, media: MediaTipo) => {
      if (d.overview?.trim() && !titulo.sinopse?.trim()) {
        setSinopse(d.overview.trim());
      }
      if (d.poster_path) setPosterUrlResolved(posterUrl(d.poster_path, 'w500'));
      if (d.backdrop_path) {
        setBackdropUrl(posterUrl(d.backdrop_path, 'w1280'));
      }
      const g = (d.genres ?? []).map((x) => x.name).filter(Boolean);
      if (g.length && !(titulo.generos?.length ?? 0)) setGeneros(g);
      const y = yearFromTmdb(d, media);
      if (y && !titulo.ano) setAno(y);
      const orig = (media === 'movie' ? d.original_title : d.original_name)?.trim();
      if (orig && orig !== titulo.titulo && !titulo.tituloOriginal) {
        setTituloOriginal(orig);
      }
      const dm = durationFromTmdb(d, media);
      if (dm && !titulo.duracaoMin) setDuracaoMin(dm);
    };

    (async () => {
      try {
        if (titulo.tmdbId) {
          const jobs: Promise<void>[] = [
            fetchTmdbDetails(titulo.tmdbId, tipo).then((d) => {
              if (!cancelled) applyDetails(d, tipo);
            }),
            fetchTmdbCredits(titulo.tmdbId, tipo).then((cast) => {
              if (!cancelled && cast.length) setElenco(cast);
            }),
            (tipo === 'movie'
              ? fetchTmdbMovieCertification(titulo.tmdbId!)
              : fetchTmdbSeriesCertification(titulo.tmdbId!)
            ).then((cert) => {
              if (!cancelled && cert) setClassificacao(cert);
            }),
          ];
          await Promise.all(jobs);
          return;
        }

        if (
          !enrichMovieByTitle ||
          titulo.tipo === 'series' ||
          tipo !== 'movie'
        ) {
          return;
        }

        const q = titulo.titulo?.trim();
        if (!q || q.length < 2) return;

        const results = await searchTmdb(q, 'movie');
        const hit = pickTmdbSearchResult(results, titulo.ano ?? undefined);
        if (!hit?.id || cancelled) return;

        const [d, cast] = await Promise.all([
          fetchTmdbDetails(hit.id, 'movie'),
          fetchTmdbCredits(hit.id, 'movie'),
        ]);
        if (cancelled) return;
        applyDetails(d, 'movie');
        if (cast.length) setElenco(cast);
        const cert = await fetchTmdbMovieCertification(hit.id);
        if (!cancelled && cert) setClassificacao(cert);
      } catch {
        /* TMDB indisponível */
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
    titulo.sinopse,
    titulo.tipo,
    titulo.titulo,
    titulo.ano,
    titulo.tituloOriginal,
    titulo.generos,
    titulo.capa,
    titulo.duracaoMin,
    enrichMovieByTitle,
  ]);

  useEffect(() => {
    if (!sinopse && !elenco.length) return;
    setTitleProfileExtras(titulo.id, {
      sinopse: sinopse || undefined,
      elenco: elenco.length ? elenco : undefined,
    });
  }, [titulo.id, sinopse, elenco]);

  return {
    sinopse,
    elenco,
    posterUrl: posterUrlResolved,
    backdropUrl,
    generos,
    ano,
    tituloOriginal,
    duracaoMin,
    classificacao,
    loading,
  };
}