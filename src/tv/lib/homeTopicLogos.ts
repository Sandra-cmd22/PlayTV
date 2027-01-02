import { posterUrl, tmdbConfigured, tmdbFetch } from '../../services/tmdb';

const CACHE_KEY = 'playtv_home_topic_logos_v7';

/** Marcas locais e paths oficiais TMDB (empresas + JustWatch). */
const STATIC_LOGOS: Record<string, string> = {
  marvel: posterUrl('/hUzeosd33nzE5MCNsZxCGEKTXaQ.png', 'w300'),
  /** TMDB PNG escuro — DC azul clássico em `/public/logos`. */
  dc: '/logos/dc.png',
  netflix: '/logos/netflix.svg',
  'max-hbo': posterUrl('/fksCUZ9QDWZMUwL2LgMtLckROUN.jpg', 'w300'),
  pixar: posterUrl('/1TjvGVDMYsj6JBxOAkUHpPEwLf7.png', 'w300'),
  disney: posterUrl('/wdrCwmRnLFJhEoH8GSfymY85KHT.png', 'w300'),
  // Marca da franquia; no TMDB, logos de Star Wars são por filme/série.
  'star-wars': '/logos/star-wars.svg',
  'apple-tv': posterUrl('/2E03IAZsX4ZaUqM7tXlctEPMGWS.jpg', 'w300'),
  paramount: posterUrl('/h5DcR0J2EESLitnhR8xLG1QymTE.jpg', 'w300'),
  'prime-video': posterUrl('/emthp39XA2YScoYL1p0sdbAH2WA.jpg', 'w300'),
  /** TMDB PNG escuro — versão branca servida em `/public/logos`. */
  a24: '/logos/a24.png',
};

/** Atualiza logos de streaming quando a API responder (paths podem mudar). */
const STREAMING_PROVIDER_IDS: Record<string, number> = {
  'max-hbo': 1899,
  'apple-tv': 350,
  paramount: 531,
  'prime-video': 119,
};

type LogoCache = Record<string, string>;

let runtimeLogos: LogoCache = { ...STATIC_LOGOS };
let refreshStarted = false;

function loadCache(): LogoCache {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return { ...STATIC_LOGOS };
    const parsed = JSON.parse(raw) as LogoCache;
    return { ...STATIC_LOGOS, ...parsed };
  } catch {
    return { ...STATIC_LOGOS };
  }
}

runtimeLogos = loadCache();

export function homeTopicLogo(topicId: string): string | undefined {
  if (topicId === 'aclamados') return undefined;
  if (topicId === 'star-wars') return STATIC_LOGOS[topicId];
  return runtimeLogos[topicId] ?? STATIC_LOGOS[topicId];
}

export function homeBrandLogoSources(topicId: string): string[] {
  return [...new Set([homeTopicLogo(topicId), STATIC_LOGOS[topicId]])].filter(
    (url): url is string => Boolean(url),
  );
}

export function homeTopicLogoForRow(rowId: string): string | undefined {
  if (!rowId.startsWith('topic-')) return undefined;
  return homeTopicLogo(rowId.slice('topic-'.length));
}

export function enrichRowTitleLogo<T extends { id: string; titleLogo?: string }>(row: T): T {
  if (row.titleLogo) return row;
  const logo = homeTopicLogoForRow(row.id);
  if (!logo) return row;
  return { ...row, titleLogo: logo };
}

/** Atualiza logos do TMDB sem depender da rede para as marcas com paths estáveis. */
export function refreshHomeStreamingLogos(): void {
  if (!tmdbConfigured() || refreshStarted) return;
  refreshStarted = true;

  void (async () => {
    try {
      const [providers, natGeo] = await Promise.allSettled([
        tmdbFetch<{ results?: { provider_id?: number; logo_path?: string | null }[] }>(
          '/watch/providers/movie',
          { watch_region: 'BR' },
        ),
        tmdbFetch<{ logo_path?: string | null }>('/network/43'),
      ]);
      const byId = new Map<number, string>();
      for (const p of (providers.status === 'fulfilled' ? providers.value.results : []) ?? []) {
        if (p.provider_id != null && p.logo_path) {
          byId.set(p.provider_id, posterUrl(p.logo_path, 'w300'));
        }
      }
      let changed = false;
      if (natGeo.status === 'fulfilled' && natGeo.value.logo_path) {
        const logo = posterUrl(natGeo.value.logo_path, 'w300');
        if (runtimeLogos['nat-geo'] !== logo) {
          runtimeLogos['nat-geo'] = logo;
          changed = true;
        }
      }
      for (const [topicId, providerId] of Object.entries(STREAMING_PROVIDER_IDS)) {
        const url = byId.get(providerId);
        if (url && runtimeLogos[topicId] !== url) {
          runtimeLogos[topicId] = url;
          changed = true;
        }
      }
      if (changed) {
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(runtimeLogos));
        } catch {
          /* quota */
        }
        window.dispatchEvent(new Event('playtv-home-logos-updated'));
      }
    } catch {
      /* mantém estáticos */
    } finally {
      refreshStarted = false;
    }
  })();
}
