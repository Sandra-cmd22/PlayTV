const PREFIX = 'playtv_sub_cache_v1:';
const MAX_ENTRIES = 400;

export interface SubtitleCacheEntry {
  vtt: string;
  label: string;
  lang: string;
  savedAt: string;
}

export function subtitleCacheKey(parts: {
  tmdbId: number;
  type: 'movie' | 'tv';
  season?: number;
  episode?: number;
  lang: string;
  source: string;
}): string {
  const s = parts.season ?? 0;
  const e = parts.episode ?? 0;
  return `${parts.tmdbId}|${parts.type}|${s}|${e}|${parts.lang}|${parts.source}`;
}

function storageKey(key: string): string {
  return PREFIX + key;
}

export function readSubtitleCache(key: string): SubtitleCacheEntry | null {
  try {
    const raw = localStorage.getItem(storageKey(key));
    if (!raw) return null;
    return JSON.parse(raw) as SubtitleCacheEntry;
  } catch {
    return null;
  }
}

export function writeSubtitleCache(key: string, entry: SubtitleCacheEntry): void {
  try {
    pruneSubtitleCacheIfNeeded();
    localStorage.setItem(storageKey(key), JSON.stringify(entry));
  } catch {
    /* quota */
  }
}

function pruneSubtitleCacheIfNeeded(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    if (keys.length <= MAX_ENTRIES) return;
    keys
      .map((k) => {
        let savedAt = '';
        try {
          savedAt = (JSON.parse(localStorage.getItem(k) || '{}') as SubtitleCacheEntry).savedAt;
        } catch {
          /* ignore */
        }
        return { k, savedAt };
      })
      .sort((a, b) => a.savedAt.localeCompare(b.savedAt))
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach(({ k }) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}