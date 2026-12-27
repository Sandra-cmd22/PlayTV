import type { AudioIdioma } from './catalogMaintenance/audioLink';
import type { VideoLink } from '../types/catalog';

export function selosFromRawLink(raw: Record<string, unknown>): string[] {
  const src = raw.selos ?? raw.badges ?? raw.selo;
  if (!Array.isArray(src)) return [];
  return src.map((s) => String(s).trim()).filter(Boolean);
}

function hasLegendadoSelo(badges: string[] | undefined): boolean {
  return (badges ?? []).some((b) => /^legendado$/i.test(b.trim()));
}

/**
 * Regra Biblioteca: selo Legendado → áudio original/inglês + legendas.
 * Com 2+ links e só um Legendado, o outro costuma ser dublado (PT).
 */
export function inferIdiomaFromBibliotecaSelos(
  badges: string[] | undefined,
  ctx: { totalVideoLinks: number; anyLinkHasLegendado: boolean },
): AudioIdioma | undefined {
  if (hasLegendadoSelo(badges)) return 'en';
  if (ctx.totalVideoLinks > 1 && ctx.anyLinkHasLegendado && !hasLegendadoSelo(badges)) {
    return 'pt-BR';
  }
  if ((badges ?? []).some((b) => /dublad/i.test(b))) return 'pt-BR';
  return undefined;
}

export function enrichVideoLinksBiblioteca(links: VideoLink[]): VideoLink[] {
  const video = links.filter((l) => l.url?.trim());
  const anyLegendado = video.some((l) => hasLegendadoSelo(l.badges));
  const ctx = { totalVideoLinks: video.length, anyLinkHasLegendado: anyLegendado };

  return links.map((l) => {
    if (!l.url?.trim()) return l;
    if (l.idioma === 'pt-BR' || l.idioma === 'en') return l;
    const fromSelos = inferIdiomaFromBibliotecaSelos(l.badges, ctx);
    if (!fromSelos) return l;
    return { ...l, idioma: fromSelos };
  });
}

/** Texto curto na capa — vazio se não houver evidência. */
export function posterAudioBadgeLabel(links: VideoLink[]): string | null {
  const video = links.filter((l) => l.url?.trim());
  if (!video.length) return null;

  const labels = new Set<string>();
  const anyLegendado = video.some((l) => hasLegendadoSelo(l.badges));
  const ctx = { totalVideoLinks: video.length, anyLinkHasLegendado: anyLegendado };

  for (const l of video) {
    const id =
      l.idioma === 'pt-BR'
        ? 'PT'
        : l.idioma === 'en'
          ? hasLegendadoSelo(l.badges)
            ? 'LEG'
            : 'EN'
          : null;
    if (id) {
      labels.add(id);
      continue;
    }
    const inf = inferIdiomaFromBibliotecaSelos(l.badges, ctx);
    if (inf === 'pt-BR') labels.add('PT');
    if (inf === 'en') labels.add(hasLegendadoSelo(l.badges) ? 'LEG' : 'EN');
  }

  if (labels.size === 1) return [...labels][0];
  if (labels.size === 2 && labels.has('PT') && (labels.has('EN') || labels.has('LEG'))) {
    return 'PT+EN';
  }
  if (labels.size > 0) return [...labels].slice(0, 2).join('/');
  return null;
}