import { formatVideoQualityLabel } from '../../lib/streamTechIndicator';
import type { VideoLink } from '../../types/catalog';
import { samePlaybackLink } from '../../lib/audioVariant';

const RANK: Record<string, number> = {
  '4K': 40,
  '1440p': 30,
  '1080p': 20,
  '720p': 10,
  '480p': 5,
};

export interface PlaybackQualityMenuOption {
  id: string;
  label: string;
  selected: boolean;
  selectable: boolean;
}

/** Infere 4K / 1080p / 720p a partir de selos, rótulo ou URL do catálogo. */
export function inferQualityLabelFromLink(link: VideoLink): string | null {
  const parts = [
    link.label ?? '',
    ...(link.badges ?? []),
    link.driveRef?.nomeArquivo ?? '',
    link.url,
  ]
    .join(' ')
    .toLowerCase();

  if (/\b4k\b|2160|uhd\b/.test(parts)) return '4K';
  if (/1080|full\s*hd|\bfhd\b/.test(parts)) return '1080p';
  if (/\b720\b|\bhd\b/.test(parts) && !/1080|4k|2160/.test(parts)) return '720p';
  if (/\b480\b/.test(parts)) return '480p';
  return null;
}

function linkId(link: VideoLink): string {
  return link.id || link.url;
}

/**
 * Opções de resolução no menu ⚙️.
 * Só permite troca quando o catálogo tem vários arquivos com qualidades distintas identificáveis.
 */
export function buildPlaybackQualityMenuOptions(
  links: VideoLink[],
  currentLink: VideoLink,
  detectedFromVideo: string | null,
): PlaybackQualityMenuOption[] {
  const withQ = links
    .map((link) => ({ link, q: inferQualityLabelFromLink(link) }))
    .filter((x): x is { link: VideoLink; q: string } => Boolean(x.q));

  const byQuality = new Map<string, VideoLink>();
  for (const { link, q } of withQ) {
    if (!byQuality.has(q)) byQuality.set(q, link);
  }

  if (byQuality.size >= 2) {
    const sorted = [...byQuality.entries()].sort(
      (a, b) => (RANK[b[0]] ?? 0) - (RANK[a[0]] ?? 0),
    );
    const bestQ = sorted[0]?.[0];
    return sorted.map(([q, lnk]) => ({
      id: linkId(lnk),
      label: q === bestQ ? `${q} · Melhor` : q,
      selected: samePlaybackLink(lnk, currentLink),
      selectable: true,
    }));
  }

  const detected =
    detectedFromVideo && detectedFromVideo !== 'Desconhecida'
      ? detectedFromVideo
      : withQ.find((x) => samePlaybackLink(x.link, currentLink))?.q ?? null;

  const label = detected ?? (links.length ? 'Detectando…' : 'Desconhecida');
  const bestSuffix =
    label === '4K' || (byQuality.size === 1 && [...byQuality.keys()][0] === '4K')
      ? ' · Melhor'
      : '';

  return [
    {
      id: linkId(currentLink),
      label: `${label}${bestSuffix}`.trim(),
      selected: true,
      selectable: false,
    },
  ];
}

export function detectedQualityLabel(
  height: number | null,
  width: number | null,
): string | null {
  const l = formatVideoQualityLabel(height, width);
  return l === 'Desconhecida' ? null : l;
}