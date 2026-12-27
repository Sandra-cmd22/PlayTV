import { inferAudioIdiomaFromLink, isGenericPlaybackLabel } from './audioLink.js';
import { cleanCatalogTitle, titleNeedsCleaning } from './titleClean.js';
import type { CatalogPendencia } from './types.js';
import { pendenciasFromValidation, validateCatalogItems, type ValidateItem } from './validate.js';

export interface ApplySafeFixesResult {
  items: ValidateItem[];
  alterados: number;
  resumo: string[];
}

/**
 * Correções seguras in-place (sem trocar URLs do Drive nem inventar idioma).
 * - Limpa títulos sujos
 * - Marca pendências (conflitos drive, áudio, etc.)
 * - Define `idioma: "unknown"` só no link quando label é genérico (explícito no JSON)
 */
export function applySafeFixes(items: ValidateItem[]): ApplySafeFixesResult {
  const report = validateCatalogItems(items);
  const conflictIds = new Set<string>();
  for (const c of report.driveConflitos) {
    for (const id of c.tituloIds) conflictIds.add(id);
  }

  const resumo: string[] = [];
  let alterados = 0;
  const next = items.map((it) => {
    const id = String(it.id);
    let copy: ValidateItem = {
      ...it,
      links: it.links ? [...it.links.map((l: NonNullable<ValidateItem['links']>[number]) => ({ ...l }))] : [],
    };
    let itemChanged = false;

    if (it.titulo && titleNeedsCleaning(it.titulo)) {
      const cleaned = cleanCatalogTitle(it.titulo, it.tituloOriginal as string | undefined);
      if (cleaned.changed && cleaned.titulo) {
        if (!copy.tituloOriginal && cleaned.tituloOriginal) {
          copy.tituloOriginal = cleaned.tituloOriginal;
        }
        copy.titulo = cleaned.titulo;
        itemChanged = true;
        resumo.push(`título: ${it.titulo?.slice(0, 40)} → ${cleaned.titulo}`);
      }
    }

    if (copy.links) {
      copy.links = copy.links.map((l: NonNullable<ValidateItem['links']>[number]) => {
        if (!l?.url?.includes('drive.google')) return l;
        const idioma = inferAudioIdiomaFromLink(l.label, l.badges, l.url);
        if (idioma) {
          if (l.idioma !== idioma) itemChanged = true;
          return { ...l, idioma };
        }
        if (isGenericPlaybackLabel(l.label) && !l.idioma) {
          itemChanged = true;
          return { ...l, idioma: 'unknown' };
        }
        return l;
      });
    }

    const pendencias: CatalogPendencia[] = pendenciasFromValidation(id, report);
    if (conflictIds.has(id)) {
      const extra: CatalogPendencia = {
        codigo: 'link_revisar',
        mensagem: 'Conflito de fileId Drive — conferir vídeo no Drive antes de reproduzir',
        desde: new Date().toISOString().slice(0, 10),
      };
      if (!pendencias.some((p) => p.codigo === 'link_revisar')) pendencias.push(extra);
    }

    if (pendencias.length) {
      (copy as Record<string, unknown>).pendencias = pendencias;
      (copy as Record<string, unknown>).incompleto = true;
      itemChanged = true;
    }

    if (itemChanged) alterados += 1;
    return copy;
  });

  return { items: next, alterados, resumo };
}