import { playbackSourceForUrl, playLinksForPlayback } from '../../lib/playLinks';
import type { AnyTitulo, VideoLink } from '../../types/catalog';
import { listPlayableEpisodes, episodeMatches } from './episodeNav';
import type { PlayEpisodeInfo } from './types';

const STORAGE_KEY = 'playtv_watch_progress_v1';
const listeners = new Set<() => void>();

export interface WatchProgress {
  titleId: string;
  linkId: string;
  episode: PlayEpisodeInfo | null;
  seconds: number;
  duration: number;
}

export function isResumableProgress(seconds: number, duration: number): boolean {
  return Number.isFinite(seconds) && Number.isFinite(duration) && seconds >= 10 && duration - seconds >= 5;
}

function loadProgress(): WatchProgress[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter((entry): entry is WatchProgress =>
      entry && typeof entry.titleId === 'string' && typeof entry.linkId === 'string' &&
      (entry.episode === null || (Number.isInteger(entry.episode?.temporada) && Number.isInteger(entry.episode?.episodio))) &&
      isResumableProgress(entry.seconds, entry.duration),
    );
  } catch {
    return [];
  }
}

let progress: WatchProgress[] | undefined;
export function getWatchProgress(): WatchProgress[] {
  return progress ??= loadProgress();
}

export function subscribeWatchProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next: WatchProgress[]) {
  progress = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep this session usable when browser storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}

export function saveWatchProgress(entry: WatchProgress) {
  if (!isResumableProgress(entry.seconds, entry.duration)) return;
  publish([entry, ...getWatchProgress().filter((saved) => saved.titleId !== entry.titleId)].slice(0, 40));
}

export function finishWatchProgress(titleId: string, episode: PlayEpisodeInfo | null) {
  const previous = getWatchProgress();
  const next = previous.filter((saved) => saved.titleId !== titleId ||
    (saved.episode && episode ? !episodeMatches(saved.episode, episode) : saved.episode !== episode),
  );
  if (next.length !== previous.length) publish(next);
}

export function availableWatchProgress(entries: WatchProgress[], catalog: Map<string, AnyTitulo>) {
  return entries.flatMap((entry) => {
    const item = catalog.get(entry.titleId);
    if (!item) return [];
    const episode = entry.episode && item.tipo === 'series'
      ? listPlayableEpisodes(item).find((target) => episodeMatches(target.info, entry.episode!))
      : undefined;
    if (entry.episode && !episode) return [];
    const links = episode ? episode.episodio.links : playLinksForPlayback(item);
    const playable = links.filter(({ url }) => {
      const kind = playbackSourceForUrl(url).kind;
      return kind === 'native' || kind === 'drive';
    });
    const link: VideoLink | undefined = playable.find(({ id }) => id === entry.linkId) ?? playable[0];
    return link ? [{ ...entry, item, link, links: playable, episode: episode?.info ?? null }] : [];
  });
}

export function resumePosition(seconds: number, duration: number): number | null {
  return isResumableProgress(seconds, duration) ? seconds : null;
}
