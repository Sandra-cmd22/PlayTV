import { isA24TmdbId } from './a24TmdbIndex';
import { normalizeForSearch } from './search';
import type { AnyTitulo, CatalogoCompleto, MediaTipo } from '../types/catalog';
import { tmdbConfigured } from '../services/tmdb';
import { isSerieParaUi } from './mediaKind';

const CACHE_KEY = 'playtv_tmdb_topics_v3';
const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 12 * 60 * 60 * 1000;
const CONCURRENCY = 3;
const REQUEST_GAP_MS = 200;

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
const A24_COMPANY_IDS: Record<number, 1> = { 41077: 1 };

// Originais confirmados pelo ID e tipo do TMDB, sem confundir títulos homônimos.
const VERIFIED_TOPIC_TAGS: Readonly<Record<string, readonly string[]>> = {
  'series:291507': ['netflix', 'netflix-orig'], // O Corpo (The Body, 2026)
  'series:250307': ['max-hbo', 'max-orig'], // The Pitt
  'series:224372': ['max-hbo', 'max-orig'], // O Cavaleiro dos Sete Reinos
  'series:273240': ['prime-video', 'prime-orig'], // Off Campus: Amores Improváveis
  'series:288673': ['prime-video', 'prime-orig'], // Carrie, a Estranha (série)
};

// Disponibilidade por assinatura no Brasil, usada só enquanto o TMDB não responder.
const BR_PROVIDER_FALLBACK: Readonly<Record<string, readonly string[]>> = {
  'movie:939243': ['paramount'], // Sonic 3: O Filme
  'movie:1100782': ['paramount'], // Sorria 2
};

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
  belongs_to_collection?: { name?: string } | null;
  title?: string;
  original_title?: string;
  name?: string;
  original_name?: string;
  genres?: { id: number; name?: string }[];
  keywords?: { keywords?: TmdbNamed[]; results?: TmdbNamed[] };
  'watch/providers'?: { results?: { BR?: { flatrate?: { provider_id?: number; provider_name?: string }[] } } };
}

function normalizeText(value: string): string {
  return normalizeForSearch(value).replace(/[^a-z0-9]+/g, ' ').trim();
}

export function classifyTmdbPayload(data: TmdbTopicPayload, providersObj = data['watch/providers']): {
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

  const hasOriginal = (companyIds: number[], networkIds: number[], pattern: RegExp): boolean =>
    companies.some((company) => company && company.id != null && companyIds.includes(company.id)) ||
    networks.some((network) => network && network.id != null && networkIds.includes(network.id)) ||
    hasCompanyOrNet({}, pattern);

  const hasProviderBR = (ids: number[], regex?: RegExp): boolean => {
    for (const p of brFlatrate) {
      if (!p) continue;
      if (p.provider_id != null && ids.includes(Number(p.provider_id))) return true;
      if (regex && regex.test(normalizeText(p.provider_name ?? ''))) return true;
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

  const isNetflixOrig = hasOriginal([178464], [213], /^netflix\b/);
  if (isNetflixOrig || hasProviderBR([8, 1796], /^netflix(?: standard with ads)?$/)) {
    tags.add('netflix');
    if (isNetflixOrig) tags.add('netflix-orig');
  }

  const isMaxOrig = hasOriginal([], [49, 3186, 3268], /^(hbo\b|home box office\b|max(?: originals?)?$)/);
  if (isMaxOrig || hasProviderBR([1899, 384], /^(max|hbo max)$/)) {
    tags.add('max-hbo');
    if (isMaxOrig) tags.add('max-orig');
  }

  const isAppleOrig = hasOriginal([194232], [2552], /^apple (tv\b|original\b|studios\b)/);
  if (isAppleOrig || hasProviderBR([350], /^apple tv(?: plus)?$/)) {
    tags.add('apple-tv');
    if (isAppleOrig) tags.add('apple-orig');
  }

  const isParamountOrig = hasOriginal([], [4330], /^paramount plus\b/) ||
    [...companies, ...networks].some((entry) => /^paramount\+/i.test(entry?.name?.trim() ?? ''));
  if (isParamountOrig || hasProviderBR([531], /^paramount(?: plus)?$/)) {
    tags.add('paramount');
    if (isParamountOrig) tags.add('paramount-orig');
  }

  const isPrimeOrig = hasOriginal([20580], [1024], /^(amazon (studios|mgm studios|prime video|originals?)|prime video(?: originals?)?)$/);
  if (isPrimeOrig || hasProviderBR([119], /^(?:amazon )?prime video(?: with ads)?$/)) {
    tags.add('prime-video');
    if (isPrimeOrig) tags.add('prime-orig');
  }

  if (hasCompanyOrNet(A24_COMPANY_IDS, /^a24$/)) {
    tags.add('a24');
  }

  if (hasCompanyOrNet({ 3: 1 }, /^pixar/)) tags.add('pixar');
  if (hasKeyword(/\bstar wars\b/) ||
    [data.belongs_to_collection?.name, data.title, data.original_title, data.name, data.original_name]
      .some((value) => /\b(star wars|guerra nas estrelas)\b/.test(normalizeText(value ?? '')))) tags.add('star-wars');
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
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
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
  if (t.tipo === 'series' && matchesTitle(/^(the boys|gen v|reacher|invincible|invencivel|the marvelous mrs maisel|a maravilhosa sra maisel|the wheel of time|a roda do tempo)$/)) tags.add('prime-video');
  if (t.tipo === 'series' && matchesTitle(/^(ted lasso|severance|ruptura|the morning show|slow horses|silo|for all mankind|foundation|fundacao)$/)) tags.add('apple-tv');
  if (t.tipo === 'series' && matchesTitle(/^(star trek strange new worlds|star trek picard|star trek lower decks|tulsa king|special ops lioness|lioness|1883|1923)$/)) tags.add('paramount');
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
  if (t.tmdbId) {
    const key = cacheKey(t.tmdbId, tipo);
    const c = cache ?? getCache();
    const hit = readEntryFromStore(key, c);
    const verifiedTags = VERIFIED_TOPIC_TAGS[key] ?? [];
    if (hit && !hit.miss) {
      const tags = new Set([...hit.tags, ...verifiedTags]);
      if (isA24TmdbId(t.tmdbId)) tags.add('a24');
      return [...tags];
    }
    return [...new Set([...heuristicTopicTags(t), ...verifiedTags, ...(BR_PROVIDER_FALLBACK[key] ?? [])])];
  }
  return heuristicTopicTags(t);
}

function readEntryFromStore(key: string, store: TopicCache): CacheEntry | null {
  const e = store[key];
  if (!e) return null;
  const ttl = e.miss ? MISS_TTL_MS : HIT_TTL_MS;
  if (Date.now() - e.t > ttl) return null;
  return e;
}

async function resolveOne(t: AnyTitulo, tipo: MediaTipo): Promise<void> {
  if (!t.tmdbId) return;
  const key = cacheKey(t.tmdbId, tipo);
  if (readEntry(key)) return;

  const payload = await fetchTopicPayload(t.tmdbId, tipo);
  if (!payload?.data) {
    writeEntry(key, { tags: [], miss: true });
    return;
  }
  const classified = classifyTmdbPayload(payload.data, payload.providers);
  writeEntry(key, classified);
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
export function warmHomeTopicTags(titulos: AnyTitulo[], catalog: CatalogoCompleto | null): void {
  if (!tmdbConfigured() || warming) return;
  const movieIds = new Set(catalog?.filmes.map(({ id }) => id));
  const seriesIds = new Set(catalog?.series.map(({ id }) => id));
  const queued = new Set<string>();
  const candidates = [...titulos].sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0)).flatMap((title) => {
    if (!title.tmdbId) return [];
    const type: MediaTipo = movieIds.has(title.id) ? 'movie' :
      seriesIds.has(title.id) || isSerieParaUi(title) ? 'series' : 'movie';
    const key = cacheKey(title.tmdbId, type);
    if (queued.has(key) || readEntry(key)) return [];
    queued.add(key);
    return [{ title, type }];
  });

  if (!candidates.length) return;
  warming = true;

  let idx = 0;
  let stopped = false;
  let lastNotify = 0;
  const worker = async () => {
    while (!stopped && idx < candidates.length) {
      const { title, type } = candidates[idx++];
      try {
        await resolveOne(title, type);
      } catch {
        // Preserve the cache and avoid continuing a batch when TMDB is unavailable.
        stopped = true;
      }
      if (Date.now() - lastNotify >= 1000) {
        lastNotify = Date.now();
        notify();
      }
      if (!stopped && idx < candidates.length) await new Promise((resolve) => window.setTimeout(resolve, REQUEST_GAP_MS));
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
