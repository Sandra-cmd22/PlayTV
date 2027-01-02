import { posterUrl, tmdbConfigured, tmdbFetch } from '../../services/tmdb';

const CACHE_KEY = 'playtv_home_topic_logos_v5';

/** Paths oficiais TMDB (empresas + JustWatch). */
const STATIC_LOGOS: Record<string, string> = {
  marvel: posterUrl('/hUzeosd33nzE5MCNsZxCGEKTXaQ.png', 'w300'),
  /** TMDB PNG escuro — DC azul clássico em `/public/logos`. */
  dc: '/logos/dc.png',
  netflix: posterUrl('/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg', 'w300'),
  'max-hbo': posterUrl('/fksCUZ9QDWZMUwL2LgMtLckROUN.jpg', 'w300'),
  'apple-tv': posterUrl('/2E03IAZsX4ZaUqM7tXlctEPMGWS.jpg', 'w300'),
  paramount: posterUrl('/h5DcR0J2EESLitnhR8xLG1QymTE.jpg', 'w300'),
  /** TMDB PNG escuro — versão branca servida em `/public/logos`. */
  a24: '/logos/a24.png',
};

/** Atualiza logos de streaming quando a API responder (paths podem mudar). */
const STREAMING_PROVIDER_IDS: Record<string, number> = {
  netflix: 8,
  'max-hbo': 1899,
  'apple-tv': 350,
  paramount: 531,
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
  return runtimeLogos[topicId] ?? STATIC_LOGOS[topicId];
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

/** Atualiza logos de provedores via TMDB (BR). Empresas Marvel/DC/A24 usam paths estáveis. */
export function refreshHomeStreamingLogos(): void {
  if (!tmdbConfigured() || refreshStarted) return;
  refreshStarted = true;

  void (async () => {
    try {
      const data = await tmdbFetch<{ results?: { provider_id?: number; logo_path?: string | null }[] }>(
        '/watch/providers/movie',
        { watch_region: 'BR' },
      );
      const byId = new Map<number, string>();
      for (const p of data.results ?? []) {
        if (p.provider_id != null && p.logo_path) {
          byId.set(p.provider_id, posterUrl(p.logo_path, 'w300'));
        }
      }
      let changed = false;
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