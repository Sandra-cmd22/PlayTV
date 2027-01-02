import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig, loadEnv } from 'vite'
import { upstreamRangeForDrive } from './worker/driveRange.ts'

const SW_TEMPLATE = join(process.cwd(), 'src/sw/sw.template.js')

const DRIVE_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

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
  const method = req.method === 'HEAD' ? 'HEAD' : 'GET';
  const rangeHeader =
    typeof req.headers.range === 'string' ? req.headers.range : null;
  const normalized = upstreamRangeForDrive(method, rangeHeader);
  if (normalized) headers.Range = normalized;

  const upstream = await fetch(streamUrl, {
    headers,
    redirect: 'follow',
    method: method === 'HEAD' ? 'HEAD' : 'GET',
  });
  const ctype = upstream.headers.get('content-type') ?? '';

  if (!upstream.ok || ctype.includes('text/html')) {
    res.statusCode = upstream.ok && ctype.includes('text/html') ? 502 : upstream.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'drive_not_streamable' }));
    return;
  }

  res.statusCode = upstream.status;
  const pass = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'content-disposition'] as const;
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

function subdlDevPlugin(apiKey: string | undefined): Plugin {
  const respondNotConfigured = (res: import('http').ServerResponse) => {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ status: false, error: 'subdl_not_configured' }));
  };

  return {
    name: 'playtv-subdl-proxy',
    configureServer(server) {
      server.middlewares.use('/api/subdl/search', async (req, res) => {
        if (!apiKey) {
          respondNotConfigured(res);
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const url = new URL(req.url ?? '', 'http://localhost');
        const forward = new URL('https://api.subdl.com/api/v2/subtitles/search');
        url.searchParams.forEach((v, k) => forward.searchParams.set(k, v));
        try {
          const upstream = await fetch(forward.toString(), {
            headers: { Authorization: `Bearer ${apiKey}` },
          });
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', 'application/json');
          res.end(await upstream.text());
        } catch (e) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
      server.middlewares.use('/api/subdl/download', async (req, res) => {
        if (!apiKey) {
          respondNotConfigured(res);
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const url = new URL(req.url ?? '', 'http://localhost');
        const path = url.searchParams.get('path')?.trim();
        if (!path?.startsWith('/subtitle/')) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'invalid path' }));
          return;
        }
        const pathOnly = path.split('?')[0];
        const target = `https://dl.subdl.com${pathOnly}?api_key=${encodeURIComponent(apiKey)}`;
        try {
          const upstream = await fetch(target);
          const body = await upstream.text();
          res.statusCode = upstream.status;
          if (!upstream.ok) {
            res.setHeader('Content-Type', 'application/json');
            res.end(body.trimStart().startsWith('{') ? body : JSON.stringify({ error: 'download_failed', status: upstream.status }));
            return;
          }
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(body);
        } catch (e) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}

/** Gera `dist/sw.js` com ID único por build para invalidar caches antigos. */
function playtvServiceWorkerPlugin(buildId: string): Plugin {
  return {
    name: 'playtv-service-worker',
    apply: 'build',
    closeBundle() {
      const template = readFileSync(SW_TEMPLATE, 'utf8')
      const sw = template.replaceAll('__CACHE_VERSION__', buildId)
      const outDir = join(process.cwd(), 'dist')
      writeFileSync(join(outDir, 'sw.js'), sw, 'utf8')
      writeFileSync(
        join(outDir, 'build-version.json'),
        `${JSON.stringify({ buildId, generatedAt: new Date().toISOString() }, null, 2)}\n`,
        'utf8',
      )
    },
  }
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
            const disp = probe.headers.get('content-disposition');
            if (disp) res.setHeader('Content-Disposition', disp);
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
          res.end();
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
export default defineConfig(() => {
  const env = loadEnv('development', process.cwd(), '');
  const subdlKey = env.SUBDL_API_KEY?.trim();
  const buildId = `${process.env.npm_package_version ?? 'dev'}-${Date.now().toString(36)}`;

  const electronBuild = process.env.PLAYTV_ELECTRON_BUILD === '1';

  return {
    plugins: [
      react(),
      driveResolveDevPlugin(),
      subdlDevPlugin(subdlKey),
      playtvServiceWorkerPlugin(buildId),
    ],
    base: electronBuild ? './' : '/',
    define: {
      __PLAYTV_BUILD_ID__: JSON.stringify(buildId),
    },
  };
});