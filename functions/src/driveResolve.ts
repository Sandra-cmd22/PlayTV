import type { IncomingMessage, ServerResponse } from 'node:http';

export const DRIVE_UA =
  'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/108.0.5359.1 TV Safari/537.36';

export async function resolveDriveStreamOnServer(fileId: string): Promise<string> {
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

export async function pipeDriveMedia(
  fileId: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const streamUrl = await resolveDriveStreamOnServer(fileId);
  const headers: Record<string, string> = {
    'User-Agent': DRIVE_UA,
    Accept: '*/*',
  };
  const range = req.headers.range;
  if (typeof range === 'string') headers.Range = range;

  const upstream = await fetch(streamUrl, { headers, redirect: 'follow' });
  const ctype = upstream.headers.get('content-type') ?? '';

  if (!upstream.ok || ctype.includes('text/html')) {
    res.statusCode = upstream.ok && ctype.includes('text/html') ? 502 : upstream.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'drive_not_streamable' }));
    return;
  }

  res.statusCode = upstream.status;
  const pass = ['content-type', 'content-length', 'content-range', 'accept-ranges'] as const;
  for (const key of pass) {
    const v = upstream.headers.get(key);
    if (v) res.setHeader(key, v);
  }

  const body = upstream.body;
  if (!body) {
    res.end();
    return;
  }

  const reader = body.getReader();
  const pump = async (): Promise<void> => {
    const { done, value } = await reader.read();
    if (done) {
      res.end();
      return;
    }
    res.write(Buffer.from(value));
    return pump();
  };
  await pump();
}