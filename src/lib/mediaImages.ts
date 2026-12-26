import { backdropUrl, posterUrl, TMDB_IMAGE_BASE } from '../services/tmdb';
import type { TituloBase } from '../types/catalog';

const POSTER_KEYS = [
  'capa',
  'posterUrl',
  'originalPosterUrl',
  'poster_url',
  'posterPath',
  'poster_path',
  'capaUrl',
  'cover',
  'coverUrl',
  'thumbnail',
  'thumb',
  'imagem',
  'image',
  'foto',
] as const;

const BACKDROP_KEYS = [
  'imagemFundo',
  'backdropUrl',
  'backdrop_url',
  'bannerUrl',
  'banner_url',
  'backdropPath',
  'backdrop_path',
  'banner',
  'fanart',
  'backgroundUrl',
  'imagemFundo',
] as const;

export function isAbsoluteImageUrl(value: string): boolean {
  const v = value.trim().toLowerCase();
  return (
    v.startsWith('http://') ||
    v.startsWith('https://') ||
    v.startsWith('//')
  );
}

export function isTmdbRelativePath(value: string): boolean {
  const v = value.trim();
  if (!v || v.includes('://')) return false;
  if (/^w\d+\//i.test(v)) return true;
  if (v.startsWith('/')) return v.length > 1;
  return /^[\w.-]+\.(jpg|jpeg|png|webp|svg)$/i.test(v);
}

function withHttpsProtocol(url: string): string {
  const s = url.trim();
  if (s.startsWith('//')) return `https:${s}`;
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s.replace(/^\/+/, '')}`;
}

function normalizeTmdbHostUrl(str: string, defaultSize: 'w500' | 'w1280'): string {
  const lower = str.toLowerCase();
  if (!lower.includes('image.tmdb.org')) return '';
  const full = withHttpsProtocol(str);
  if (/\/t\/p\/w\d+\//i.test(full)) return full;
  const pathMatch = full.match(/image\.tmdb\.org\/(.+)$/i);
  if (pathMatch) {
    const rest = pathMatch[1].replace(/^t\/p\//i, '');
    if (/^w\d+\//i.test(rest)) return `${TMDB_IMAGE_BASE}/${rest}`;
    const path = rest.startsWith('/') ? rest : `/${rest}`;
    return `${TMDB_IMAGE_BASE}/${defaultSize}${path}`;
  }
  return full;
}

/** Converte path TMDB ou URL absoluta em URL utilizável em <img>. */
export function resolvePosterImage(value: unknown): string {
  if (value == null) return '';
  const str = String(value).trim();
  if (!str) return '';
  if (isAbsoluteImageUrl(str)) {
    return withHttpsProtocol(str);
  }
  const tmdbHost = normalizeTmdbHostUrl(str, 'w500');
  if (tmdbHost) return tmdbHost;
  if (/^w\d+\//i.test(str)) {
    return `${TMDB_IMAGE_BASE}/${str}`;
  }
  if (isTmdbRelativePath(str)) {
    const path = str.startsWith('/') ? str : `/${str}`;
    return posterUrl(path, 'w500');
  }
  return '';
}

export function resolveBackdropImage(value: unknown): string {
  if (value == null) return '';
  const str = String(value).trim();
  if (!str) return '';
  if (isAbsoluteImageUrl(str)) {
    return withHttpsProtocol(str);
  }
  const tmdbHost = normalizeTmdbHostUrl(str, 'w1280');
  if (tmdbHost) return tmdbHost;
  if (/^w\d+\//i.test(str)) {
    return `${TMDB_IMAGE_BASE}/${str}`;
  }
  if (isTmdbRelativePath(str)) {
    const path = str.startsWith('/') ? str : `/${str}`;
    return backdropUrl(path, 'w1280');
  }
  return '';
}

/** URL de capa pronta para &lt;img&gt; (aliases + normalização). */
export function posterForTitulo(t: TituloBase & Record<string, unknown>): string {
  const picked = pickPosterFromRaw(t);
  if (picked) return picked;
  if (t.capa?.trim()) {
    const resolved = resolvePosterImage(t.capa);
    return resolved || t.capa.trim();
  }
  return '';
}

/** Capa para cards da TV: tamanho uniforme w342 (evita misturar original/w500). */
export function posterForTituloCard(t: TituloBase & Record<string, unknown>): string {
  const url = posterForTitulo(t);
  if (!url?.trim()) return '';
  if (!url.includes('image.tmdb.org')) return url;
  const pathMatch = url.match(/\/t\/p\/(?:w\d+|original)(\/[^?#]+)/i);
  const path = pathMatch?.[1];
  if (path) return `${TMDB_IMAGE_BASE}/w342${path}`;
  return url.replace(/\/t\/p\/w\d+\//i, '/t/p/w342/');
}

/** Fallbacks de capa para fileiras (w342 → w500 → w780). */
export function posterCardUrlAlternates(url: string): string[] {
  const clean = url?.trim();
  if (!clean) return [];
  if (!clean.includes('image.tmdb.org')) return [clean];
  const pathMatch = clean.match(/\/t\/p\/(?:w\d+|original)(\/[^?#]+)/i);
  const path = pathMatch?.[1];
  if (!path) return [clean];
  return [...new Set([`${TMDB_IMAGE_BASE}/w342${path}`, `${TMDB_IMAGE_BASE}/w500${path}`, `${TMDB_IMAGE_BASE}/w780${path}`])];
}

export function backdropForTitulo(t: TituloBase & Record<string, unknown>): string {
  const picked = pickBackdropFromRaw(t);
  if (picked) return picked;
  if (t.imagemFundo?.trim()) {
    const resolved = resolveBackdropImage(t.imagemFundo);
    return resolved || t.imagemFundo.trim();
  }
  return posterForTitulo(t);
}

/** Banner hero: apenas backdrop (nunca capa/poster). */
export function heroBackdropFromTitulo(t: TituloBase & Record<string, unknown>): string {
  const picked = pickBackdropFromRaw(t);
  if (picked) return upgradeToHeroBackdropSize(picked);
  if (t.imagemFundo?.trim()) {
    const resolved = resolveBackdropImage(t.imagemFundo);
    if (resolved) return upgradeToHeroBackdropSize(resolved);
  }
  return '';
}

function upgradeToHeroBackdropSize(url: string): string {
  const trimmed = url.trim();
  if (!trimmed.includes('image.tmdb.org')) return trimmed;
  const pathMatch = trimmed.match(/\/t\/p\/(?:w\d+|original)(\/[^?#]+)/i);
  const path = pathMatch?.[1];
  if (path) {
    return `${TMDB_IMAGE_BASE}/original${path}`;
  }
  return trimmed.replace(/\/t\/p\/w\d+\//i, '/t/p/original/');
}

/** URLs de backdrop para hero: original → w1280 (sem w500/w780). */
export function heroBackdropUrlAlternates(url: string): string[] {
  const clean = url?.trim();
  if (!clean) return [];
  if (!clean.includes('image.tmdb.org')) return [clean];

  const pathMatch = clean.match(/\/t\/p\/(?:w\d+|original)(\/[^?#]+)/i);
  const path = pathMatch?.[1];
  if (!path) return [clean];

  return [...new Set([`${TMDB_IMAGE_BASE}/original${path}`, `${TMDB_IMAGE_BASE}/w1280${path}`])];
}

export function pickPosterFromRaw(raw: Record<string, unknown>): string {
  for (const key of POSTER_KEYS) {
    const url = resolvePosterImage(raw[key]);
    if (url) return url;
  }
  return '';
}

export function pickBackdropFromRaw(raw: Record<string, unknown>): string {
  for (const key of BACKDROP_KEYS) {
    const url = resolveBackdropImage(raw[key]);
    if (url) return url;
  }
  return '';
}

/** Mantém valor existente se o novo estiver vazio. */
export function pickNonEmpty(incoming?: string, existing?: string): string | undefined {
  const inc = incoming?.trim() || '';
  if (inc) return inc;
  const ex = existing?.trim() || '';
  return ex || undefined;
}

/** URLs alternativas TMDB se o tamanho original falhar. */
export function imageUrlAlternates(url: string): string[] {
  const clean = url?.trim();
  if (!clean) return [];
  const list: string[] = [clean];
  if (!clean.includes('image.tmdb.org')) return list;

  const pathMatch = clean.match(/\/t\/p\/(?:w\d+|original)(\/[^?#]+)/i);
  const path = pathMatch?.[1];
  if (path) {
    for (const size of ['w342', 'w500', 'w780', 'original']) {
      list.push(`${TMDB_IMAGE_BASE}/${size}${path}`);
    }
  } else {
    list.push(clean.replace(/w\d+\//, 'w342/'));
    list.push(clean.replace(/w\d+\//, 'w500/'));
  }
  return [...new Set(list)];
}

export function parseTmdbId(raw: Record<string, unknown>): number | undefined {
  const candidates = [raw.tmdbId, raw.tmdb_id, raw.idTmdb, (raw.tmdb as { id?: number })?.id];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
}