import type { AnyTitulo } from '../types/catalog';
import {
  fetchTmdbImages,
  tmdbBackdropUrlsFromPaths,
  tmdbConfigured,
  posterUrl,
  type TmdbBackdropImage,
  type TmdbLogoImage,
} from '../services/tmdb';
import { heroBackdropFromTitulo, heroBackdropUrlAlternates } from './mediaImages';

function langPrefix(): string {
  return ((import.meta.env.VITE_TMDB_LANGUAGE as string) || 'pt-BR').slice(0, 2);
}

function backdropScore(b: TmdbBackdropImage): number {
  const w = b.width ?? 0;
  const h = b.height ?? 1;
  if (w <= h || w < 1000) return -1e9;
  let score = w;
  const iso = b.iso_639_1 ?? null;
  const lang = langPrefix();
  if (iso === null) score += 8000;
  else if (iso === lang || iso === 'en') score += 4000;
  score += (b.vote_average ?? 0) * 10;
  return score;
}

export function pickBackdropPaths(backdrops: TmdbBackdropImage[]): string[] {
  const sorted = [...backdrops]
    .filter((b) => b.file_path?.trim())
    .sort((a, b) => backdropScore(b) - backdropScore(a));
  const seen = new Set<string>();
  const paths: string[] = [];
  for (const b of sorted) {
    if (backdropScore(b) < -1e8) continue;
    const p = b.file_path.trim();
    if (seen.has(p)) continue;
    seen.add(p);
    paths.push(p);
    if (paths.length >= 6) break;
  }
  return paths;
}

function logoScore(l: TmdbLogoImage): number {
  const iso = l.iso_639_1 ?? null;
  const lang = langPrefix();
  let score = (l.vote_average ?? 0) * 100;
  if (iso === lang) score += 5000;
  else if (iso === 'en') score += 3000;
  else if (iso === null) score += 2000;
  const w = l.width ?? 0;
  score += Math.min(w, 800);
  return score;
}

export function pickLogoUrl(logos: TmdbLogoImage[]): string {
  if (!logos.length) return '';
  const sorted = [...logos].filter((l) => l.file_path?.trim()).sort((a, b) => logoScore(b) - logoScore(a));
  const path = sorted[0]?.file_path;
  return path ? posterUrl(path, 'w500') : '';
}

export function localHeroBackdropUrls(item: AnyTitulo): string[] {
  const base = heroBackdropFromTitulo(item as AnyTitulo & Record<string, unknown>);
  if (!base) return [];
  return heroBackdropUrlAlternates(base);
}

export async function fetchHeroAssetsFromTmdb(item: AnyTitulo): Promise<{
  backdropUrls: string[];
  logoUrl: string;
}> {
  const local = localHeroBackdropUrls(item);
  if (!item.tmdbId || !tmdbConfigured()) {
    return { backdropUrls: local, logoUrl: '' };
  }
  const tipo = item.tipo === 'series' ? 'series' : 'movie';
  try {
    const data = await fetchTmdbImages(item.tmdbId, tipo);
    const paths = pickBackdropPaths(data.backdrops || []);
    const fromApi = tmdbBackdropUrlsFromPaths(paths);
    const logoUrl = pickLogoUrl(data.logos || []);
    const backdropUrls = [...new Set([...fromApi, ...local])];
    return { backdropUrls: backdropUrls.length ? backdropUrls : local, logoUrl };
  } catch {
    return { backdropUrls: local, logoUrl: '' };
  }
}

export function isValidHeroBackdropImage(img: HTMLImageElement): boolean {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) return false;
  if (w <= h) return false;
  if (w < 1000) return false;
  return true;
}