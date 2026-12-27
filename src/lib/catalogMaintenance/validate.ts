import {
  collectDriveRefs,
  findDriveFileConflicts,
  isSameCatalogWorkTitle,
  type DriveRef,
} from './driveIndex.js';
import { inferAudioIdiomaFromLink, isGenericPlaybackLabel } from './audioLink.js';
import { titleNeedsCleaning } from './titleClean.js';
import type { CatalogIssue, CatalogPendencia, CatalogValidateReport } from './types.js';

export type ValidateItem = {
  id: string;
  titulo?: string;
  tituloOriginal?: string;
  tipo?: string;
  tmdbId?: number | null;
  links?: { url?: string; label?: string; idioma?: string; badges?: string[] }[];
  temporadas?: {
    numero: number;
    episodios?: { numero: number; links?: { url?: string; label?: string }[] }[];
  }[];
  pendencias?: { codigo: string; mensagem: string }[];
  incompleto?: boolean;
};

export function validateCatalogItems(items: ValidateItem[]): CatalogValidateReport {
  const erros: CatalogIssue[] = [];
  const avisos: CatalogIssue[] = [];
  const refs = collectDriveRefs(items);
  const conflicts = findDriveFileConflicts(refs);

  for (const c of conflicts) {
    const tituloIds = [...new Set(c.refs.map((r: DriveRef) => r.tituloId))];
    const titulos = [...new Set(c.refs.map((r: DriveRef) => r.titulo))];
    erros.push({
      severity: 'erro',
      codigo: 'drive_id_conflito',
      tituloId: tituloIds.join(','),
      mensagem: `fileId ${c.fileId} usado por: ${titulos.join(' | ')}`,
      fileId: c.fileId,
    });
  }

  const tmdbMap = new Map<number, string[]>();
  for (const it of items) {
    const id = String(it.id);
    const titulo = String(it.titulo || id);

    if (it.titulo && titleNeedsCleaning(it.titulo)) {
      avisos.push({
        severity: 'aviso',
        codigo: 'titulo_corrigido_auto',
        tituloId: id,
        titulo,
        mensagem: 'Título com HTML, URL ou lixo de importação',
      });
    }

    if (it.tipo === 'movie' && !it.tmdbId) {
      avisos.push({
        severity: 'aviso',
        codigo: 'tmdb_ausente',
        tituloId: id,
        titulo,
        mensagem: 'Filme sem tmdbId — identificação fraca',
      });
    }

    if (it.tmdbId) {
      const list = tmdbMap.get(it.tmdbId) ?? [];
      list.push(id);
      tmdbMap.set(it.tmdbId, list);
    }

    const videoLinks = (it.links || []).filter((l) => l?.url?.includes('drive.google'));
    if (it.tipo === 'movie' && !videoLinks.length) {
      erros.push({
        severity: 'erro',
        codigo: 'link_ausente',
        tituloId: id,
        titulo,
        mensagem: 'Filme sem link de vídeo',
      });
    }

    for (const l of videoLinks) {
      const idioma = l.idioma as string | undefined;
      const inferred = inferAudioIdiomaFromLink(l.label, l.badges, l.url);
      if (
        isGenericPlaybackLabel(l.label) &&
        !idioma &&
        !inferred
      ) {
        avisos.push({
          severity: 'aviso',
          codigo: 'audio_nao_identificado',
          tituloId: id,
          titulo,
          mensagem: `Áudio não identificado (label: ${l.label || '(vazio)'})`,
        });
      }
    }
  }

  for (const [tmdbId, ids] of tmdbMap) {
    if (ids.length > 1) {
      avisos.push({
        severity: 'aviso',
        codigo: 'tmdb_duplicado',
        tituloId: ids.join(','),
        mensagem: `tmdbId ${tmdbId} repetido em ${ids.length} itens`,
      });
    }
  }

  return {
    geradoEm: new Date().toISOString(),
    totalItens: items.length,
    erros,
    avisos,
    driveConflitos: conflicts.map((c: { fileId: string; refs: DriveRef[] }) => ({
      fileId: c.fileId,
      tituloIds: [...new Set(c.refs.map((r: DriveRef) => r.tituloId))],
      titulos: [...new Set(c.refs.map((r: DriveRef) => r.titulo))],
    })),
  };
}

export function pendenciasFromValidation(
  itemId: string,
  report: CatalogValidateReport,
): CatalogPendencia[] {
  const desde = new Date().toISOString().slice(0, 10);
  const issues = [...report.erros, ...report.avisos].filter((i) =>
    i.tituloId.split(',').includes(itemId),
  );
  return issues.map((i) => ({
    codigo: i.codigo as CatalogPendencia['codigo'],
    mensagem: i.mensagem,
    desde,
  }));
}

export interface IncomingDriveConflictDetail {
  fileId: string;
  existingTituloId: string;
  existingTitulo: string;
  incomingTituloId: string;
  incomingTitulo: string;
}

function validateItemMap(items: ValidateItem[]): Map<string, ValidateItem> {
  return new Map(items.map((it) => [String(it.id), it]));
}

/**
 * Duplicata intencional do mesmo fileId — só quando verificável:
 * - mesmo tituloId (atualização do mesmo registro);
 * - mesmo título de obra (normalizado, sem sufixo SxEy);
 * - mesmo tmdbId (ambos definidos e iguais).
 */
export function isAuthorizedSharedDriveFile(
  existing: DriveRef,
  incoming: DriveRef,
  existingItem?: ValidateItem,
  incomingItem?: ValidateItem,
): boolean {
  if (existing.tituloId === incoming.tituloId) return true;
  if (isSameCatalogWorkTitle(existing.titulo, incoming.titulo)) return true;
  const et = existingItem?.tmdbId;
  const it = incomingItem?.tmdbId;
  if (et != null && it != null && et === it) return true;
  return false;
}

/** Bloqueia import se o novo item criar conflito de fileId com o acervo. */
export function findIncomingDriveConflicts(
  acervo: ValidateItem[],
  incoming: ValidateItem[],
): IncomingDriveConflictDetail[] {
  const existingRefs = collectDriveRefs(acervo);
  const incomingRefs = collectDriveRefs(incoming);
  const acervoById = validateItemMap(acervo);
  const incomingById = validateItemMap(incoming);

  const existingByFile = new Map<string, DriveRef[]>();
  for (const r of existingRefs) {
    const list = existingByFile.get(r.fileId) ?? [];
    list.push(r);
    existingByFile.set(r.fileId, list);
  }

  const seen = new Set<string>();
  const out: IncomingDriveConflictDetail[] = [];

  for (const inc of incomingRefs) {
    const existingList = existingByFile.get(inc.fileId);
    if (!existingList?.length) continue;

    const incomingItem = incomingById.get(inc.tituloId);
    for (const ex of existingList) {
      const existingItem = acervoById.get(ex.tituloId);
      if (isAuthorizedSharedDriveFile(ex, inc, existingItem, incomingItem)) continue;

      const key = `${inc.fileId}|${ex.tituloId}|${inc.tituloId}`;
      if (seen.has(key)) continue;
      seen.add(key);

      out.push({
        fileId: inc.fileId,
        existingTituloId: ex.tituloId,
        existingTitulo: ex.titulo,
        incomingTituloId: inc.tituloId,
        incomingTitulo: inc.titulo,
      });
    }
  }

  return out;
}