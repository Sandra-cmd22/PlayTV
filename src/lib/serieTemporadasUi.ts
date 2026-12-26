import { isSerieParaUi } from './mediaKind';
import { parseTemporadasFromRaw } from './playLinks';
import type { AnyTitulo, CatalogoCompleto, Episodio, Serie, Temporada, VideoLink } from '../types/catalog';
import { fetchTmdbSeasonEpisodes, tmdbConfigured } from '../services/tmdb';

function serieLinks(serie: Serie): VideoLink[] {
  return (serie.links || []).filter((l) => l?.url?.trim());
}

function linksLookLikeMirrors(links: VideoLink[]): boolean {
  if (links.length <= 1) return false;
  return links.every((l) => /opção|opcao|mirror|fonte/i.test(l.label || ''));
}

export function linkForSeasonEpisode(
  links: VideoLink[],
  season: number,
  episode: number,
): VideoLink[] {
  if (!links.length) return [];
  for (const link of links) {
    const lbl = `${link.label || ''} ${link.url}`;
    if (new RegExp(`T${season}E${episode}\\b`, 'i').test(lbl)) return [link];
    if (new RegExp(`S${season}E${episode}\\b`, 'i').test(lbl)) return [link];
  }
  if (season === 1) {
    for (const link of links) {
      const lbl = link.label || '';
      if (new RegExp(`\\bE${episode}\\b`, 'i').test(lbl)) return [link];
      if (new RegExp(`ep[.\\s]*0*${episode}\\b`, 'i').test(lbl)) return [link];
    }
  }
  if (links.length === 1) return [links[0]];
  if (links.length >= episode && !linksLookLikeMirrors(links)) {
    return [links[episode - 1]];
  }
  return [links[0]];
}

function episodiosFromLinkLabels(links: VideoLink[]): Episodio[] {
  const eps: Episodio[] = [];
  for (const link of links) {
    const lbl = link.label || '';
    const m =
      lbl.match(/T(\d+)E(\d+)/i) ||
      lbl.match(/S(\d+)E(\d+)/i) ||
      lbl.match(/\bE(\d+)\b/i) ||
      lbl.match(/ep[.\s]*(\d+)/i);
    if (!m) continue;
    const num = Number(m[m.length - 1]);
    if (!Number.isFinite(num) || num <= 0) continue;
    eps.push({ numero: num, links: [link], titulo: lbl });
  }
  if (!eps.length) return [];
  eps.sort((a, b) => a.numero - b.numero);
  return eps;
}

/** Fallback quando o acervo só tem `links` na série (sem `temporadas`). */
export function temporadasFallbackFromLinks(serie: Serie): Temporada[] {
  const links = serieLinks(serie);
  if (!links.length) return [];

  const fromLabels = episodiosFromLinkLabels(links);
  if (fromLabels.length) {
    return [{ numero: 1, episodios: fromLabels }];
  }

  if (linksLookLikeMirrors(links)) {
    return [];
  }

  if (links.length > 1) {
    return [
      {
        numero: 1,
        episodios: links.map((link, i) => ({
          numero: i + 1,
          titulo: link.label?.replace(/^assistir\s*·?\s*/i, '').trim() || undefined,
          links: [link],
        })),
      },
    ];
  }

  return [];
}

export function temporadasEstruturadas(t: AnyTitulo, catalog?: CatalogoCompleto | null): Temporada[] {
  if (!isSerieParaUi(t, catalog)) return [];
  const serie = t as Serie;
  const fromStruct = (serie.temporadas ?? []).filter((temp) => (temp.episodios?.length ?? 0) > 0);
  if (fromStruct.length > 0) return fromStruct;

  const rebuilt = parseTemporadasFromRaw(t as unknown as Record<string, unknown>);
  if (rebuilt.length > 0) return rebuilt;

  return temporadasFallbackFromLinks(serie);
}

const TMDB_SEASON_DELAY_MS = 120;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

/** Monta temporadas/episódios pelo TMDB + links da série (Importador sem `temporadas`). */
export async function temporadasFromTmdbAndLinks(serie: Serie): Promise<Temporada[]> {
  if (!serie.tmdbId || !tmdbConfigured()) return [];

  const links = serieLinks(serie);
  const out: Temporada[] = [];

  for (let season = 1; season <= 30; season++) {
    let eps;
    try {
      eps = await fetchTmdbSeasonEpisodes(serie.tmdbId, season);
    } catch {
      break;
    }
    if (!eps.length) break;

    out.push({
      numero: season,
      episodios: eps.map((e) => ({
        numero: e.numero,
        titulo: e.titulo,
        duracaoMin: e.duracaoMin,
        capa: e.stillUrl,
        links: linkForSeasonEpisode(links, season, e.numero),
      })),
    });

    if (season < 30) await sleep(TMDB_SEASON_DELAY_MS);
  }

  return out.filter((t) => t.episodios.length > 0);
}

export function serieDeveMostrarEpisodios(t: AnyTitulo, catalog?: CatalogoCompleto | null): boolean {
  if (!isSerieParaUi(t, catalog)) return false;
  return playLinksForSerieTitulo(t as Serie).length > 0;
}

function playLinksForSerieTitulo(serie: Serie): VideoLink[] {
  const out: VideoLink[] = [];
  for (const l of serie.links || []) {
    if (l?.url?.trim()) out.push(l);
  }
  for (const temp of serie.temporadas || []) {
    for (const ep of temp.episodios || []) {
      for (const l of ep.links || []) {
        if (l?.url?.trim()) out.push(l);
      }
    }
  }
  return out;
}