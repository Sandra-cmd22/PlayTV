import { isSubtitleLink } from '../../lib/subtitles';
import type { Episodio, Serie, VideoLink } from '../../types/catalog';
import type { PlayEpisodeInfo } from './types';

export interface EpisodePlayTarget {
  temporada: number;
  episodio: Episodio;
  info: PlayEpisodeInfo;
  link: VideoLink;
}

/** Episódios com link de vídeo, em ordem S/E. */
export function listPlayableEpisodes(serie: Serie): EpisodePlayTarget[] {
  const out: EpisodePlayTarget[] = [];
  const temps = [...serie.temporadas].sort((a, b) => a.numero - b.numero);
  for (const temp of temps) {
    const eps = [...temp.episodios].sort((a, b) => a.numero - b.numero);
    for (const ep of eps) {
      const link = ep.links.find((l) => l?.url?.trim() && !isSubtitleLink(l));
      if (!link) continue;
      const tituloEp = ep.titulo?.trim();
      out.push({
        temporada: temp.numero,
        episodio: ep,
        info: {
          temporada: temp.numero,
          episodio: ep.numero,
          tituloEpisodio: tituloEp && !/^epis[oó]dio\s*\d+$/i.test(tituloEp) ? tituloEp : undefined,
        },
        link,
      });
    }
  }
  return out;
}

export function episodeMatches(a: PlayEpisodeInfo, b: PlayEpisodeInfo): boolean {
  return a.temporada === b.temporada && a.episodio === b.episodio;
}

export function findEpisodeIndex(
  list: EpisodePlayTarget[],
  current: PlayEpisodeInfo | null | undefined,
): number {
  if (!current) return -1;
  return list.findIndex((t) => episodeMatches(t.info, current));
}

export function nextPlayableEpisode(
  serie: Serie,
  current: PlayEpisodeInfo | null | undefined,
): EpisodePlayTarget | null {
  const list = listPlayableEpisodes(serie);
  const idx = findEpisodeIndex(list, current);
  if (idx < 0 || idx >= list.length - 1) return null;
  return list[idx + 1] ?? null;
}

export function formatEpisodeListLabel(
  target: EpisodePlayTarget,
  tituloEpisodio?: string,
): string {
  const title = tituloEpisodio ?? target.info.tituloEpisodio;
  const head = `S${target.temporada}:E${target.episodio.numero}`;
  return title ? `${head} — ${title}` : head;
}