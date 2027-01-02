import { playbackSourceForUrl, playLinksForPlayback } from '../../lib/playLinks';
import { isSubtitleLink } from '../../lib/subtitles';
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
  return Number.isFinite(seconds) && Number.isFinite(duration) && seconds >= 1 && duration - seconds >= 5;
}

function loadProgress(): WatchProgress[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter((entry): entry is WatchProgress =>
      entry && typeof entry.titleId === 'string' && typeof entry.linkId === 'string' &&
      (entry.episode === null || (Number.isInteger(entry.episode?.temporada) && Number.isInteger(entry.episode?.episodio))) &&
      (isResumableProgress(entry.seconds, entry.duration) || (entry.seconds === 0 && entry.duration === 0)),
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

function saveRecent(entry: WatchProgress) {
  publish([entry, ...getWatchProgress().filter((saved) => saved.titleId !== entry.titleId)].slice(0, 40));
}

/** Registra a abertura mesmo antes de existir uma posição de playback mensurável. */
export function recordWatchOpening(titleId: string, linkId: string, episode: PlayEpisodeInfo | null) {
  const previous = getWatchProgress().find((saved) => saved.titleId === titleId);
  const previousEpisode = previous?.episode ?? null;
  const sameEpisode = previousEpisode && episode
    ? episodeMatches(previousEpisode, episode)
    : previousEpisode === episode;
  const position = sameEpisode && previous ? previous : { seconds: 0, duration: 0 };
  saveRecent({ titleId, linkId, episode, seconds: position.seconds, duration: position.duration });
}

export function saveWatchProgress(entry: WatchProgress) {
  if (!isResumableProgress(entry.seconds, entry.duration)) return;
  saveRecent(entry);
}

export function finishWatchProgress(titleId: string, episode: PlayEpisodeInfo | null) {
  const previous = getWatchProgress();
  const next = previous.filter((saved) => saved.titleId !== titleId ||
    (saved.episode && episode ? !episodeMatches(saved.episode, episode) : saved.episode !== episode),
  );
  if (next.length !== previous.length) publish(next);
}

function supportsResume(link: VideoLink): boolean {
  const kind = playbackSourceForUrl(link.url).kind;
  return kind === 'native' || kind === 'drive';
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
    const playable = links.filter((link) => link?.url?.trim() && !isSubtitleLink(link));
    const exactLink = playable.find(({ id }) => id === entry.linkId);
    const measured = isResumableProgress(entry.seconds, entry.duration);
    const link = measured
      ? (exactLink && supportsResume(exactLink) ? exactLink : playable.find(supportsResume)) ?? exactLink ?? playable[0]
      : exactLink ?? playable[0];
    if (!link) return [];
    const position = measured && supportsResume(link) ? entry : { seconds: 0, duration: 0 };
    return [{ ...entry, seconds: position.seconds, duration: position.duration, item, link, links: playable, episode: episode?.info ?? null }];
  });
}

export function resumePosition(seconds: number, duration: number): number | null {
  return isResumableProgress(seconds, duration) ? seconds : null;
}
