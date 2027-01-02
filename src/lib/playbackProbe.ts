import { buildDriveProxyUrl } from './mediaProxy';
import { parseGoogleDriveFileId } from './hosting';

export interface DrivePlaybackProbe {
  fileName?: string;
  container?: string;
  isMkv: boolean;
  warning?: string;
}

function parseFileName(contentDisposition: string | null): string | undefined {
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

/** Verifica se o proxy consegue servir o vídeo (rápido, com Range). */
export async function probeDriveMediaProxyReady(proxyUrl: string): Promise<{
  ok: boolean;
  status: number;
  contentType: string;
  timedOut: boolean;
}> {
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
    const contentType = res.headers.get('content-type') ?? '';
    const ok =
      res.ok &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/json');
    return { ok, status: res.status, contentType, timedOut: false };
  } catch {
    const timedOut = ctrl.signal.aborted;
    return { ok: false, status: 0, contentType: '', timedOut };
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
  try {
    const res = await fetch(headUrl, {
      method: 'HEAD',
      cache: 'no-store',
      headers: { Range: 'bytes=0-0' },
    });
    if (!res.ok) return { isMkv: false };
    const fileName = parseFileName(res.headers.get('content-disposition'));
    const ext = fileName?.split('.').pop()?.toLowerCase();
    const isMkv = ext === 'mkv';
    const warning = playbackWarningForFileName(fileName);
    return {
      fileName,
      container: ext,
      isMkv,
      warning,
    };
  } catch {
    return { isMkv: false };
  }
}