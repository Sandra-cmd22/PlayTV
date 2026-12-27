import { parseGoogleDriveFileId, parseGoogleDriveResourceKey } from './hosting';
import { driveProxiedMediaUrl, resolveGoogleDriveStreamUrl } from './googleDriveResolve';
import type { AnyTitulo, VideoLink } from '../types/catalog';

export interface ResolvedSubtitleTrack {
  key: string;
  label: string;
  lang: string;
  /** URL utilizável em &lt;track src&gt; (mesma origem ou VTT remoto). */
  vttUrl: string;
}

const SUBTITLE_EXT = /\.(srt|vtt|ass|ssa|sub)(\?|#|$)/i;
const SUBTITLE_LABEL = /legenda|subtitle|caption|\bcc\b|closed.?caption/i;

export function isSubtitleFileUrl(url: string): boolean {
  const u = url.trim();
  if (!u) return false;
  if (SUBTITLE_EXT.test(u)) return true;
  try {
    const path = new URL(u).pathname.toLowerCase();
    return SUBTITLE_EXT.test(path);
  } catch {
    return false;
  }
}

export function isSubtitleLink(link: VideoLink): boolean {
  if (link.subtitleUrl?.trim()) return true;
  const url = link.url?.trim() || '';
  if (isSubtitleFileUrl(url)) return true;
  const label = link.label?.trim() || '';
  return Boolean(label && SUBTITLE_LABEL.test(label) && isSubtitleFileUrl(url));
}

/** Converte SRT básico para WebVTT (navegador não lê SRT nativamente). */
export function srtToVtt(srt: string): string {
  const normalized = srt.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n\n+/);
  const cues: string[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    if (lines.length < 2) continue;
    let idx = 0;
    if (/^\d+$/.test(lines[0].trim())) idx = 1;
    const timeLine = lines[idx];
    if (!timeLine?.includes('-->')) continue;
    const time = timeLine.replace(/,/g, '.');
    const text = lines.slice(idx + 1).join('\n');
    cues.push(`${time}\n${text}`);
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

export function driveSubtitleProxyUrl(fileId: string, driveResourceKey?: string): string | null {
  const id = fileId.trim();
  if (!id) return null;
  const media = driveProxiedMediaUrl(id, driveResourceKey);
  if (!media) return null;
  return media.replace('/api/drive-media?', '/api/drive-subtitle?');
}

export function subtitleUrlForPlayback(url: string): string | null {
  const clean = url.trim();
  if (!clean) return null;
  const fileId = parseGoogleDriveFileId(clean);
  if (fileId) {
    const proxied = driveSubtitleProxyUrl(fileId, parseGoogleDriveResourceKey(clean));
    if (proxied) return proxied;
  }
  if (clean.toLowerCase().includes('.vtt')) return clean;
  return null;
}

/** Legendas associadas ao vídeo (outros links do título + subtitleUrl do link ativo). */
export function collectSubtitleSources(titulo: AnyTitulo, videoLink: VideoLink): { url: string; label: string }[] {
  const out: { url: string; label: string }[] = [];
  const seen = new Set<string>();

  const push = (url: string, label: string) => {
    const u = url.trim();
    if (!u || seen.has(u)) return;
    if (!isSubtitleFileUrl(u) && !parseGoogleDriveFileId(u)) return;
    seen.add(u);
    out.push({ url: u, label: label.trim() || 'Legenda' });
  };

  if (videoLink.subtitleUrl) {
    push(videoLink.subtitleUrl, 'Legenda');
  }

  const all = titulo.links || [];
  for (const l of all) {
    if (l.id === videoLink.id) continue;
    if (isSubtitleLink(l)) {
      push(l.subtitleUrl || l.url, l.label || 'Legenda');
    }
  }

  const rec = titulo as AnyTitulo & Record<string, unknown>;
  const extras = [rec.legendaUrl, rec.subtitleUrl, rec.legenda];
  for (const raw of extras) {
    if (typeof raw === 'string') push(raw, 'Legenda');
  }
  const legendas = rec.legendas;
  if (Array.isArray(legendas)) {
    legendas.forEach((item, i) => {
      if (typeof item === 'string') push(item, `Legenda ${i + 1}`);
      else if (item && typeof item === 'object') {
        const o = item as Record<string, unknown>;
        const u = String(o.url || o.link || '').trim();
        if (u) push(u, String(o.label || o.lang || `Legenda ${i + 1}`));
      }
    });
  }

  return out;
}

export async function resolveSubtitleTracks(
  titulo: AnyTitulo,
  videoLink: VideoLink,
): Promise<ResolvedSubtitleTrack[]> {
  const sources = collectSubtitleSources(titulo, videoLink);
  const tracks: ResolvedSubtitleTrack[] = [];

  for (const { url, label } of sources) {
    const proxy = subtitleUrlForPlayback(url);
    if (proxy) {
      tracks.push({
        key: proxy,
        label,
        lang: /en|eng/i.test(label) ? 'en' : 'pt',
        vttUrl: proxy,
      });
      continue;
    }

    const fileId = parseGoogleDriveFileId(url);
    if (!fileId) continue;

    try {
      const downloadUrl = await resolveGoogleDriveStreamUrl(
        fileId,
        parseGoogleDriveResourceKey(url),
      );
      const res = await fetch(downloadUrl);
      if (!res.ok) continue;
      const text = await res.text();
      const vtt = text.trimStart().startsWith('WEBVTT') ? text : srtToVtt(text);
      const blob = new Blob([vtt], { type: 'text/vtt' });
      const blobUrl = URL.createObjectURL(blob);
      tracks.push({
        key: blobUrl,
        label,
        lang: /en|eng/i.test(label) ? 'en' : 'pt',
        vttUrl: blobUrl,
      });
    } catch {
      /* próximo */
    }
  }

  return tracks;
}