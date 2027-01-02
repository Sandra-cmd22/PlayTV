import {
  classifyDriveHtmlBlock,
  driveBlockErrorCode,
  driveBlockHttpStatus,
} from './driveHtmlErrors';
import { upstreamRangeForDrive } from './driveRange';
import { handleSubdlDownload, handleSubdlSearch } from './subdlProxy';

/**
 * Proxy Google Drive — deploy separado (playtv-media-proxy).
 * Query: id= (obrigatório), resourcekey= (opcional, links do catálogo).
 */

const DRIVE_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type',
    'Access-Control-Expose-Headers':
      'Content-Length, Content-Range, Accept-Ranges, Content-Type',
  };
}

function isStreamableContentType(ctype: string): boolean {
  if (!ctype) return false;
  if (ctype.includes('text/html')) return false;
  if (ctype.includes('application/json')) return false;
  if (ctype.includes('application/vnd.google-apps')) return false;
  return true;
}

function driveDownloadCandidates(fileId: string, resourceKey?: string): string[] {
  const id = fileId.trim();
  const rk = resourceKey?.trim();
  const mk = (base: URLSearchParams) => {
    if (rk) base.set('resourcekey', rk);
    return base;
  };

  const urls: string[] = [];
  const u1 = mk(new URLSearchParams({ id, export: 'download' }));
  urls.push(`https://drive.usercontent.google.com/download?${u1.toString()}`);

  const u2 = mk(new URLSearchParams({ id, export: 'download', confirm: 't', authuser: '0' }));
  urls.push(`https://drive.usercontent.google.com/download?${u2.toString()}`);

  const u3 = new URLSearchParams({ export: 'download', confirm: 't', id });
  if (rk) u3.set('resourcekey', rk);
  urls.push(`https://drive.google.com/uc?${u3.toString()}`);

  const u4 = new URLSearchParams({ export: 'download', id });
  urls.push(`https://drive.google.com/uc?${u4.toString()}`);

  return [...new Set(urls)];
}

async function resolveDriveStreamOnServer(fileId: string, resourceKey?: string): Promise<string> {
  const id = fileId.trim();
  const landing = driveDownloadCandidates(id, resourceKey)[0];
  const res = await fetch(landing, {
    headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': DRIVE_UA },
    redirect: 'follow',
  });
  const type = res.headers.get('content-type') ?? '';
  if (isStreamableContentType(type)) {
    return res.url || landing;
  }
  const html = await res.text();
  const htmlBlock = classifyDriveHtmlBlock(html);
  if (htmlBlock === 'quota_exceeded') {
    throw new Error('drive_quota_exceeded');
  }
  const confirm = html.match(/name="confirm"\s+value="([^"]+)"/i)?.[1] ?? 't';
  const uuid = html.match(/name="uuid"\s+value="([^"]+)"/i)?.[1];
  const parsedId = html.match(/name="id"\s+value="([^"]+)"/i)?.[1] ?? id;
  const params = new URLSearchParams({ id: parsedId, export: 'download', confirm });
  if (uuid) params.set('uuid', uuid);
  if (resourceKey?.trim()) params.set('resourcekey', resourceKey.trim());
  return `https://drive.usercontent.google.com/download?${params.toString()}`;
}

async function fetchUpstream(
  streamUrl: string,
  request: Request,
): Promise<Response> {
  const headers: Record<string, string> = {
    'User-Agent': DRIVE_UA,
    Accept: '*/*',
  };
  const range = upstreamRangeForDrive(request.method, request.headers.get('Range'));
  if (range) headers.Range = range;

  return fetch(streamUrl, { headers, redirect: 'follow' });
}

async function readHtmlSnippet(upstream: Response, max = 12_000): Promise<string> {
  try {
    const buf = await upstream.arrayBuffer();
    const slice = buf.byteLength > max ? buf.slice(0, max) : buf;
    return new TextDecoder('utf-8', { fatal: false }).decode(slice);
  } catch {
    return '';
  }
}

function jsonDriveError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  });
}

async function openDriveStream(
  fileId: string,
  resourceKey: string | undefined,
  request: Request,
): Promise<Response> {
  const primary = await resolveDriveStreamOnServer(fileId, resourceKey);
  const candidates = [
    primary,
    ...driveDownloadCandidates(fileId, resourceKey).filter((u) => u !== primary),
  ];

  let lastHtmlReason: ReturnType<typeof classifyDriveHtmlBlock> | null = null;

  for (const url of candidates) {
    const upstream = await fetchUpstream(url, request);
    const ctype = upstream.headers.get('content-type') ?? '';
    if (upstream.ok && isStreamableContentType(ctype)) {
      return upstream;
    }
    if (ctype.includes('text/html')) {
      const html = await readHtmlSnippet(upstream);
      const reason = classifyDriveHtmlBlock(html);
      lastHtmlReason = reason;
      if (reason === 'quota_exceeded') {
        return jsonDriveError(driveBlockErrorCode(reason), driveBlockHttpStatus(reason));
      }
      continue;
    }
    await upstream.body?.cancel();
  }

  if (lastHtmlReason) {
    return jsonDriveError(driveBlockErrorCode(lastHtmlReason), driveBlockHttpStatus(lastHtmlReason));
  }

  return jsonDriveError('drive_not_streamable', 502);
}

async function handleDriveStream(id: string, resourceKey?: string): Promise<Response> {
  const url = await resolveDriveStreamOnServer(id, resourceKey);
  return Response.json({ url }, { headers: corsHeaders() });
}

async function handleDriveMedia(
  id: string,
  resourceKey: string | undefined,
  request: Request,
): Promise<Response> {
  const upstream = await openDriveStream(id, resourceKey, request);
  const ctype = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !isStreamableContentType(ctype)) {
    return upstream;
  }

  const out = new Headers(corsHeaders());
  for (const key of [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'content-disposition',
  ] as const) {
    const v = upstream.headers.get(key);
    if (v) out.set(key, v);
  }

  const body = request.method === 'HEAD' ? null : upstream.body;
  return new Response(body, { status: upstream.status, headers: out });
}

export interface WorkerEnv {
  SUBDL_API_KEY?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/api/subdl/search' || path === '/api/subdl/download') {
      const key = env.SUBDL_API_KEY?.trim();
      if (!key) {
        return Response.json({ error: 'subdl_not_configured' }, { status: 503, headers: corsHeaders() });
      }
      try {
        if (path === '/api/subdl/search') {
          const res = await handleSubdlSearch(url, key);
          return new Response(res.body, { status: res.status, headers: { ...corsHeaders(), 'Content-Type': 'application/json' } });
        }
        const res = await handleSubdlDownload(url, key);
        return new Response(res.body, { status: res.status, headers: { ...corsHeaders(), 'Content-Type': 'text/plain; charset=utf-8' } });
      } catch (e) {
        return Response.json({ error: String(e) }, { status: 502, headers: corsHeaders() });
      }
    }

    if (
      path !== '/api/drive-stream' &&
      path !== '/api/drive-media' &&
      path !== '/api/drive-subtitle'
    ) {
      return Response.json(
        {
          ok: true,
          service: 'playtv-media-proxy',
          routes: [
            '/api/drive-stream?id=',
            '/api/drive-media?id=',
            '/api/drive-subtitle?id=',
            '/api/subdl/search?',
            '/api/subdl/download?path=',
          ],
        },
        { headers: corsHeaders() },
      );
    }

    const id = url.searchParams.get('id')?.trim() ?? '';
    const resourceKey = url.searchParams.get('resourcekey')?.trim() || undefined;
    if (!id) {
      return Response.json({ error: 'missing id' }, { status: 400, headers: corsHeaders() });
    }

    try {
      if (path === '/api/drive-stream') {
        if (request.method !== 'GET') {
          return new Response('Method not allowed', { status: 405, headers: corsHeaders() });
        }
        return await handleDriveStream(id, resourceKey);
      }

      if (path === '/api/drive-subtitle') {
        if (request.method !== 'GET') {
          return new Response('Method not allowed', { status: 405, headers: corsHeaders() });
        }
        const upstream = await openDriveStream(id, resourceKey, new Request(request.url, { method: 'GET' }));
        const ctype = upstream.headers.get('content-type') ?? '';
        if (
          !upstream.ok ||
          ctype.includes('text/html') ||
          ctype.includes('video/') ||
          ctype.includes('application/mp4')
        ) {
          await upstream.body?.cancel();
          return Response.json(
            { error: 'subtitle_not_found' },
            { status: 502, headers: corsHeaders() },
          );
        }
        const text = await upstream.text();
        if (text.length > 8_000_000) {
          return Response.json({ error: 'subtitle_too_large' }, { status: 413, headers: corsHeaders() });
        }
        const outType = text.trimStart().startsWith('WEBVTT') ? 'text/vtt' : 'text/plain';
        return new Response(text, {
          headers: { 'Content-Type': outType, ...corsHeaders() },
        });
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders() });
      }
      return await handleDriveMedia(id, resourceKey, request);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'drive_quota_exceeded') {
        return jsonDriveError('drive_quota_exceeded', 429);
      }
      return Response.json({ error: msg }, { status: 502, headers: corsHeaders() });
    }
  },
};