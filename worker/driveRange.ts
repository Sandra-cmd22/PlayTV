/**
 * Google Drive: em arquivos grandes com aviso “virus scan”, ranges >64 KiB no início
 * devolvem HTML em vez de vídeo. Manter cada pedido upstream ≤8 KiB no início do arquivo.
 */

const DRIVE_MAX_RANGE_BYTES = 8 * 1024; // 8192 — limite empírico (0-8191 OK, 0-16383 → HTML)
const INITIAL_BYTES = DRIVE_MAX_RANGE_BYTES;
const OPEN_RANGE_CHUNK = DRIVE_MAX_RANGE_BYTES;

function clampClosedRange(start: number, end: number): string {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
    return `bytes=${start}-${end}`;
  }
  const maxEnd = start + DRIVE_MAX_RANGE_BYTES - 1;
  const capped = Math.min(end, maxEnd);
  return `bytes=${start}-${capped}`;
}

/** Limita qualquer `bytes=start-end` explícito para o Drive. */
function clampRangeHeader(range: string): string {
  const closed = /^bytes=(\d+)-(\d+)$/i.exec(range.trim());
  if (!closed) return range.trim();
  return clampClosedRange(Number(closed[1]), Number(closed[2]));
}

/**
 * Range a enviar ao upstream do Drive para repassar 206 estável ao `<video>`.
 */
export function upstreamRangeForDrive(
  requestMethod: string,
  rangeHeader: string | null | undefined,
): string | undefined {
  const method = requestMethod.toUpperCase();
  if (method === 'HEAD') return 'bytes=0-0';
  if (method !== 'GET') return rangeHeader?.trim() || undefined;

  const range = rangeHeader?.trim();
  if (!range) {
    return `bytes=0-${INITIAL_BYTES - 1}`;
  }

  const openFromStart = /^bytes=0-$/i.exec(range);
  if (openFromStart) {
    return `bytes=0-${OPEN_RANGE_CHUNK - 1}`;
  }

  const openFrom = /^bytes=(\d+)-$/i.exec(range);
  if (openFrom) {
    const start = Number(openFrom[1]);
    if (!Number.isFinite(start) || start < 0) return range;
    return clampClosedRange(start, start + OPEN_RANGE_CHUNK - 1);
  }

  return clampRangeHeader(range);
}