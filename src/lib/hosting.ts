import type { DriveAssetRef, HostingType, VideoLink } from '../types/catalog';

export function detectHosting(url: string): HostingType {
  const lower = url.toLowerCase();
  if (lower.includes('drive.google.com') || lower.includes('docs.google.com')) {
    return 'google_drive';
  }
  if (lower.includes('gofile.io')) {
    return 'gofile';
  }
  return 'other';
}

/** Extrai ID de arquivo do Google Drive quando a URL segue padrões comuns. */
export function parseGoogleDriveFileId(url: string): string | undefined {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('google.com')) return undefined;
    const pathMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
    if (pathMatch) return pathMatch[1];
    const idParam = u.searchParams.get('id');
    if (idParam) return idParam;
  } catch {
    return undefined;
  }
  return undefined;
}

/** ID de pasta do Google Drive (`/drive/folders/…` ou `/mobile/folders/…`). */
export function parseGoogleDriveFolderId(url: string): string | undefined {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('google.com')) return undefined;
    const m = u.pathname.match(/\/folders\/([^/?]+)/);
    return m?.[1]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

/** Chave de partilha em links Drive (obrigatória para alguns arquivos). */
export function parseGoogleDriveResourceKey(url: string): string | undefined {
  try {
    const u = new URL(url);
    const rk = u.searchParams.get('resourcekey')?.trim();
    return rk || undefined;
  } catch {
    return undefined;
  }
}

export function buildDriveRefFromUrl(url: string): DriveAssetRef | undefined {
  const fileId = parseGoogleDriveFileId(url);
  if (fileId) return { fileId };
  const folderId = parseGoogleDriveFolderId(url);
  if (folderId) return { folderId };
  return undefined;
}

export function createVideoLink(url: string, label?: string, badges?: string[]): VideoLink {
  const clean = url.trim();
  return {
    id: `link_${clean.slice(-12)}_${Date.now().toString(36)}`,
    url: clean,
    label: label?.trim() || undefined,
    hosting: detectHosting(clean),
    badges: badges?.length ? badges : undefined,
    driveRef: buildDriveRefFromUrl(clean),
  };
}

export function hostingLabel(hosting: HostingType): string {
  switch (hosting) {
    case 'google_drive':
      return 'Google Drive';
    case 'gofile':
      return 'Gofile';
    default:
      return 'Outro';
  }
}