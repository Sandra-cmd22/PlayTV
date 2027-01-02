import { parseGoogleDriveFileId } from './hosting';

/** Parseia HTML do `embeddedfolderview` do Drive (mesmo formato do Importador-Acervo). */
const ENTRY_BLOCK_RE =
  /<div class="flip-entry"\s+id="entry-([a-zA-Z0-9_-]+)"[\s\S]*?href="(https:\/\/drive\.google\.com\/[^"]+)"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/gi;

export interface DriveEmbedEntry {
  entryId: string;
  href: string;
  title: string;
  kind: 'file' | 'folder';
}

export function parseDriveEmbedEntries(html: string): DriveEmbedEntry[] {
  const out: DriveEmbedEntry[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  ENTRY_BLOCK_RE.lastIndex = 0;
  while ((m = ENTRY_BLOCK_RE.exec(html)) !== null) {
    const entryId = m[1];
    if (seen.has(entryId)) continue;
    seen.add(entryId);
    const href = m[2];
    const title = m[3].replace(/\s+/g, ' ').trim();
    const kind = /\/drive\/folders\//i.test(href) ? 'folder' : 'file';
    out.push({ entryId, href, title, kind });
  }
  return out;
}

function fileUrlFromEntry(ent: DriveEmbedEntry): string {
  const fromHref = parseGoogleDriveFileId(ent.href);
  const id = fromHref || ent.entryId;
  return `https://drive.google.com/file/d/${id}/view`;
}

/** Localiza arquivo por nome (case-insensitive) numa pasta pública do Drive. */
export async function driveFileUrlInFolder(
  folderId: string,
  fileName: string,
): Promise<string | null> {
  const id = folderId.trim();
  const want = fileName.trim().toLowerCase();
  if (!id || !want) return null;

  const viewUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(id)}`;
  const res = await fetch(viewUrl, { credentials: 'omit' });
  if (!res.ok) return null;

  const html = await res.text();
  const entries = parseDriveEmbedEntries(html);
  for (const ent of entries) {
    if (ent.kind !== 'file') continue;
    if (ent.title.trim().toLowerCase() === want) {
      return fileUrlFromEntry(ent);
    }
  }
  for (const ent of entries) {
    if (ent.kind !== 'file') continue;
    if (ent.title.trim().toLowerCase().includes(want.replace(/\.srt$/i, ''))) {
      return fileUrlFromEntry(ent);
    }
  }
  return null;
}