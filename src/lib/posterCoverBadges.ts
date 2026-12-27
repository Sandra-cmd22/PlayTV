import type { AudioIdioma } from './catalogMaintenance/audioLink';
import { inferIdiomaFromBibliotecaSelos } from './bibliotecaSelos';
import { videoPlaybackLinks } from './audioVariant';
import type { VideoLink } from '../types/catalog';

export type PosterBadgeTone = 'quality-4k' | 'quality-hd' | 'lang-dub' | 'lang-leg';

export interface PosterCoverBadge {
  label: string;
  tone: PosterBadgeTone;
}

function hasLegendadoSelo(badges: string[] | undefined): boolean {
  return (badges ?? []).some((b) => /^legendado$/i.test(b.trim()));
}

function qualityLabel(badges: string[] | undefined): string | null {
  const up = (badges ?? []).map((b) => b.trim().toUpperCase());
  if (up.includes('4K')) return '4K';
  if (up.some((b) => b === 'HD' || b === 'HDCAM')) return 'HD';
  return null;
}

function resolveLinkIdioma(
  link: VideoLink,
  ctx: { totalVideoLinks: number; anyLinkHasLegendado: boolean },
): AudioIdioma | undefined {
  if (link.idioma === 'pt-BR' || link.idioma === 'en') return link.idioma;
  return inferIdiomaFromBibliotecaSelos(link.badges, ctx);
}

function langBadge(
  link: VideoLink,
  ctx: { totalVideoLinks: number; anyLinkHasLegendado: boolean },
): PosterCoverBadge | null {
  const idioma = resolveLinkIdioma(link, ctx);
  if (idioma === 'pt-BR') return { label: 'DUB', tone: 'lang-dub' };
  if (idioma === 'en') {
    if (hasLegendadoSelo(link.badges)) return { label: 'LEG', tone: 'lang-leg' };
    return null;
  }
  if (hasLegendadoSelo(link.badges)) return { label: 'LEG', tone: 'lang-leg' };
  return null;
}

/** Link “principal” na capa: mais selos de qualidade, senão o primeiro. */
function primaryPlaybackLink(links: VideoLink[]): VideoLink | undefined {
  const video = videoPlaybackLinks(links);
  if (!video.length) return undefined;
  const scored = video.map((l) => {
    const q = qualityLabel(l.badges);
    const score = q === '4K' ? 3 : q === 'HD' ? 2 : 1;
    return { l, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.l;
}

/** Até 2 badges: qualidade (4K/HD) + idioma (DUB/LEG), só com evidência nos selos/idioma. */
export function posterCoverBadges(links: VideoLink[]): PosterCoverBadge[] {
  const link = primaryPlaybackLink(links);
  if (!link) return [];

  const video = videoPlaybackLinks(links);
  const anyLegendado = video.some((l) => hasLegendadoSelo(l.badges));
  const ctx = { totalVideoLinks: video.length, anyLinkHasLegendado: anyLegendado };

  const out: PosterCoverBadge[] = [];
  const q = qualityLabel(link.badges);
  if (q === '4K') out.push({ label: '4K', tone: 'quality-4k' });
  else if (q === 'HD') out.push({ label: 'HD', tone: 'quality-hd' });

  const lang = langBadge(link, ctx);
  if (lang) out.push(lang);

  return out;
}