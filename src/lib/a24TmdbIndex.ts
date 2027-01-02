import { tmdbConfigured } from '../services/tmdb';

const A24_COMPANY_ID = 41077;
const STORAGE_KEY = 'playtv_a24_tmdb_ids_v1';

/** Fallback imediato (secção A24 na home mesmo antes do discover TMDB). */
const A24_TMDB_FALLBACK_IDS: readonly number[] = [
  376867, 391713, 545611, 493922, 530385, 310593, 264660, 615643, 346698, 399170, 496474,
  458737, 396940, 419430, 411088, 566076, 530915, 399552, 765245, 76341, 567609, 414454,
  440161, 484285, 572468, 401644, 354912, 466272, 482321, 508947, 614934, 520763, 641501,
  635991, 597891, 674324, 726684, 837332, 941965, 522924, 469922, 396535, 1010581, 594087,
  324786, 329865, 411019, 541134, 619979, 554230, 666277, 753342, 594669, 843846,
];

let runtimeIds: Set<number> | null = null;
let loadingDiscover = false;

function apiKey(): string {
  return (import.meta.env.VITE_TMDB_API_KEY as string | undefined)?.trim() || '';
}

function mergeStore(extra: Iterable<number>): Set<number> {
  const out = new Set<number>(A24_TMDB_FALLBACK_IDS);
  for (const id of extra) out.add(id);
  return out;
}

export function getA24TmdbIdSet(): Set<number> {
  if (runtimeIds) return runtimeIds;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as number[];
      if (Array.isArray(parsed)) {
        runtimeIds = mergeStore(parsed);
        return runtimeIds;
      }
    }
  } catch {
    /* ignore */
  }
  runtimeIds = mergeStore([]);
  return runtimeIds;
}

export function isA24TmdbId(tmdbId: number | undefined | null): boolean {
  if (!tmdbId) return false;
  return getA24TmdbIdSet().has(tmdbId);
}

export type A24IndexListener = () => void;
const listeners = new Set<A24IndexListener>();

export function subscribeA24Index(cb: A24IndexListener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function notifyA24Index(): void {
  listeners.forEach((cb) => cb());
}

/** Lista filmes da A24 (empresa 41077) e cruza com o teu catálogo. */
export function warmA24TmdbDiscoverIndex(): void {
  if (!tmdbConfigured() || loadingDiscover) return;
  const key = apiKey();
  if (!key) return;
  loadingDiscover = true;

  void (async () => {
    try {
      const ids = new Set(getA24TmdbIdSet());
      let changed = false;
      for (let page = 1; page <= 5; page++) {
        const url = new URL('https://api.themoviedb.org/3/discover/movie');
        url.searchParams.set('api_key', key);
        url.searchParams.set('with_companies', String(A24_COMPANY_ID));
        url.searchParams.set('sort_by', 'popularity.desc');
        url.searchParams.set('vote_count.gte', '20');
        url.searchParams.set('page', String(page));
        const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
        if (!res.ok) break;
        const body = (await res.json()) as {
          results?: { id?: number }[];
          total_pages?: number;
        };
        for (const row of body.results ?? []) {
          if (row.id && !ids.has(row.id)) {
            ids.add(row.id);
            changed = true;
          }
        }
        if (page >= (body.total_pages ?? page)) break;
      }
      if (changed) {
        runtimeIds = ids;
        const extra = [...ids].filter((id) => !A24_TMDB_FALLBACK_IDS.includes(id));
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(extra));
        } catch {
          /* quota */
        }
        notifyA24Index();
      }
    } finally {
      loadingDiscover = false;
    }
  })();
}