import {
  audioMenuLabelFromIdioma,
  inferAudioIdiomaFromLink,
  isGenericPlaybackLabel,
  type AudioIdioma,
} from './catalogMaintenance/audioLink';
import { parseGoogleDriveFileId } from './hosting';
import { isSubtitleLink } from './subtitles';
import type { VideoLink } from '../types/catalog';

export type AudioVariantKind = 'dub' | 'original' | 'other';

/** Links de vídeo do episódio/filme (exclui legendas). */
export function videoPlaybackLinks(links: VideoLink[]): VideoLink[] {
  const seen = new Set<string>();
  const out: VideoLink[] = [];
  for (const l of links) {
    const u = l?.url?.trim();
    if (!u || isSubtitleLink(l) || seen.has(u)) continue;
    seen.add(u);
    out.push(l);
  }
  return out;
}

export function isGenericAudioLabel(label: string | undefined): boolean {
  return isGenericPlaybackLabel(label);
}

function linkAudioIdioma(link: VideoLink): AudioIdioma | undefined {
  const fromField = link.idioma;
  if (fromField === 'pt-BR' || fromField === 'en' || fromField === 'unknown') {
    return fromField === 'unknown' ? 'unknown' : fromField;
  }
  return inferAudioIdiomaFromLink(link.label, link.badges, link.url);
}

function kindMenuShort(idioma: AudioIdioma | undefined): string | null {
  if (idioma === 'pt-BR') return 'Português';
  if (idioma === 'en') return 'Inglês';
  if (idioma === 'unknown') return 'Áudio não identificado';
  return null;
}

function fallbackSingleLabel(link: VideoLink): string | null {
  const lbl = link.label?.trim();
  if (lbl && !isGenericPlaybackLabel(lbl)) return lbl;
  return null;
}

export function audioMenuLabelsForPlayback(links: VideoLink[]): string[] {
  const n = links.length;
  if (n === 0) return [];

  if (n === 1) {
    const short = kindMenuShort(linkAudioIdioma(links[0]));
    if (short) return [short];
    const fb = fallbackSingleLabel(links[0]);
    return [fb ?? audioMenuLabelFromIdioma('unknown')];
  }

  const idiomas = links.map((l) => linkAudioIdioma(l));
  if (n === 2 && idiomas.includes('pt-BR') && idiomas.includes('en')) {
    return links.map((l) => kindMenuShort(linkAudioIdioma(l)) ?? audioMenuLabelFromIdioma('unknown'));
  }

  return links.map((l, i) => {
    const s = kindMenuShort(linkAudioIdioma(l));
    return s && s !== 'Áudio não identificado' ? s : `Opção ${i + 1}`;
  });
}

export function samePlaybackLink(a: VideoLink, b: VideoLink): boolean {
  const au = a.url?.trim();
  const bu = b.url?.trim();

  if (au && bu) {
    if (au === bu) return true;
    const af = a.driveRef?.fileId?.trim() || parseGoogleDriveFileId(au);
    const bf = b.driveRef?.fileId?.trim() || parseGoogleDriveFileId(bu);
    if (af && bf) return af === bf;
    return false;
  }

  if (a.id && b.id && a.id === b.id) return true;
  if (au && bu) return au === bu;
  return false;
}

/** @deprecated use inferência via idioma no link */
export function classifyAudioVariant(link: VideoLink): AudioVariantKind {
  const id = linkAudioIdioma(link);
  if (id === 'pt-BR') return 'dub';
  if (id === 'en') return 'original';
  return 'other';
}