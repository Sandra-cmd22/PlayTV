import { isA24TmdbId } from './a24TmdbIndex';
import { normalizeForSearch } from './search';
import type { AnyTitulo, MediaTipo } from '../types/catalog';
import { tmdbConfigured } from '../services/tmdb';

const CACHE_KEY = 'playtv_tmdb_topics_v2';
const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 12 * 60 * 60 * 1000;
const CONCURRENCY = 4;
const WARM_LIMIT = 280;

const MARVEL_COMPANY_IDS: Record<number, 1> = {
  420: 1,
  7505: 1,
  19551: 1,
  13252: 1,
  38679: 1,
  11106: 1,
};
const DC_COMPANY_IDS: Record<number, 1> = {
  9993: 1,
  128064: 1,
  174082: 1,
  429: 1,
};
const NETFLIX_IDS: Record<number, 1> = { 213: 1, 178464: 1 };
const HBO_MAX_IDS: Record<number, 1> = { 49: 1, 3186: 1, 3268: 1 };
const APPLE_IDS: Record<number, 1> = { 2552: 1, 194232: 1 };
const PARAMOUNT_TV_IDS: Record<number, 1> = { 4330: 1 };
const A24_COMPANY_IDS: Record<number, 1> = { 41077: 1 };

type CacheEntry = { t: number; tags: string[]; r?: number; pop?: number; miss?: boolean };

type TopicCache = Record<string, CacheEntry>;

function cacheKey(tmdbId: number, mediaType: MediaTipo): string {
  return `${mediaType}:${tmdbId}`;
}

function loadCache(): TopicCache {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as TopicCache;
  } catch {
    return {};
  }
}

let memoryCache: TopicCache | null = null;
let flushTimer: number | null = null;

function getCache(): TopicCache {
  if (!memoryCache) memoryCache = loadCache();
  return memoryCache;
}

function scheduleFlush(): void {
  if (flushTimer != null) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(getCache()));
    } catch {
      /* quota */
    }
  }, 800);
}

function readEntry(key: string): CacheEntry | null {
  const e = getCache()[key];
  if (!e) return null;
  const ttl = e.miss ? MISS_TTL_MS : HIT_TTL_MS;
  if (Date.now() - e.t > ttl) return null;
  return e;
}

function writeEntry(key: string, entry: Omit<CacheEntry, 't'> & { t?: number }): void {
  getCache()[key] = { ...entry, t: entry.t ?? Date.now() };
  scheduleFlush();
}

interface TmdbNamed {
  id?: number;
  name?: string;
}

interface TmdbTopicPayload {
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  original_language?: string;
  origin_country?: string[];
  production_countries?: { iso_3166_1?: string }[];
  production_companies?: TmdbNamed[];
  networks?: TmdbNamed[];
  genres?: { id: number; name?: string }[];
  keywords?: { keywords?: TmdbNamed[]; results?: TmdbNamed[] };
  'watch/providers'?: { results?: { BR?: { flatrate?: { provider_id?: number; provider_name?: string }[] } } };
}

function normalizeText(value: string): string {
  return normalizeForSearch(value).replace(/[^a-z0-9]+/g, ' ').trim();
}

function classifyTmdbPayload(data: TmdbTopicPayload, providersObj?: TmdbTopicPayload['watch/providers']): {
  tags: string[];
  r: number;
  pop: number;
} {
  const tags = new Set<string>();
  const companies = data.production_companies ?? [];
  const networks = data.networks ?? [];
  const kwRaw = data.keywords?.keywords ?? data.keywords?.results ?? [];
  const keywords = Array.isArray(kwRaw) ? kwRaw : [];
  const genres = data.genres ?? [];
  const brFlatrate = providersObj?.results?.BR?.flatrate ?? [];

  const prodCountries = (data.production_countries ?? []).map((c) =>
    String(c.iso_3166_1 ?? '').toUpperCase(),
  );
  const origCountries = (data.origin_country ?? []).map((c) => String(c).toUpperCase());
  const origLang = String(data.original_language ?? '').toLowerCase();

  const hasCompanyOrNet = (idMap: Record<number, 1>, regex?: RegExp): boolean => {
    for (const c of companies) {
      if (!c) continue;
      if (c.id != null && idMap[c.id]) return true;
      if (regex && regex.test(normalizeText(c.name ?? ''))) return true;
    }
    for (const n of networks) {
      if (!n) continue;
      if (n.id != null && idMap[n.id]) return true;
      if (regex && regex.test(normalizeText(n.name ?? ''))) return true;
    }
    return false;
  };

  const hasProviderBR = (ids: number[], regex?: RegExp): boolean => {
    for (const p of brFlatrate) {
      if (!p) continue;
      if (p.provider_id != null && ids.includes(Number(p.provider_id))) return true;
      if (regex && regex.test(String(p.provider_name ?? '').toLowerCase())) return true;
    }
    return false;
  };

  const hasKeyword = (regex: RegExp): boolean =>
    keywords.some((k) => k && regex.test(normalizeText(k.name ?? '')));

  const hasGenreId = (id: number): boolean => genres.some((g) => g && Number(g.id) === id);

  if (hasCompanyOrNet(MARVEL_COMPANY_IDS, /\bmarvel\b/) || hasKeyword(/\bmarvel\b/)) {
    tags.add('marvel');
  }

  if (
    hasCompanyOrNet(
      DC_COMPANY_IDS,
      /^(dc|dc studios|dc films|dc entertainment|dc comics|dc animation)$/,
    ) ||
    hasKeyword(/\b(dc comics|dc extended universe|dceu|dc universe|dc animated universe)\b/)
  ) {
    tags.add('dc');
  }

  const isNetflixOrig = hasCompanyOrNet(NETFLIX_IDS, /\bnetflix\b/);
  if (isNetflixOrig || hasProviderBR([8, 1796], /\bnetflix\b/)) {
    tags.add('netflix');
    if (isNetflixOrig) tags.add('netflix-orig');
  }

  const isMaxOrig = hasCompanyOrNet(HBO_MAX_IDS, /\b(hbo|max original)\b/);
  if (isMaxOrig || hasProviderBR([1899, 384], /^(max|hbo max)$/)) {
    tags.add('max-hbo');
    if (isMaxOrig) tags.add('max-orig');
  }

  const isAppleOrig = hasCompanyOrNet(APPLE_IDS, /\b(apple tv|apple original|apple studios)\b/);
  if (isAppleOrig || hasProviderBR([350], /apple tv\+|apple tv plus/)) {
    tags.add('apple-tv');
    if (isAppleOrig) tags.add('apple-orig');
  }

  const isParamountOrig =
    hasCompanyOrNet(PARAMOUNT_TV_IDS, /\bparamount plus\b/) ||
    networks.some((n) => n && /paramount\+/i.test(String(n.name ?? '')));
  if (isParamountOrig || hasProviderBR([531], /\bparamount\b/)) {
    tags.add('paramount');
    if (isParamountOrig) tags.add('paramount-orig');
  }

  if (hasCompanyOrNet(A24_COMPANY_IDS, /^a24$/)) {
    tags.add('a24');
  }

  if (hasCompanyOrNet({ 3: 1 }, /^pixar/)) tags.add('pixar');
  if (hasKeyword(/\bstar wars\b/)) tags.add('star-wars');
  if (hasCompanyOrNet({}, /^national geographic\b/)) tags.add('nat-geo');
  if (hasCompanyOrNet({}, /^walt disney\b|^disney channel\b/)) tags.add('disney');

  if (origLang === 'ko' || origCountries.includes('KR') || prodCountries.includes('KR')) {
    tags.add('coreia');
  }

  if ((hasGenreId(16) && origLang === 'ja') || hasKeyword(/\banime\b/)) {
    tags.add('animes');
  }

  const voteAvg = Number(data.vote_average ?? 0);
  const voteCnt = Number(data.vote_count ?? 0);
  if (voteAvg >= 7.5 && voteCnt >= 150) {
    tags.add('aclamados');
  }

  return {
    tags: [...tags],
    r: Math.round(voteAvg * 10) / 10,
    pop: Math.round(Number(data.popularity ?? 0) * 10) / 10,
  };
}

async function fetchTopicPayload(
  tmdbId: number,
  tipo: MediaTipo,
): Promise<{ data: TmdbTopicPayload; providers?: TmdbTopicPayload['watch/providers'] } | null> {
  const key = apiKey();
  if (!key) return null;
  const segment = tipo === 'movie' ? 'movie' : 'tv';
  const url = new URL(`https://api.themoviedb.org/3/${segment}/${tmdbId}`);
  url.searchParams.set('api_key', key);
  url.searchParams.set('language', (import.meta.env.VITE_TMDB_LANGUAGE as string) || 'pt-BR');
  url.searchParams.set('append_to_response', 'keywords,watch/providers');
  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;
  const data = (await res.json()) as TmdbTopicPayload;
  return { data, providers: data['watch/providers'] };
}

function apiKey(): string {
  return (import.meta.env.VITE_TMDB_API_KEY as string | undefined)?.trim() || '';
}

export function heuristicTopicTags(t: AnyTitulo): string[] {
  const tags = new Set<string>();
  const hay = normalizeText(`${t.titulo} ${t.tituloOriginal ?? ''}`);
  const marvel =
    /\b(marvel|vingadores|avengers|spider man|homem aranha|x men|deadpool|guardians|guardioes|pantera negra|black panther|capita marvel|captain marvel|doctor strange|doutor estranho|ant man|homem formiga|thanos|loki|wanda|visao|vision|shang chi|eternals|eternos|moon knight|ms marvel|she hulk|what if|fantastic four|quarteto fantastico)\b/;
  const dc =
    /\b(\bdc\b|batman|superman|super man|wonder woman|mulher maravilha|flash|aquaman|suicide squad|esquadrao|justice league|liga da justica|joker|coringa|harley|shazam|peacemaker|lanterna verde|green lantern|birds of prey|esquadr[aã]o suicida)\b/;
  if (marvel.test(hay)) tags.add('marvel');
  if (dc.test(hay)) tags.add('dc');
  if (/\ba24\b/.test(hay) || isA24TmdbId(t.tmdbId)) tags.add('a24');
  const titles = [t.titulo, t.tituloOriginal ?? ''].map(normalizeText);
  const matchesTitle = (pattern: RegExp) => titles.some((title) => pattern.test(title));
  if (matchesTitle(/^(stranger things|wandinha|wednesday|round 6|squid game|dark|the crown|la casa de papel|money heist|the irishman|o irlandes|klaus|roma|pinocchio de guillermo del toro|guillermo del toro s pinocchio)$/)) {
    tags.add('netflix');
    tags.add('netflix-orig');
  }
  if (matchesTitle(/^(game of thrones|a guerra dos tronos|house of the dragon|a casa do dragao|the last of us|succession|euphoria|the sopranos|familia soprano|the wire|a escuta|chernobyl|true detective|the white lotus|the penguin|pinguim)$/)) {
    tags.add('max-hbo');
    tags.add('max-orig');
  }
  if (matchesTitle(/^(toy story\b|carros(?: [23])?$|cars(?: [23])?$|monstros s a$|monsters inc$|universidade monstros$|monsters university$|procurando (nemo|dory)$|finding (nemo|dory)$|ratatouille$|divertida mente(?: 2)?$|inside out(?: 2)?$|os incriveis(?: 2)?$|(?:the )?incredibles(?: 2)?$|wall e$|elementos$|elemental$|viva a vida e uma festa$|coco$|up altas aventuras$)/)) tags.add('pixar');
  if (matchesTitle(/^(star wars\b|guerra nas estrelas\b|(?:the )?mandalorian$|andor$|obi wan kenobi$|(?:rogue one|solo|han solo)\b.*star wars)/)) tags.add('star-wars');
  if (matchesTitle(/^(national geographic\b|free solo$|the rescue$|fire of love$|fogo de amor$|jane$|one strange rock$|planeta hostil$|hostile planet$)/)) tags.add('nat-geo');
  if (matchesTitle(/^(frozen\b|moana\b|encanto$|zootopia\b|o rei leao\b|the lion king\b|a pequena sereia\b|the little mermaid\b|a bela e a fera\b|beauty and the beast\b|lilo e stitch\b|lilo and stitch\b|mulan\b|aladdin\b|enrolados$|tangled$|piratas do caribe\b|pirates of the caribbean\b)/)) tags.add('disney');
  const nota = t.nota ?? 0;
  if (nota >= 7.5) tags.add('aclamados');
  return [...tags];
}

export function topicTagsForTitle(
  t: AnyTitulo,
  tipo: MediaTipo,
  cache?: TopicCache,
): string[] {
  const merged = new Set(heuristicTopicTags(t));
  if (t.tmdbId) {
    const key = cacheKey(t.tmdbId, tipo);
    const c = cache ?? getCache();
    const hit = readEntryFromStore(key, c);
    if (hit) hit.tags.forEach((tag) => merged.add(tag));
  }
  return [...merged];
}

function readEntryFromStore(key: string, store: TopicCache): CacheEntry | null {
  const e = store[key];
  if (!e) return null;
  const ttl = e.miss ? MISS_TTL_MS : HIT_TTL_MS;
  if (Date.now() - e.t > ttl) return null;
  return e;
}

async function resolveOne(t: AnyTitulo): Promise<void> {
  if (!t.tmdbId || !tmdbConfigured()) return;
  const tipo: MediaTipo = t.tipo === 'series' ? 'series' : 'movie';
  const key = cacheKey(t.tmdbId, tipo);
  if (readEntry(key)) return;

  const payload = await fetchTopicPayload(t.tmdbId, tipo);
  if (!payload?.data) {
    writeEntry(key, { tags: heuristicTopicTags(t), miss: true });
    return;
  }
  const classified = classifyTmdbPayload(payload.data, payload.providers);
  const tags = new Set([...heuristicTopicTags(t), ...classified.tags]);
  writeEntry(key, { tags: [...tags], r: classified.r, pop: classified.pop });
}

export type TopicTagsListener = () => void;

let warming = false;
const listeners = new Set<TopicTagsListener>();

export function subscribeTopicTags(cb: TopicTagsListener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function notify(): void {
  listeners.forEach((cb) => cb());
}

/** Preenche cache TMDB em segundo plano (estilo Biblioteca de filmes). */
export function warmHomeTopicTags(titulos: AnyTitulo[]): void {
  if (!tmdbConfigured() || warming) return;
  const candidates = titulos
    .filter((t) => t.tmdbId)
    .sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0))
    .slice(0, WARM_LIMIT);

  if (!candidates.length) return;
  warming = true;

  let idx = 0;
  const worker = async () => {
    while (idx < candidates.length) {
      const t = candidates[idx++];
      try {
        await resolveOne(t);
      } catch {
        /* ignore */
      }
    }
  };

  void (async () => {
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    warming = false;
    notify();
  })();
}

export function getTopicTagCacheSnapshot(): TopicCache {
  return { ...getCache() };
}
