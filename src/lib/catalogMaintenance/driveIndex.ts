const FILE_ID_RE = /\/file\/d\/([^/]+)/;

export interface DriveRef {
  fileId: string;
  tituloId: string;
  titulo: string;
  label?: string;
  context: 'titulo' | 'episodio';
}

export function parseDriveFileId(url: string): string | undefined {
  const m = url?.match(FILE_ID_RE);
  return m?.[1];
}

export function collectDriveRefs(
  items: { id: string; titulo?: string; links?: { url?: string; label?: string }[]; temporadas?: { numero: number; episodios?: { numero: number; links?: { url?: string; label?: string }[] }[] }[] }[],
): DriveRef[] {
  const out: DriveRef[] = [];
  for (const it of items) {
    const id = String(it.id);
    const titulo = String(it.titulo || id);
    for (const l of it.links || []) {
      const fid = parseDriveFileId(l.url || '');
      if (fid) out.push({ fileId: fid, tituloId: id, titulo, label: l.label, context: 'titulo' });
    }
    for (const temp of it.temporadas || []) {
      for (const ep of temp.episodios || []) {
        for (const l of ep.links || []) {
          const fid = parseDriveFileId(l.url || '');
          if (fid) {
            out.push({
              fileId: fid,
              tituloId: id,
              titulo: `${titulo} S${temp.numero}E${ep.numero}`,
              label: l.label,
              context: 'episodio',
            });
          }
        }
      }
    }
  }
  return out;
}

/** Mesma obra (ignora sufixo SxEy em refs de episódio). */
export function isSameCatalogWorkTitle(a: string, b: string): boolean {
  const strip = (s: string) => s.replace(/\s*T?\d+E\d+$/i, '').trim();
  return strip(a) === strip(b);
}

function sameWork(a: string, b: string): boolean {
  return isSameCatalogWorkTitle(a, b);
}

/** Mesmo fileId em obras diferentes (não episódio da mesma série). */
export function findDriveFileConflicts(refs: DriveRef[]): { fileId: string; refs: DriveRef[] }[] {
  const byFile = new Map<string, DriveRef[]>();
  for (const r of refs) {
    if (!byFile.has(r.fileId)) byFile.set(r.fileId, []);
    byFile.get(r.fileId)!.push(r);
  }
  const conflicts: { fileId: string; refs: DriveRef[] }[] = [];
  for (const [fileId, group] of byFile) {
    const ids = [...new Set(group.map((g) => g.tituloId))];
    if (ids.length < 2) continue;
    let conflict = false;
    for (let i = 0; i < ids.length && !conflict; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const ra = group.find((g) => g.tituloId === ids[i])!;
        const rb = group.find((g) => g.tituloId === ids[j])!;
        if (!sameWork(ra.titulo, rb.titulo)) conflict = true;
      }
    }
    if (conflict) conflicts.push({ fileId, refs: group });
  }
  return conflicts;
}