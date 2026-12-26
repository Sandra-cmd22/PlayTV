import { onRequest } from 'firebase-functions/v2/https';
import { DRIVE_UA, pipeDriveMedia, resolveDriveStreamOnServer } from './driveResolve';

const driveOpts = {
  region: 'us-central1',
  timeoutSeconds: 300,
  memory: '512MiB' as const,
  invoker: 'public' as const,
};

export const driveStream = onRequest(driveOpts, async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).send('Method not allowed');
    return;
  }
  const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
  if (!id) {
    res.status(400).json({ error: 'missing id' });
    return;
  }
  try {
    const url = await resolveDriveStreamOnServer(id);
    res.setHeader('Content-Type', 'application/json');
    res.json({ url });
  } catch (e) {
    res.status(502).json({ error: String(e) });
  }
});

export const driveMedia = onRequest(driveOpts, async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('Method not allowed');
    return;
  }
  const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
  if (!id) {
    res.status(400).json({ error: 'missing id' });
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
        res.status(502).end();
        return;
      }
      res.status(200);
      if (ctype) res.setHeader('Content-Type', ctype);
      const len = probe.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      res.end();
      return;
    }
    await pipeDriveMedia(id, req, res);
  } catch (e) {
    res.status(502).json({ error: String(e) });
  }
});