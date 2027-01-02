import { mediaProxyBaseUrl } from '../lib/mediaProxy';
import { srtToVtt } from '../lib/subtitles';
import {
  readSubtitleCache,
  subtitleCacheKey,
  writeSubtitleCache,
} from '../lib/subtitleCache';
import type { AnyTitulo } from '../types/catalog';
import type { PlayEpisodeInfo } from '../tv/play/types';

export interface SubdlContext {
  tmdbId: number;
  type: 'movie' | 'tv';
  season?: number;
  episode?: number;
}

interface SubdlUnpackFile {
  file_n_id?: string;
  name?: string;
  language?: string;
  lang?: string;
  url?: string;
}

interface SubdlSubtitleRow {
  n_id?: string;
  language?: string;
  lang?: string;
  release_name?: string;
  name?: string;
  unpack_files?: SubdlUnpackFile[];
}

interface SubdlSearchResponse {
  status?: boolean;
  subtitles?: SubdlSubtitleRow[];
  error?: string;
}

/** Códigos SubDL na API `languages=` (prioridade PT-BR). */
const SUBDL_API_LANGUAGES_PT_BR = 'PB,BR_PT,PT,POR';

const PT_LANG = new Set(['BR_PT', 'PT', 'PB', 'POR', 'PT-BR', 'BRAZILLIAN PORTUGUESE', 'BRAZILIAN']);

/** Dev: proxy local do Vite (/api/subdl). Produção: Worker com SUBDL_API_KEY. */
export function subdlApiBase(): string {
  if (import.meta.env.DEV) return '/api/subdl';
  const proxy = mediaProxyBaseUrl();
  if (proxy) return `${proxy}/api/subdl`;
  return '';
}

export function isSubdlReachable(): boolean {
  return Boolean(subdlApiBase());
}

function buildSubdlUrl(path: string, params: Record<string, string>): string | null {
  const base = subdlApiBase();
  if (!base) return null;
  const qs = new URLSearchParams(params);
  return `${base}${path}?${qs.toString()}`;
}

export function subdlContextFromTitulo(
  titulo: AnyTitulo,
  episode?: PlayEpisodeInfo | null,
): SubdlContext | null {
  const tmdbId = titulo.tmdbId;
  if (!tmdbId) return null;
  const type = titulo.tipo === 'series' ? 'tv' : 'movie';
  if (type === 'tv' && episode) {
    return {
      tmdbId,
      type,
      season: episode.temporada,
      episode: episode.episodio,
    };
  }
  if (type === 'movie') {
    return { tmdbId, type };
  }
  if (type === 'tv') {
    return { tmdbId, type, season: 1, episode: 1 };
  }
  return null;
}

function langCodeOf(row: SubdlSubtitleRow, file: SubdlUnpackFile): string {
  return (file.language || row.language || row.lang || '').toUpperCase();
}

function isPortugueseBrCode(code: string): boolean {
  const c = code.toUpperCase();
  if (PT_LANG.has(c)) return true;
  if (/\bPB\b/.test(c) || c.includes('BR_PT') || c.includes('PT-BR')) return true;
  if (c.includes('PORTUG') && c.includes('BRAZIL')) return true;
  if (c === 'PT' || c === 'POR' || c.includes('PT')) return true;
  return false;
}

function collectUnpackFiles(
  rows: SubdlSubtitleRow[],
  options: { max: number; portugueseBrOnly?: boolean },
): { file: SubdlUnpackFile; row: SubdlSubtitleRow; code: string }[] {
  const items: { file: SubdlUnpackFile; row: SubdlSubtitleRow; code: string; pr: number }[] = [];

  for (const row of rows) {
    for (const file of row.unpack_files || []) {
      if (!file.url?.trim()) continue;
      const code = langCodeOf(row, file);
      const pr = isPortugueseBrCode(code) ? 0 : 9;
      items.push({ file, row, code, pr });
    }
  }

  items.sort((a, b) => a.pr - b.pr || a.code.localeCompare(b.code));

  const out: { file: SubdlUnpackFile; row: SubdlSubtitleRow; code: string }[] = [];
  const seen = new Set<string>();

  const push = (item: (typeof items)[0]) => {
    const id = item.file.file_n_id || item.file.url || '';
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push({ file: item.file, row: item.row, code: item.code });
  };

  const ptOnly = options.portugueseBrOnly !== false;
  for (const item of items) {
    if (ptOnly && !isPortugueseBrCode(item.code)) continue;
    push(item);
    if (out.length >= options.max) break;
  }

  return out;
}

export type SubdlFetchError =
  | 'not_configured'
  | 'no_tmdb'
  | 'search_failed'
  | 'search_empty'
  | 'download_failed';

export interface SubdlFetchResult {
  tracks: SubdlResolvedTrack[];
  error?: SubdlFetchError;
  detail?: string;
}

async function subdlSearch(
  ctx: SubdlContext,
  options?: { portugueseBrOnly?: boolean },
): Promise<{ rows: SubdlSubtitleRow[]; error?: string }> {
  const ptOnly = options?.portugueseBrOnly !== false;
  const url = buildSubdlUrl('/search', {
    tmdb_id: String(ctx.tmdbId),
    type: ctx.type,
    unpack: '1',
    ...(ptOnly ? { languages: SUBDL_API_LANGUAGES_PT_BR } : {}),
    ...(ctx.season ? { season: String(ctx.season) } : {}),
    ...(ctx.episode ? { episode: String(ctx.episode) } : {}),
  });
  if (!url) return { rows: [], error: 'not_configured' };
  const res = await fetch(url, { cache: 'no-store' });
  if (res.status === 503) {
    return { rows: [], error: 'Proxy sem SubDL (configure SUBDL_API_KEY no Worker ou use dev local).' };
  }
  if (!res.ok) {
    return { rows: [], error: `HTTP ${res.status}` };
  }
  let data: SubdlSearchResponse;
  try {
    data = (await res.json()) as SubdlSearchResponse;
  } catch {
    return {
      rows: [],
      error: 'Resposta inválida do proxy SubDL (reinicie o npm run dev ou configure o Worker).',
    };
  }
  if (!data.status) {
    return { rows: [], error: data.error || 'status_false' };
  }
  return { rows: data.subtitles ?? [] };
}

/** Caminho enviado ao proxy (`/subtitle/…`, sem query `api_key`). */
export function subdlDownloadPathForProxy(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const pathOnly = trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? (() => {
        try {
          return new URL(trimmed).pathname;
        } catch {
          return null;
        }
      })()
    : trimmed.split('?')[0];
  if (!pathOnly?.startsWith('/subtitle/')) return null;
  return pathOnly;
}

type SubdlDownloadResult =
  | { kind: 'ok'; text: string }
  | { kind: 'fail'; status: number; upstreamCode?: string };

async function subdlDownloadUnpack(relativeUrl: string): Promise<SubdlDownloadResult> {
  const path = subdlDownloadPathForProxy(relativeUrl);
  if (!path) return { kind: 'fail', status: 0 };
  const url = buildSubdlUrl('/download', { path });
  if (!url) return { kind: 'fail', status: 0 };
  const res = await fetch(url, { cache: 'no-store' });
  const text = await res.text();
  if (!res.ok) {
    let upstreamCode: string | undefined;
    try {
      const parsed = JSON.parse(text) as { error?: string; upstream?: string };
      upstreamCode = parsed.upstream || parsed.error;
    } catch {
      /* ignore */
    }
    return { kind: 'fail', status: res.status, upstreamCode };
  }
  if (!text?.trim()) return { kind: 'fail', status: 0 };
  if (text.trimStart().startsWith('{') && text.includes('error')) {
    return { kind: 'fail', status: 0, upstreamCode: 'invalid_body' };
  }
  return { kind: 'ok', text };
}

function subdlDownloadErrorDetail(status: number, upstreamCode?: string, partial = false): string {
  if (status === 429 || upstreamCode === 'api_download_limit_exceeded') {
    return partial
      ? 'Limite diário do SubDL atingido — só parte das legendas foi baixada. Tente amanhã.'
      : 'Limite diário de downloads do SubDL atingido (plano gratuito). Tente amanhã ou use legenda do Drive, se houver.';
  }
  if (status === 401 || status === 403) {
    return 'SubDL recusou o download (chave API inválida ou sem permissão).';
  }
  return 'Legendas listadas, mas o download falhou (proxy ou SubDL).';
}

function toVttBlobUrl(raw: string): string {
  const text = raw.trimStart().startsWith('WEBVTT') ? raw : srtToVtt(raw);
  const blob = new Blob([text], { type: 'text/vtt' });
  return URL.createObjectURL(blob);
}

export interface SubdlResolvedTrack {
  id: string;
  label: string;
  lang: string;
  vttUrl: string;
  cacheKey: string;
}

function trackLabel(code: string, fileName?: string): string {
  if (isPortugueseBrCode(code)) return 'Português (SubDL)';
  const short = code.slice(0, 8) || 'SubDL';
  return fileName ? `${short} — ${fileName.slice(0, 24)}` : `Legenda ${short}`;
}

/** Busca legendas SubDL (cache local). Por padrão só português (BR) na API e no filtro local. */
export async function fetchSubdlSubtitleTracks(
  titulo: AnyTitulo,
  episode?: PlayEpisodeInfo | null,
  options?: { portugueseBrOnly?: boolean; max?: number },
): Promise<SubdlFetchResult> {
  const ctx = subdlContextFromTitulo(titulo, episode);
  if (!ctx) return { tracks: [], error: 'no_tmdb' };
  if (!subdlApiBase()) {
    return {
      tracks: [],
      error: 'not_configured',
      detail: import.meta.env.DEV
        ? 'SubDL indisponível em dev (coloque SUBDL_API_KEY no .env e reinicie npm run dev).'
        : 'SubDL indisponível (defina VITE_MEDIA_PROXY_URL no build e SUBDL_API_KEY no Worker).',
    };
  }

  const ptOnly = options?.portugueseBrOnly !== false;
  const max = options?.max ?? (ptOnly ? 8 : 12);
  const { rows, error: searchErr } = await subdlSearch(ctx, { portugueseBrOnly: ptOnly });
  if (searchErr) {
    return { tracks: [], error: 'search_failed', detail: searchErr };
  }
  if (!rows.length) {
    return {
      tracks: [],
      error: 'search_empty',
      detail: ptOnly
        ? 'SubDL não devolveu legendas em português (BR) para este TMDB.'
        : 'SubDL não devolveu legendas para este TMDB.',
    };
  }

  const picked = collectUnpackFiles(rows, {
    max,
    portugueseBrOnly: ptOnly,
  });
  const tracks: SubdlResolvedTrack[] = [];
  let downloadFails = 0;
  let lastFailStatus = 0;
  let lastUpstreamCode: string | undefined;
  let stopDownloads = false;

  for (const { file, row, code } of picked) {
    if (stopDownloads) break;
    const rel = file.url?.trim();
    if (!rel) {
      downloadFails += 1;
      continue;
    }
    const lang = isPortugueseBrCode(code) ? 'pt' : code.toLowerCase().slice(0, 5);
    const source = file.file_n_id || rel;
    const cacheKey = subtitleCacheKey({ ...ctx, lang, source });
    const cached = readSubtitleCache(cacheKey);
    if (cached?.vtt) {
      tracks.push({
        id: `subdl:${cacheKey}`,
        label: trackLabel(code, file.name),
        lang,
        vttUrl: toVttBlobUrl(cached.vtt),
        cacheKey,
      });
      continue;
    }

    const dl = await subdlDownloadUnpack(rel);
    if (dl.kind === 'ok') {
      const vtt = dl.text.trimStart().startsWith('WEBVTT') ? dl.text : srtToVtt(dl.text);
      writeSubtitleCache(cacheKey, {
        vtt,
        label: file.name || row.release_name || 'SubDL',
        lang,
        savedAt: new Date().toISOString(),
      });
      tracks.push({
        id: `subdl:${cacheKey}`,
        label: trackLabel(code, file.name),
        lang,
        vttUrl: toVttBlobUrl(vtt),
        cacheKey,
      });
      continue;
    }

    downloadFails += 1;
    lastFailStatus = dl.status;
    lastUpstreamCode = dl.upstreamCode;
    if (dl.status === 429 || dl.upstreamCode === 'api_download_limit_exceeded') {
      stopDownloads = true;
    }
  }

  if (!tracks.length) {
    return {
      tracks: [],
      error: 'download_failed',
      detail:
        downloadFails > 0
          ? subdlDownloadErrorDetail(lastFailStatus, lastUpstreamCode, false)
          : 'Nenhum arquivo de legenda compatível.',
    };
  }

  if (downloadFails > 0 && stopDownloads) {
    return {
      tracks,
      error: undefined,
      detail: subdlDownloadErrorDetail(lastFailStatus, lastUpstreamCode, true),
    };
  }

  return { tracks };
}