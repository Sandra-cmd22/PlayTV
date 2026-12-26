import { aplicarFlagIncompleto } from '../lib/completeness';
import { pickNonEmpty } from '../lib/mediaImages';
import type { AnyTitulo, CatalogoCompleto, Filme, Serie } from '../types/catalog';
import {
  backdropUrl,
  durationFromTmdb,
  fetchTmdbDetails,
  posterUrl,
  tmdbConfigured,
  tituloFromTmdb,
  tituloOriginalFromTmdb,
  yearFromTmdb,
} from './tmdb';

export interface EnrichProgress {
  done: number;
  total: number;
  current?: string;
  errors: string[];
}

const TMDB_DELAY_MS = 280;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

function needsTmdbImages(t: AnyTitulo): boolean {
  return Boolean(t.tmdbId && (!t.capa?.trim() || !t.imagemFundo?.trim()));
}

async function enrichOne(t: AnyTitulo): Promise<AnyTitulo> {
  if (!t.tmdbId) return t;
  const tipo = t.tipo === 'series' ? 'series' : 'movie';
  const media: 'movie' | 'series' = tipo;
  const details = await fetchTmdbDetails(t.tmdbId, media);
  const next: AnyTitulo = {
    ...t,
    tmdbId: details.id,
    titulo: t.titulo?.trim() && t.titulo !== 'Sem título' ? t.titulo : tituloFromTmdb(details, media),
    tituloOriginal:
      pickNonEmpty(t.tituloOriginal, tituloOriginalFromTmdb(details, media)) ||
      t.tituloOriginal,
    sinopse: pickNonEmpty(t.sinopse, details.overview || '') || t.sinopse,
    capa:
      pickNonEmpty(t.capa, posterUrl(details.poster_path) || '') || t.capa,
    imagemFundo:
      pickNonEmpty(t.imagemFundo, backdropUrl(details.backdrop_path) || '') ||
      t.imagemFundo,
    ano: t.ano ?? yearFromTmdb(details, media),
    duracaoMin: t.duracaoMin ?? durationFromTmdb(details, media),
    nota: t.nota ?? details.vote_average,
    generos:
      t.generos.length > 0
        ? t.generos
        : (details.genres || []).map((g) => g.name).filter(Boolean),
    origemDados: [t.origemDados, 'tmdb-auto'].filter(Boolean).join('+'),
    atualizadoEm: new Date().toISOString(),
  };
  return aplicarFlagIncompleto(next);
}

export async function enrichCatalogFromTmdb(
  catalog: CatalogoCompleto,
  onProgress?: (p: EnrichProgress) => void,
): Promise<CatalogoCompleto> {
  if (!tmdbConfigured()) {
    return catalog;
  }

  const targets: AnyTitulo[] = [
    ...catalog.filmes.filter(needsTmdbImages),
    ...catalog.series.filter(needsTmdbImages),
  ];

  const progress: EnrichProgress = { done: 0, total: targets.length, errors: [] };
  onProgress?.(progress);

  const enrichedMap = new Map<string, AnyTitulo>();

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    progress.current = t.titulo;
    onProgress?.({ ...progress });
    try {
      enrichedMap.set(t.id, await enrichOne(t));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Erro TMDB';
      progress.errors.push(`${t.titulo}: ${msg}`);
    }
    progress.done = i + 1;
    onProgress?.({ ...progress });
    if (i < targets.length - 1) await sleep(TMDB_DELAY_MS);
  }

  const filmes: Filme[] = catalog.filmes.map((f) => {
    const u = enrichedMap.get(f.id);
    return u && u.tipo === 'movie' ? (u as Filme) : f;
  });
  const series: Serie[] = catalog.series.map((s) => {
    const u = enrichedMap.get(s.id);
    return u && u.tipo === 'series' ? (u as Serie) : s;
  });

  return {
    ...catalog,
    filmes: filmes.map((f) => aplicarFlagIncompleto(f)),
    series: series.map((s) => aplicarFlagIncompleto(s)),
    meta: {
      ...catalog.meta,
      atualizadoEm: new Date().toISOString(),
      origem: [catalog.meta.origem, 'tmdb-enrich'].filter(Boolean).join('+'),
    },
  };
}