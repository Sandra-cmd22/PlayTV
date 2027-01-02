import { driveFileUrlInFolder } from './driveFolderEmbed';
import { parseGoogleDriveFileId, parseGoogleDriveResourceKey } from './hosting';
import { buildDriveProxyUrl } from './mediaProxy';
import { resolveGoogleDriveStreamUrl } from './googleDriveResolve';
import { fetchSubdlSubtitleTracks, isSubdlReachable } from '../services/subdl';
import type { AnyTitulo, VideoLink } from '../types/catalog';
import type { PlayEpisodeInfo } from '../tv/play/types';

export interface ResolvedSubtitleTrack {
  id: string;
  label: string;
  lang: string;
  /** Blob ou URL do proxy — uso em &lt;track src&gt; */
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

/** Link cuja URL principal é só legenda (não confundir com vídeo que tem `subtitleUrl`). */
export function isSubtitleLink(link: VideoLink): boolean {
  const url = link.url?.trim() || '';
  if (isSubtitleFileUrl(url)) return true;
  const label = link.label?.trim() || '';
  return Boolean(label && SUBTITLE_LABEL.test(label) && isSubtitleFileUrl(url));
}

/** Converte SRT básico para WebVTT (navegador usa WebVTT). */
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

export interface VttCue {
  start: number;
  end: number;
  text: string;
}

function parseVttTimestamp(raw: string): number | null {
  const t = raw.trim().replace(',', '.');
  const parts = t.split(':').map((p) => p.trim());
  if (parts.length === 3) {
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const [sec, msRaw] = parts[2].split('.');
    const s = Number(sec);
    const ms = Number((msRaw ?? '0').padEnd(3, '0'));
    if ([h, m, s, ms].every((n) => Number.isFinite(n))) return h * 3600 + m * 60 + s + ms / 1000;
  }
  if (parts.length === 2) {
    const m = Number(parts[0]);
    const [sec, msRaw] = parts[1].split('.');
    const s = Number(sec);
    const ms = Number((msRaw ?? '0').padEnd(3, '0'));
    if ([m, s, ms].every((n) => Number.isFinite(n))) return m * 60 + s + ms / 1000;
  }
  return null;
}

export function parseVttCues(raw: string): VttCue[] {
  const vtt = raw.trimStart().startsWith('WEBVTT') ? raw : srtToVtt(raw);
  const normalized = vtt.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n\n+/);
  const out: VttCue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    if (!lines.length || lines[0].trim() === 'WEBVTT') continue;
    let i = 0;
    if (!lines[0].includes('-->')) i = 1;
    const timeLine = lines[i];
    if (!timeLine?.includes('-->')) continue;
    const [a, b] = timeLine.split('-->').map((s) => s.trim());
    const start = parseVttTimestamp(a ?? '');
    const end = parseVttTimestamp(b ?? '');
    if (start == null || end == null) continue;
    const text = lines
      .slice(i + 1)
      .join('\n')
      .trim()
      .replace(/<[^>]+>/g, '');
    if (!text) continue;
    out.push({ start, end, text });
  }
  return out;
}

export function legendaUrlFromTitulo(titulo: AnyTitulo): string | null {
  const rec = titulo as AnyTitulo & { legendaUrl?: string; subtitleUrl?: string };
  const raw = rec.legendaUrl?.trim() || rec.subtitleUrl?.trim() || '';
  return raw || null;
}

export async function fetchSubtitleTextForLegendaUrl(url: string): Promise<string | null> {
  const clean = url.trim();
  if (!clean) return null;
  if (clean.startsWith('/')) {
    const res = await fetch(clean);
    if (res.ok) return res.text();
    return null;
  }
  return fetchSubtitleTextFromUrl(clean);
}

function subtitleLangFromLabel(label: string): string {
  if (/english|\(en\)|\ben\b/i.test(label)) return 'en';
  if (/portugu|pt-br|\bpt\b/i.test(label)) return 'pt';
  return 'pt';
}

/** Rótulo no menu de legendas (mesmo estilo do áudio). */
export function subtitleMenuLabel(label: string, lang: string): string {
  const t = label.trim();
  const low = t.toLowerCase();
  const isCc = /\bcc\b|closed\s*caption/i.test(low);
  if (/portugu|pt-br|\bpt\b/i.test(low)) {
    return isCc ? 'Português (CC)' : 'Português';
  }
  if (/english|\(en\)|\ben\b/i.test(low)) {
    return isCc ? 'English (CC)' : 'English';
  }
  if (t) return t;
  return lang === 'en' ? 'English' : 'Português';
}

async function fetchSubtitleTextFromUrl(url: string): Promise<string | null> {
  const clean = url.trim();
  if (!clean) return null;

  const fileId = parseGoogleDriveFileId(clean);
  const resourceKey = parseGoogleDriveResourceKey(clean);

  if (fileId) {
    const proxy = buildDriveProxyUrl('/api/drive-subtitle', fileId, resourceKey);
    if (proxy) {
      const res = await fetch(proxy, { mode: 'cors' });
      if (res.ok) return res.text();
    }
    try {
      const direct = await resolveGoogleDriveStreamUrl(fileId, resourceKey);
      const res = await fetch(direct);
      if (res.ok) return res.text();
    } catch {
      /* fallback */
    }
    return null;
  }

  if (/^https?:\/\//i.test(clean)) {
    const res = await fetch(clean);
    if (res.ok) return res.text();
  }
  return null;
}

function toVttBlobUrl(raw: string): string {
  const text = raw.trimStart().startsWith('WEBVTT') ? raw : srtToVtt(raw);
  const blob = new Blob([text], { type: 'text/vtt' });
  return URL.createObjectURL(blob);
}

/** Legendas do link ativo, outros links do episódio/título e campos do catálogo. */
export function collectSubtitleSources(
  titulo: AnyTitulo,
  videoLink: VideoLink,
  episodioLinks: VideoLink[] = [],
): { url: string; label: string }[] {
  const out: { url: string; label: string }[] = [];
  const seen = new Set<string>();

  const videoFileId = parseGoogleDriveFileId(videoLink.url?.trim() || '');

  const push = (url: string, label: string) => {
    const u = url.trim();
    if (!u || seen.has(u)) return;
    if (isSubtitleFileUrl(u)) {
      seen.add(u);
      out.push({ url: u, label: label.trim() || 'Legenda' });
      return;
    }
    const driveId = parseGoogleDriveFileId(u);
    if (!driveId) return;
    if (videoFileId && driveId === videoFileId) return;
    const lbl = label.trim() || 'Legenda';
    if (!SUBTITLE_LABEL.test(lbl) && !isSubtitleFileUrl(u)) return;
    seen.add(u);
    out.push({ url: u, label: lbl });
  };

  if (videoLink.subtitleUrl) {
    push(videoLink.subtitleUrl, 'Legenda');
  }

  for (const l of episodioLinks) {
    if (l.subtitleUrl) push(l.subtitleUrl, l.label || 'Legenda');
    if (isSubtitleLink(l)) push(l.subtitleUrl || l.url, l.label || 'Legenda');
  }

  const all = [...(titulo.links || []), ...episodioLinks];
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

interface LegendaDriveSpec {
  folderId?: string;
  fileName?: string;
}

function legendaDriveFromTitulo(titulo: AnyTitulo): LegendaDriveSpec | null {
  const rec = titulo as AnyTitulo & {
    legendaDrive?: LegendaDriveSpec;
    legendaArquivo?: string;
    legendaPastaId?: string;
  };
  if (rec.legendaDrive?.folderId && rec.legendaDrive?.fileName) {
    return rec.legendaDrive;
  }
  if (rec.legendaPastaId && rec.legendaArquivo) {
    return { folderId: rec.legendaPastaId, fileName: rec.legendaArquivo };
  }
  return null;
}

async function extraSubtitleSourcesFromDrive(
  titulo: AnyTitulo,
): Promise<{ url: string; label: string }[]> {
  const spec = legendaDriveFromTitulo(titulo);
  if (!spec?.folderId || !spec.fileName) return [];
  const url = await driveFileUrlInFolder(spec.folderId, spec.fileName);
  if (!url) return [];
  return [{ url, label: 'Português (BR)' }];
}

export async function resolveSubtitleTracks(
  titulo: AnyTitulo,
  videoLink: VideoLink,
  episodioLinks: VideoLink[] = [],
  episode?: PlayEpisodeInfo | null,
): Promise<ResolvedSubtitleTrack[]> {
  const mergedSources: { url: string; label: string }[] = [];
  const seenSourceUrl = new Set<string>();
  const addSource = (item: { url: string; label: string }) => {
    const u = item.url.trim();
    if (!u || seenSourceUrl.has(u)) return;
    seenSourceUrl.add(u);
    mergedSources.push(item);
  };
  for (const s of await extraSubtitleSourcesFromDrive(titulo)) addSource(s);
  for (const s of collectSubtitleSources(titulo, videoLink, episodioLinks)) addSource(s);

  const tracks: ResolvedSubtitleTrack[] = [];
  const seenIds = new Set<string>();

  const pushTrack = (tr: ResolvedSubtitleTrack) => {
    if (seenIds.has(tr.id)) return;
    seenIds.add(tr.id);
    tracks.push(tr);
  };

  for (const { url, label } of mergedSources) {
    try {
      const text = await fetchSubtitleTextFromUrl(url);
      if (!text?.trim()) continue;
      const vttUrl = toVttBlobUrl(text);
      pushTrack({
        id: vttUrl,
        label,
        lang: subtitleLangFromLabel(label),
        vttUrl,
      });
    } catch {
      /* próxima legenda */
    }
  }

  if (titulo.tmdbId && isSubdlReachable()) {
    try {
      const { tracks: subdl } = await fetchSubdlSubtitleTracks(titulo, episode, {
        max: 2,
        portugueseBrOnly: true,
      });
      for (const tr of subdl) {
        pushTrack({
          id: tr.id,
          label: tr.label,
          lang: tr.lang,
          vttUrl: tr.vttUrl,
        });
      }
    } catch {
      /* SubDL opcional */
    }
  }

  return tracks;
}

/** Busca legendas SubDL (usa cache após primeira vez). */
export async function loadSubdlTracksForPlayback(
  titulo: AnyTitulo,
  episode?: PlayEpisodeInfo | null,
): Promise<{ tracks: ResolvedSubtitleTrack[]; error?: string }> {
  const result = await fetchSubdlSubtitleTracks(titulo, episode, {
    portugueseBrOnly: true,
    max: 3,
  });
  const messages: Record<string, string> = {
    not_configured:
      result.detail ||
      'SubDL indisponível. Coloque SUBDL_API_KEY no .env e reinicie o npm run dev; no site, use wrangler secret put SUBDL_API_KEY.',
    no_tmdb: 'Sem TMDB — não dá para buscar no SubDL.',
    search_failed: result.detail || 'Falha ao consultar SubDL.',
      search_empty: result.detail || 'Nenhuma legenda em português (BR) no SubDL para este TMDB.',
    download_failed: result.detail || 'Download da legenda falhou.',
  };

  const tracks = result.tracks.map((tr) => ({
    id: tr.id,
    label: tr.label,
    lang: tr.lang,
    vttUrl: tr.vttUrl,
  }));

  if (!tracks.length) {
    return {
      tracks: [],
      error: result.error ? messages[result.error] || 'Erro SubDL.' : messages.search_empty,
    };
  }

  if (result.detail) {
    return { tracks, error: result.detail };
  }

  return { tracks };
}