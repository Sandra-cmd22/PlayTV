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

/** HEAD no proxy Drive para ler nome do arquivo (MKV, etc.). */
export async function probeDrivePlaybackFromUrl(videoUrl: string): Promise<DrivePlaybackProbe> {
  const fileId = parseGoogleDriveFileId(videoUrl);
  if (!fileId) return { isMkv: false };
  const headUrl = buildDriveProxyUrl('/api/drive-media', fileId);
  if (!headUrl) return { isMkv: false };
  try {
    const res = await fetch(headUrl, { method: 'HEAD', cache: 'no-store' });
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