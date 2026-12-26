import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

const DRIVE_UA =
  'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/108.0.5359.1 TV Safari/537.36';

async function resolveDriveStreamOnServer(fileId: string): Promise<string> {
  const id = fileId.trim();
  const landing = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download`;
  const res = await fetch(landing, {
    headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': DRIVE_UA },
    redirect: 'follow',
  });
  const type = res.headers.get('content-type') ?? '';
  if (type.includes('video/') || type.includes('application/octet-stream') || type.includes('application/mp4')) {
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

async function pipeDriveMedia(
  fileId: string,
  req: import('http').IncomingMessage,
  res: import('http').ServerResponse,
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

function driveResolveDevPlugin(): Plugin {
  return {
    name: 'playtv-drive-resolve',
    configureServer(server) {
      server.middlewares.use('/api/drive-media', async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        const url = new URL(req.url ?? '', 'http://localhost');
        const id = url.searchParams.get('id')?.trim();
        if (!id) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'missing id' }));
          return;
        }
        try {
          if (req.method === 'HEAD') {
            const streamUrl = await resolveDriveStreamOnServer(id);
            const probe = await fetch(streamUrl, {
              method: 'HEAD',
              headers: { 'User-Agent': DRIVE_UA },
              redirect: 'follow',
            });
            const ctype = probe.headers.get('content-type') ?? '';
            if (!probe.ok || ctype.includes('text/html')) {
              res.statusCode = 502;
              res.end();
              return;
            }
            res.statusCode = 200;
            if (ctype) res.setHeader('Content-Type', ctype);
            const len = probe.headers.get('content-length');
            if (len) res.setHeader('Content-Length', len);
            res.end();
            return;
          }
          await pipeDriveMedia(id, req, res);
        } catch (e) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: String(e) }));
        }
      });

      server.middlewares.use('/api/drive-stream', async (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        const url = new URL(req.url ?? '', 'http://localhost');
        const id = url.searchParams.get('id')?.trim();
        if (!id) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'missing id' }));
          return;
        }
        try {
          const streamUrl = await resolveDriveStreamOnServer(id);
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ url: streamUrl }));
        } catch (e) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isTizen = mode === 'tizen';

  return {
    plugins: [react(), !isTizen ? driveResolveDevPlugin() : undefined].filter(Boolean),
    /** Web: `/` — Tizen WGT: `./` (assets relativos ao index.html no pacote) */
    base: isTizen ? './' : '/',
    define: isTizen
      ? {
          'import.meta.env.VITE_PLATFORM': JSON.stringify('tizen'),
        }
      : undefined,
    /**
     * Samsung Tizen 5.5 (TU7020): WebKit antigo — sem `type="module"` confiável.
     * Bundle único IIFE + ES2015 evita tela preta por falha ao carregar o script.
     */
    build: isTizen
      ? {
          target: 'es2015',
          modulePreload: false,
          cssTarget: 'chrome63',
          rollupOptions: {
            output: {
              format: 'iife',
              name: 'PlayTV',
              inlineDynamicImports: true,
              entryFileNames: 'assets/app.js',
              chunkFileNames: 'assets/[name].js',
              assetFileNames: 'assets/[name][extname]',
            },
          },
        }
      : undefined,
  };
});