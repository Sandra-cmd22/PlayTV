/**
 * Proxy Google Drive (mesma lógica do vite dev / Firebase Functions).
 * Hospede na Cloudflare Workers; no Firebase defina VITE_DRIVE_PROXY_BASE com a URL do worker.
 */

const DRIVE_UA =
  'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/108.0.5359.1 TV Safari/537.36';

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type',
    'Access-Control-Expose-Headers':
      'Content-Length, Content-Range, Accept-Ranges, Content-Type',
  };
}

async function resolveDriveStreamOnServer(fileId: string): Promise<string> {
  const id = fileId.trim();
  const landing = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download`;
  const res = await fetch(landing, {
    headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': DRIVE_UA },
    redirect: 'follow',
  });
  const type = res.headers.get('content-type') ?? '';
  if (
    type.includes('video/') ||
    type.includes('application/octet-stream') ||
    type.includes('application/mp4')
  ) {
    return res.url || landing;
  }
  const html = await res.text();
  const confirm = html.match(/name="confirm"\s+value="([^"]+)"/i)?.[1] ?? 't';
  const uuid = html.match(/name="uuid"\s+value="([^"]+)"/i)?.[1];
  const parsedId = html.match(/name="id"\s+value="([^"]+)"/i)?.[1] ?? id;
  const params = new URLSearchParams({ id: parsedId, export: 'download', confirm });
  if (uuid) params.set('uuid', uuid);
  return `https://drive.usercontent.google.com/download?${params.toString()}`;
}

function mergeCors(base: HeadersInit, extra: Headers): Headers {
  const h = new Headers(base);
  extra.forEach((v, k) => h.set(k, v));
  return h;
}

async function handleDriveStream(id: string): Promise<Response> {
  const url = await resolveDriveStreamOnServer(id);
  return Response.json({ url }, { headers: corsHeaders() });
}

async function handleDriveMedia(id: string, request: Request): Promise<Response> {
  const streamUrl = await resolveDriveStreamOnServer(id);
  const headers: Record<string, string> = {
    'User-Agent': DRIVE_UA,
    Accept: '*/*',
  };
  const range = request.headers.get('Range');
  if (range) headers.Range = range;

  const upstream = await fetch(streamUrl, { headers, redirect: 'follow' });
  const ctype = upstream.headers.get('content-type') ?? '';

  if (!upstream.ok || ctype.includes('text/html')) {
    const status = upstream.ok && ctype.includes('text/html') ? 502 : upstream.status;
    return Response.json(
      { error: 'drive_not_streamable' },
      { status, headers: corsHeaders() },
    );
  }

  const out = new Headers(corsHeaders());
  for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges'] as const) {
    const v = upstream.headers.get(key);
    if (v) out.set(key, v);
  }

  return new Response(upstream.body, { status: upstream.status, headers: out });
}

async function handleDriveMediaHead(id: string): Promise<Response> {
  const streamUrl = await resolveDriveStreamOnServer(id);
  const probe = await fetch(streamUrl, {
    method: 'HEAD',
    headers: { 'User-Agent': DRIVE_UA },
    redirect: 'follow',
  });
  const ctype = probe.headers.get('content-type') ?? '';
  if (!probe.ok || ctype.includes('text/html')) {
    return new Response(null, { status: 502, headers: corsHeaders() });
  }
  const out = mergeCors(corsHeaders(), new Headers());
  if (ctype) out.set('Content-Type', ctype);
  const len = probe.headers.get('content-length');
  if (len) out.set('Content-Length', len);
  return new Response(null, { status: 200, headers: out });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path !== '/api/drive-stream' && path !== '/api/drive-media') {
      return Response.json(
        {
          ok: true,
          service: 'playtv-media-proxy',
          routes: ['/api/drive-stream?id=', '/api/drive-media?id='],
        },
        { headers: corsHeaders() },
      );
    }

    const id = url.searchParams.get('id')?.trim() ?? '';
    if (!id) {
      return Response.json({ error: 'missing id' }, { status: 400, headers: corsHeaders() });
    }

    try {
      if (path === '/api/drive-stream') {
        if (request.method !== 'GET') {
          return new Response('Method not allowed', { status: 405, headers: corsHeaders() });
        }
        return await handleDriveStream(id);
      }

      if (request.method === 'HEAD') return await handleDriveMediaHead(id);
      if (request.method !== 'GET') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders() });
      }
      return await handleDriveMedia(id, request);
    } catch (e) {
      return Response.json({ error: String(e) }, { status: 502, headers: corsHeaders() });
    }
  },
};