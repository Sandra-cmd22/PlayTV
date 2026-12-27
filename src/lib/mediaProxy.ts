/**
 * Proxy de mídia (Cloudflare Worker ou vite dev na mesma origem).
 * Única fonte da URL base — use VITE_MEDIA_PROXY_URL em produção.
 */

export type DriveProxyRoute = '/api/drive-media' | '/api/drive-stream';

export function mediaProxyBaseUrl(): string | null {
  const raw =
    import.meta.env.VITE_MEDIA_PROXY_URL?.trim() ||
    import.meta.env.VITE_DRIVE_PROXY_BASE?.trim();
  if (!raw) return null;
  return raw.replace(/\/$/, '');
}

export function isMediaProxyConfigured(): boolean {
  return Boolean(mediaProxyBaseUrl()) || import.meta.env.DEV;
}

/** Web: proxy local (dev) ou Worker (prod). Tizen: só se VITE_MEDIA_PROXY_URL estiver definida (URL absoluta). */
export function shouldUseDriveMediaProxy(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.VITE_PLATFORM === 'tizen') {
    return Boolean(mediaProxyBaseUrl());
  }
  return true;
}

export function buildDriveProxyUrl(
  route: DriveProxyRoute,
  fileId: string,
  driveResourceKey?: string,
): string | null {
  const id = fileId.trim();
  if (!id) return null;

  const qs = new URLSearchParams({ id });
  const rk = driveResourceKey?.trim();
  if (rk) qs.set('resourcekey', rk);
  const path = `${route}?${qs.toString()}`;
  const base = mediaProxyBaseUrl();
  if (base) return `${base}${path}`;
  if (import.meta.env.DEV) return path;
  return null;
}

export function driveProxiedMediaPlaybackUrl(
  fileId: string,
  driveResourceKey?: string,
): string | null {
  if (!shouldUseDriveMediaProxy()) return null;
  return buildDriveProxyUrl('/api/drive-media', fileId, driveResourceKey);
}

export function driveProxiedStreamResolveUrl(
  fileId: string,
  driveResourceKey?: string,
): string | null {
  if (!shouldUseDriveMediaProxy()) return null;
  return buildDriveProxyUrl('/api/drive-stream', fileId, driveResourceKey);
}