import type { MediaTipo, TmdbSearchResult } from '../types/catalog';

const BASE = 'https://api.themoviedb.org/3';
export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';
const IMAGE_BASE = TMDB_IMAGE_BASE;

function apiKey(): string {
  return (import.meta.env.VITE_TMDB_API_KEY as string | undefined)?.trim() || '';
}

export function tmdbConfigured(): boolean {
  return apiKey().length > 0;
}

function language(): string {
  return (import.meta.env.VITE_TMDB_LANGUAGE as string | undefined)?.trim() || 'pt-BR';
}

export async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const key = apiKey();
  if (!key) {
    throw new Error('Chave TMDB não configurada. Defina VITE_TMDB_API_KEY no arquivo .env');
  }
  const url = new URL(BASE + path);
  url.searchParams.set('api_key', key);
  url.searchParams.set('language', language());
  Object.entries(params).forEach(([k, v]) => {
    if (v) url.searchParams.set(k, v);
  });
  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`TMDB respondeu ${res.status} em ${path}`);
  }
  return res.json() as Promise<T>;
}

export function posterUrl(path?: string | null, size = 'w500'): string {
  if (!path) return '';
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${IMAGE_BASE}/${size}${clean}`;
}

export function backdropUrl(path?: string | null, size = 'w1280'): string {
  return posterUrl(path, size);
}

export async function searchTmdb(
  query: string,
  tipo: MediaTipo,
): Promise<TmdbSearchResult[]> {
  const endpoint = tipo === 'movie' ? '/search/movie' : '/search/tv';
  const data = await tmdbFetch<{ results?: TmdbSearchResult[] }>(endpoint, {
    query: query.trim(),
    include_adult: 'false',
  });
  return (data.results || []).filter(Boolean);
}

export interface TmdbDetails {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  runtime?: number;
  episode_run_time?: number[];
  genres?: { id: number; name: string }[];
  belongs_to_collection?: {
    id: number;
    name?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
  } | null;
}

export interface TmdbCollectionPart {
  id: number;
  title?: string;
  name?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
}

export interface TmdbRecommendationItem {
  id: number;
  title?: string;
  name?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
}

export async function fetchTmdbDetails(
  tmdbId: number,
  tipo: MediaTipo,
): Promise<TmdbDetails> {
  const segment = tipo === 'movie' ? 'movie' : 'tv';
  return tmdbFetch<TmdbDetails>(`/${segment}/${tmdbId}`);
}

/** Descobre se o ID TMDB é filme (/movie) ou série (/tv). */
export async function probeTmdbMediaTipo(tmdbId: number): Promise<MediaTipo | null> {
  if (!tmdbId || !tmdbConfigured()) return null;
  let movieOk = false;
  let tvOk = false;
  try {
    await fetchTmdbDetails(tmdbId, 'movie');
    movieOk = true;
  } catch {
    /* não é filme neste ID */
  }
  try {
    await fetchTmdbDetails(tmdbId, 'series');
    tvOk = true;
  } catch {
    /* não é série neste ID */
  }
  if (movieOk && !tvOk) return 'movie';
  if (tvOk && !movieOk) return 'series';
  if (movieOk && tvOk) return 'movie';
  return null;
}

export function yearFromTmdb(details: TmdbDetails, tipo: MediaTipo): number | undefined {
  const raw = tipo === 'movie' ? details.release_date : details.first_air_date;
  if (!raw || raw.length < 4) return undefined;
  const y = Number(raw.slice(0, 4));
  return Number.isFinite(y) ? y : undefined;
}

export function durationFromTmdb(details: TmdbDetails, tipo: MediaTipo): number | undefined {
  if (tipo === 'movie' && details.runtime) return details.runtime;
  if (tipo === 'series' && details.episode_run_time?.length) {
    return details.episode_run_time[0];
  }
  return undefined;
}

export function tituloFromTmdb(details: TmdbDetails, tipo: MediaTipo): string {
  if (tipo === 'movie') {
    return details.title || details.original_title || 'Sem título';
  }
  return details.name || details.original_name || 'Sem título';
}

export function tituloOriginalFromTmdb(details: TmdbDetails, tipo: MediaTipo): string {
  if (tipo === 'movie') {
    return details.original_title || details.title || '';
  }
  return details.original_name || details.name || '';
}

export interface TmdbCastMember {
  name: string;
  character?: string;
  profileUrl?: string;
}

export interface TmdbEpisodeBrief {
  numero: number;
  titulo?: string;
  duracaoMin?: number;
  dataExibicao?: string;
  stillUrl?: string;
}

export async function fetchTmdbSeasonEpisodes(
  tmdbId: number,
  seasonNumber: number,
): Promise<TmdbEpisodeBrief[]> {
  const data = await tmdbFetch<{
    episodes?: {
      episode_number?: number;
      name?: string;
      runtime?: number;
      air_date?: string;
      still_path?: string | null;
    }[];
  }>(`/tv/${tmdbId}/season/${seasonNumber}`);
  return (data.episodes || [])
    .filter((e) => e.episode_number != null)
    .map((e) => ({
      numero: Number(e.episode_number),
      titulo: e.name?.trim() || undefined,
      duracaoMin: e.runtime && e.runtime > 0 ? e.runtime : undefined,
      dataExibicao: e.air_date?.trim() || undefined,
      stillUrl: e.still_path ? posterUrl(e.still_path, 'w342') : undefined,
    }));
}

export interface TmdbBackdropImage {
  file_path: string;
  width?: number;
  height?: number;
  iso_639_1?: string | null;
  vote_average?: number;
}

export interface TmdbLogoImage {
  file_path: string;
  iso_639_1?: string | null;
  vote_average?: number;
  width?: number;
  height?: number;
}

export interface TmdbImagesResponse {
  backdrops?: TmdbBackdropImage[];
  logos?: TmdbLogoImage[];
}

export async function fetchTmdbImages(
  tmdbId: number,
  tipo: MediaTipo,
): Promise<TmdbImagesResponse> {
  const segment = tipo === 'movie' ? 'movie' : 'tv';
  return tmdbFetch<TmdbImagesResponse>(`/${segment}/${tmdbId}/images`, {
    include_image_language: `${language()},en,null`,
  });
}

export function tmdbBackdropUrlsFromPaths(paths: string[]): string[] {
  const out: string[] = [];
  for (const p of paths) {
    if (!p?.trim()) continue;
    out.push(backdropUrl(p, 'original'));
    out.push(backdropUrl(p, 'w1280'));
  }
  return [...new Set(out)];
}

export async function fetchTmdbCredits(
  tmdbId: number,
  tipo: MediaTipo,
): Promise<TmdbCastMember[]> {
  const segment = tipo === 'movie' ? 'movie' : 'tv';
  const data = await tmdbFetch<{
    cast?: {
      name?: string;
      character?: string;
      order?: number;
      profile_path?: string | null;
    }[];
  }>(`/${segment}/${tmdbId}/credits`);
  return (data.cast || [])
    .filter((c) => c?.name?.trim())
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
    .slice(0, 10)
    .map((c) => ({
      name: String(c.name).trim(),
      character: c.character?.trim() || undefined,
      profileUrl: c.profile_path ? posterUrl(c.profile_path, 'w185') : undefined,
    }));
}

export async function fetchTmdbCollection(collectionId: number): Promise<{
  name?: string;
  parts: TmdbCollectionPart[];
}> {
  const data = await tmdbFetch<{ name?: string; parts?: TmdbCollectionPart[] }>(
    `/collection/${collectionId}`,
  );
  return { name: data.name, parts: data.parts ?? [] };
}

export async function fetchTmdbRecommendations(
  tmdbId: number,
  tipo: MediaTipo,
  limit = 18,
): Promise<TmdbRecommendationItem[]> {
  const segment = tipo === 'movie' ? 'movie' : 'tv';
  const data = await tmdbFetch<{ results?: TmdbRecommendationItem[] }>(
    `/${segment}/${tmdbId}/recommendations`,
  );
  return (data.results ?? []).filter((r) => r?.id).slice(0, limit);
}

export async function fetchTmdbMovieCertification(tmdbId: number): Promise<string | undefined> {
  const data = await tmdbFetch<{
    results?: {
      iso_3166_1?: string;
      release_dates?: { certification?: string }[];
    }[];
  }>(`/movie/${tmdbId}/release_dates`);
  const country =
    data.results?.find((r) => r.iso_3166_1 === 'BR') ??
    data.results?.find((r) => r.iso_3166_1 === 'US');
  for (const d of country?.release_dates ?? []) {
    const c = d.certification?.trim();
    if (c) return c;
  }
  return undefined;
}

export async function fetchTmdbSeriesCertification(tmdbId: number): Promise<string | undefined> {
  const data = await tmdbFetch<{
    results?: { iso_3166_1?: string; rating?: string }[];
  }>(`/tv/${tmdbId}/content_ratings`);
  const country =
    data.results?.find((r) => r.iso_3166_1 === 'BR') ??
    data.results?.find((r) => r.iso_3166_1 === 'US');
  const rating = country?.rating?.trim();
  return rating || undefined;
}