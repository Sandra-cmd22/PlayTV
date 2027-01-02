import { buildDriveProxyUrl } from './mediaProxy';
import { parseGoogleDriveFileId } from './hosting';
import {
  formatLabelFromContentType,
  totalBytesFromResponseHeaders,
} from './streamTechIndicator';

export interface DrivePlaybackProbe {
  fileName?: string;
  container?: string;
  isMkv: boolean;
  warning?: string;
}

export function parseContentDispositionFileName(
  contentDisposition: string | null,
): string | undefined {
  if (!contentDisposition) return undefined;
  const star = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (star) return decodeURIComponent(star.trim());
  const plain = contentDisposition.match(/filename="([^"]+)"/i)?.[1];
  return plain?.trim();
}

export function playbackWarningForFileName(fileName: string | undefined): string | undefined {
  if (!fileName) return undefined;
  const low = fileName.toLowerCase();
  if (low.endsWith('.mkv')) {
    return 'Arquivo MKV: o navegador costuma reproduzir sem áudio (use MP4 com AAC no catálogo ou VLC no computador).';
  }
  if (low.endsWith('.avi') || low.endsWith('.wmv')) {
    return 'Formato antigo — pode falhar áudio ou vídeo no navegador.';
  }
  return undefined;
}

const DRIVE_PROBE_TIMEOUT_MS = 22_000;

async function parseProxyDriveError(res: Response): Promise<string | undefined> {
  const ct = res.headers.get('content-type') ?? '';
  if (!ct.includes('application/json')) return undefined;
  try {
    const body = (await res.clone().json()) as { error?: string };
    return typeof body.error === 'string' ? body.error : undefined;
  } catch {
    return undefined;
  }
}

/** Verifica se o proxy consegue servir o vídeo (rápido, um GET com Range pequeno). */
export async function probeDriveMediaProxyReady(proxyUrl: string): Promise<{
  ok: boolean;
  status: number;
  contentType: string;
  timedOut: boolean;
  driveError?: string;
}> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), DRIVE_PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(proxyUrl, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      headers: { Range: 'bytes=0-8191' },
      signal: ctrl.signal,
    });
    const contentType = res.headers.get('content-type') ?? '';
    const driveError = res.ok ? undefined : await parseProxyDriveError(res);
    const ok =
      res.ok &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/json');

    return { ok, status: res.status, contentType, timedOut: false, driveError };
  } catch {
    const timedOut = ctrl.signal.aborted;
    return { ok: false, status: 0, contentType: '', timedOut };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface DriveStreamTechProbe {
  fileName?: string;
  contentType?: string;
  container?: string;
  totalBytes: number | null;
}

/** HEAD leve no proxy (`Range: bytes=0-0`) — metadados sem baixar o vídeo inteiro. */
export async function probeDriveStreamTechFromProxyUrl(
  proxyUrl: string,
): Promise<DriveStreamTechProbe> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), DRIVE_PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(proxyUrl, {
      method: 'HEAD',
      mode: 'cors',
      cache: 'no-store',
      headers: { Range: 'bytes=0-0' },
      signal: ctrl.signal,
    });
    if (!res.ok) return { totalBytes: null };
    const fileName = parseContentDispositionFileName(res.headers.get('content-disposition'));
    const contentType = res.headers.get('content-type') ?? undefined;
    const totalBytes = totalBytesFromResponseHeaders(
      res.headers.get('content-range'),
      res.headers.get('content-length'),
    );
    const ext = fileName?.split('.').pop()?.toLowerCase();
    return {
      fileName,
      contentType,
      container: ext,
      totalBytes,
    };
  } catch {
    return { totalBytes: null };
  } finally {
    window.clearTimeout(timer);
  }
}

/** HEAD no proxy Drive para ler nome do arquivo (MKV, etc.). */
export async function probeDrivePlaybackFromUrl(videoUrl: string): Promise<DrivePlaybackProbe> {
  const fileId = parseGoogleDriveFileId(videoUrl);
  if (!fileId) return { isMkv: false };
  const headUrl = buildDriveProxyUrl('/api/drive-media', fileId);
  if (!headUrl) return { isMkv: false };
  const tech = await probeDriveStreamTechFromProxyUrl(headUrl);
  const fileName = tech.fileName;
  const ext = tech.container;
  const isMkv = ext === 'mkv';
  const warning = playbackWarningForFileName(fileName);
  return {
    fileName,
    container: ext,
    isMkv,
    warning,
  };
}

export function driveStreamFormatLabel(probe: DriveStreamTechProbe): string | null {
  return formatLabelFromContentType(probe.contentType, probe.fileName);
}

/** MIME para `<source type>` / Video.js (evita MP4 fixo em MKV). */
export function videoMimeTypeFromProbe(probe: Pick<DriveStreamTechProbe, 'contentType' | 'fileName'>): string {
  const ct = probe.contentType?.split(';')[0]?.trim();
  if (ct && ct.startsWith('video/')) return ct;
  const ext = probe.fileName?.split('.').pop()?.toLowerCase();
  if (ext === 'mkv' || ext === 'matroska') return 'video/x-matroska';
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mov') return 'video/quicktime';
  return 'video/mp4';
}