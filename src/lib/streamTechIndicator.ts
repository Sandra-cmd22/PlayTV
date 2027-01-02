export type StreamTechMode = 'original' | 'google';

export interface StreamTechDisplay {
  mode: StreamTechMode;
  width: number | null;
  height: number | null;
  formatLabel: string | null;
  totalBytes: number | null;
  videoCodecLabel: string | null;
  audioCodecLabel: string | null;
}

export function emptyStreamTechDisplay(mode: StreamTechMode = 'original'): StreamTechDisplay {
  return {
    mode,
    width: null,
    height: null,
    formatLabel: null,
    totalBytes: null,
    videoCodecLabel: null,
    audioCodecLabel: null,
  };
}

/**
 * Tamanho total do arquivo. Com `Content-Range` (ex. 206), usa o valor após `/`.
 * Sem range, usa `Content-Length` (resposta inteira).
 */
export function totalBytesFromResponseHeaders(
  contentRange: string | null,
  contentLength: string | null,
): number | null {
  if (contentRange) {
    const slash = contentRange.lastIndexOf('/');
    if (slash >= 0) {
      const total = contentRange.slice(slash + 1).trim();
      if (total && total !== '*' && /^\d+$/.test(total)) {
        const n = Number(total);
        return Number.isFinite(n) ? n : null;
      }
    }
  }
  if (contentLength) {
    const trimmed = contentLength.trim();
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
  }
  return null;
}

export function formatMediaSizeLabel(bytes: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return 'Não informado';
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB`;
  const mb = bytes / 1024 ** 2;
  return `${mb.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} MB`;
}

export function formatLabelFromContentType(
  contentType: string | null | undefined,
  fileName?: string,
): string | null {
  const fromName = fileName?.split('.').pop()?.trim();
  if (fromName && /^[a-z0-9]{2,5}$/i.test(fromName)) return fromName.toUpperCase();

  const ct = contentType?.split(';')[0]?.trim().toLowerCase();
  if (!ct) return null;
  const map: Record<string, string> = {
    'video/mp4': 'MP4',
    'video/webm': 'WEBM',
    'video/x-matroska': 'MKV',
    'video/quicktime': 'MOV',
  };
  if (ct in map) return map[ct]!;
  const sub = ct.split('/')[1];
  return sub ? sub.replace(/[^a-z0-9]/gi, '').toUpperCase() || null : null;
}

export function formatResolutionLabel(width: number | null, height: number | null): string {
  if (width && height && width > 0 && height > 0) {
    return `${width}×${height}`;
  }
  return 'Não informado';
}

/** Rótulo amigável da altura do arquivo (ex.: 1080p, 720p) — usa a resolução do stream original. */
export function formatVideoQualityLabel(height: number | null, width: number | null = null): string {
  const h = height && height > 0 ? height : null;
  const w = width && width > 0 ? width : null;
  if (!h && !w) return 'Desconhecida';
  const byHeight = h ?? 0;
  if (byHeight >= 2160 || (w && w >= 3840)) return '4K';
  if (byHeight >= 1440) return '1440p';
  if (byHeight >= 1080 || (w && w >= 1900)) return '1080p';
  if (byHeight >= 720 || (w && w >= 1200)) return '720p';
  if (byHeight >= 480) return '480p';
  if (h) return `${h}p`;
  return 'Desconhecida';
}

export function streamTechTitle(mode: StreamTechMode): string {
  return mode === 'google' ? 'Player Google Drive' : 'Stream original';
}

export function streamTechDetailLine(info: StreamTechDisplay): string {
  const res = formatResolutionLabel(info.width, info.height);
  const fmt = info.formatLabel?.trim() || 'Não informado';
  const size = formatMediaSizeLabel(info.totalBytes);
  const codecs = [info.videoCodecLabel, info.audioCodecLabel].filter(Boolean).join(' / ');
  const codecPart = codecs ? ` · ${codecs}` : '';
  return `${res} · ${fmt}${codecPart} · ${size}`;
}