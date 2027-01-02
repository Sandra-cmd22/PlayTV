export interface UrlValidationOptions {
  /** Permite `http://localhost` e `http://127.0.0.1` (dev). */
  allowLocalHttp?: boolean;
}

/** URLs de mídia aceitas pelo mpv no processo principal. */
export function validateMpvMediaUrl(raw: string, options: UrlValidationOptions = {}): URL {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('mpv_url_empty');
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('mpv_url_invalid');
  }
  if (url.protocol === 'https:') return url;
  if (
    options.allowLocalHttp &&
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  ) {
    return url;
  }
  throw new Error('mpv_url_scheme_not_allowed');
}

/** Legendas: HTTPS, HTTP local (dev) ou caminho absoluto local (`file://` só quando explícito). */
export function validateMpvSubtitleUrl(raw: string, options: UrlValidationOptions = {}): URL {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('mpv_sub_url_empty');
  if (trimmed.startsWith('blob:')) {
    throw new Error('mpv_sub_blob_use_content_channel');
  }
  return validateMpvMediaUrl(trimmed, options);
}

export function isDevPlaybackUrlAllowed(): boolean {
  return Boolean(process.env.PLAYTV_ELECTRON_DEV);
}