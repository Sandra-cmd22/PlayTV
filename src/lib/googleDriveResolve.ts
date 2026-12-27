const DRIVE_UA =
  'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/108.0.5359.1 TV Safari/537.36';

function parseDownloadForm(html: string, fileId: string): string | null {
  const confirm = html.match(/name="confirm"\s+value="([^"]+)"/i)?.[1] ?? 't';
  const uuid = html.match(/name="uuid"\s+value="([^"]+)"/i)?.[1];
  const id = html.match(/name="id"\s+value="([^"]+)"/i)?.[1] ?? fileId;
  const params = new URLSearchParams({ id, export: 'download', confirm });
  if (uuid) params.set('uuid', uuid);
  return `https://drive.usercontent.google.com/download?${params.toString()}`;
}

async function resolveDriveOnDevice(fileId: string): Promise<string> {
  const id = fileId.trim();
  const landing = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download`;

  const res = await fetch(landing, {
    method: 'GET',
    redirect: 'follow',
    credentials: 'omit',
    headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': DRIVE_UA },
  });

  const type = res.headers.get('content-type') ?? '';
  if (type.includes('video/') || type.includes('application/octet-stream') || type.includes('application/mp4')) {
    return res.url || landing;
  }

  const html = await res.text();
  const fromForm = parseDownloadForm(html, id);
  if (fromForm) return fromForm;

  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;
}

/** Resolve URL de streaming MP4 (com token uuid quando o arquivo é grande). */
export async function resolveGoogleDriveStreamUrl(fileId: string): Promise<string> {
  const id = fileId.trim();
  if (!id) throw new Error('ID do Drive inválido');

  const useOriginProxy = useDriveOriginProxy();

  if (useOriginProxy) {
    const streamApi = driveProxyApiUrl('/api/drive-stream', id);
    if (!streamApi) return resolveDriveOnDevice(id);
    const res = await fetch(streamApi);
    if (!res.ok) throw new Error('Falha ao resolver link do Drive');
    const data = (await res.json()) as { url?: string };
    if (!data.url) throw new Error('Resposta inválida do proxy Drive');
    return data.url;
  }

  return resolveDriveOnDevice(id);
}

export function isDriveFolderUrl(url: string): boolean {
  return /drive\.google\.com\/(?:drive\/)?folders\//i.test(url);
}

export function drivePreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId.trim()}/preview`;
}

/** `vite dev` (proxy local), Cloudflare Worker (`VITE_MEDIA_PROXY_URL`) ou Firebase Functions na mesma origem. */
function useDriveOriginProxy(): boolean {
  return import.meta.env.VITE_PLATFORM !== 'tizen' && typeof window !== 'undefined';
}

/** URL base do Worker (sem barra final). Produção: obrigatório para Drive no Firebase Hosting. */
export function mediaProxyBaseUrl(): string {
  const ext =
    import.meta.env.VITE_MEDIA_PROXY_URL?.trim() ||
    import.meta.env.VITE_DRIVE_PROXY_BASE?.trim();
  return ext?.replace(/\/$/, '') ?? '';
}

function driveProxyApiUrl(path: string, fileId: string): string | null {
  const id = fileId.trim();
  if (!id) return null;
  const qs = `${path}?id=${encodeURIComponent(id)}`;
  const base = mediaProxyBaseUrl();
  if (base) return `${base}${qs}`;
  if (import.meta.env.DEV) return qs;
  return null;
}

export function driveProxiedMediaUrl(fileId: string): string | null {
  if (!useDriveOriginProxy()) return null;
  return driveProxyApiUrl('/api/drive-media', fileId);
}