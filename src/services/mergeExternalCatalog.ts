import {
  catalogoToValidateItems,
  findIncomingDriveConflicts,
  tituloToValidateItem,
  type IncomingDriveConflictDetail,
} from '../lib/catalogMaintenance';
import { aplicarFlagIncompleto } from '../lib/completeness';
import { createVideoLink } from '../lib/hosting';
import { pickNonEmpty } from '../lib/mediaImages';
import { normalizeFilme, normalizeSerie, parseCatalogJson } from './importExport';
import { slugify } from '../lib/slug';
import { newId } from '../lib/id';
import {
  finalizeBaseline,
  loadSyncRegistry,
  registerExternalTitle,
  saveSyncRegistry,
  type SyncRegistry,
} from './syncRegistry';
import type {
  AnyTitulo,
  CatalogoCompleto,
  Episodio,
  Filme,
  Serie,
  Temporada,
  VideoLink,
} from '../types/catalog';

export const ORIGEM_ACERVO_EXTERNO = 'acervo-externo';

export class ExternalCatalogDriveConflictError extends Error {
  readonly conflicts: IncomingDriveConflictDetail[];

  constructor(conflicts: IncomingDriveConflictDetail[]) {
    const n = conflicts.length;
    super(
      n === 1
        ? `Importação bloqueada: fileId ${conflicts[0].fileId} já pertence a «${conflicts[0].existingTitulo}»`
        : `Importação bloqueada: ${n} conflitos de fileId no Google Drive`,
    );
    this.name = 'ExternalCatalogDriveConflictError';
    this.conflicts = conflicts;
  }
}

export interface ApplyExternalCatalogMergeDeps {
  loadRegistry?: () => SyncRegistry;
  saveRegistry?: (registry: SyncRegistry) => void;
}


function toVideoLinks(raw: unknown): VideoLink[] {
  if (!Array.isArray(raw)) return [];
  const out: VideoLink[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim().startsWith('http')) {
      out.push(createVideoLink(item.trim()));
    } else if (item && typeof item === 'object' && 'url' in item) {
      const row = item as {
        url?: string;
        label?: string;
        subtitleUrl?: string;
        idioma?: string;
      };
      const url = String(row.url || '').trim();
      if (url) {
        const label = String(row.label || '').trim();
        const base = createVideoLink(url, label || undefined);
        const subtitleUrl = String(row.subtitleUrl || '').trim();
        const idioma = row.idioma;
        const withMeta = {
          ...base,
          ...(subtitleUrl ? { subtitleUrl } : {}),
          ...(idioma === 'pt-BR' || idioma === 'en' || idioma === 'unknown'
            ? { idioma }
            : {}),
        };
        out.push(withMeta);
      }
    }
  }
  return out;
}

function mergeVideoLinksByUrl(base: VideoLink[], incoming: VideoLink[]): VideoLink[] {
  const map = new Map<string, VideoLink>();
  for (const l of [...base, ...incoming]) {
    const u = l.url?.trim();
    if (!u) continue;
    const prev = map.get(u);
    if (!prev) {
      map.set(u, l);
      continue;
    }
    map.set(u, {
      ...prev,
      label: prev.label || l.label,
      subtitleUrl: prev.subtitleUrl?.trim() || l.subtitleUrl?.trim() || undefined,
    });
  }
  return Array.from(map.values());
}

function normalizeTemporadas(temporadas: Temporada[] | undefined): Temporada[] {
  if (!Array.isArray(temporadas)) return [];
  return temporadas.map((t) => ({
    ...t,
    episodios: (t.episodios || []).map((ep: Episodio) => {
      const links = toVideoLinks(ep.links);
      return {
        ...ep,
        links: links.length ? links : ep.links || [],
      };
    }),
  }));
}

function prepareRawItem(raw: Record<string, unknown>): Record<string, unknown> {
  const fonteExternaId = String(raw.id || '').trim();
  const temporadas = raw.temporadas || raw.seasons;
  return {
    ...raw,
    fonteExternaId: fonteExternaId || raw.fonteExternaId,
    origemDados: ORIGEM_ACERVO_EXTERNO,
    favorito: false,
    ...(Array.isArray(temporadas)
      ? { temporadas: normalizeTemporadas(temporadas as Temporada[]) }
      : {}),
  };
}

export function catalogFromExternalJson(text: string): CatalogoCompleto {
  const parsed = parseCatalogJson(text);
  const filmes = parsed.filmes.map((f) =>
    normalizeFilme(prepareRawItem(f as unknown as Record<string, unknown>) as Partial<Filme>),
  );
  const series = parsed.series.map((s) =>
    normalizeSerie(prepareRawItem(s as unknown as Record<string, unknown>) as Partial<Serie>),
  );
  return {
    ...parsed,
    filmes,
    series,
    meta: {
      ...parsed.meta,
      origem: ORIGEM_ACERVO_EXTERNO,
    },
  };
}

function findByFonteExternaId<T extends { id: string; fonteExternaId?: string }>(
  list: T[],
  fonteId: string,
): T | undefined {
  return list.find((t) => t.fonteExternaId === fonteId || t.id === fonteId);
}

/** Incoming com ids locais quando o título já existe (merge por fonteExternaId). */
function incomingValidateItemsForDriveCheck(
  base: CatalogoCompleto,
  incoming: CatalogoCompleto,
) {
  const baseTitulos = [...base.filmes, ...base.series];
  return [...incoming.filmes, ...incoming.series].map((item) => {
    const fonteId = item.fonteExternaId || item.id;
    const prev = findByFonteExternaId(baseTitulos, fonteId);
    const forCheck = prev ? { ...item, id: prev.id } : item;
    return tituloToValidateItem(forCheck);
  });
}

export function detectIncomingDriveConflicts(
  base: CatalogoCompleto,
  incoming: CatalogoCompleto,
): IncomingDriveConflictDetail[] {
  return findIncomingDriveConflicts(
    catalogoToValidateItems(base),
    incomingValidateItemsForDriveCheck(base, incoming),
  );
}

function mergeFilmeExternal(base: Filme, incoming: Filme): Filme {
  return aplicarFlagIncompleto({
    ...base,
    titulo: pickNonEmpty(incoming.titulo, base.titulo) || base.titulo,
    tituloOriginal: pickNonEmpty(incoming.tituloOriginal, base.tituloOriginal),
    sinopse: pickNonEmpty(incoming.sinopse, base.sinopse),
    capa: pickNonEmpty(incoming.capa, base.capa),
    imagemFundo: pickNonEmpty(incoming.imagemFundo, base.imagemFundo),
    generos: incoming.generos.length ? incoming.generos : base.generos,
    links: mergeVideoLinksByUrl(base.links, incoming.links || []),
    ano: incoming.ano ?? base.ano,
    nota: incoming.nota ?? base.nota,
    tmdbId: incoming.tmdbId ?? base.tmdbId,
    duracaoMin: incoming.duracaoMin ?? base.duracaoMin,
    fonteExternaId: base.fonteExternaId || incoming.fonteExternaId,
    favorito: base.favorito,
    origemDados: [base.origemDados, incoming.origemDados].filter(Boolean).join('+'),
    criadoEm: base.criadoEm,
    atualizadoEm: new Date().toISOString(),
    id: base.id,
    tipo: 'movie',
  });
}

function mergeSerieExternal(base: Serie, incoming: Serie): Serie {
  return aplicarFlagIncompleto({
    ...base,
    titulo: pickNonEmpty(incoming.titulo, base.titulo) || base.titulo,
    sinopse: pickNonEmpty(incoming.sinopse, base.sinopse),
    capa: pickNonEmpty(incoming.capa, base.capa),
    imagemFundo: pickNonEmpty(incoming.imagemFundo, base.imagemFundo),
    generos: incoming.generos.length ? incoming.generos : base.generos,
    links: mergeVideoLinksByUrl(base.links, incoming.links || []),
    temporadas: incoming.temporadas?.length ? incoming.temporadas : base.temporadas,
    ano: incoming.ano ?? base.ano,
    tmdbId: incoming.tmdbId ?? base.tmdbId,
    fonteExternaId: base.fonteExternaId || incoming.fonteExternaId,
    favorito: base.favorito,
    origemDados: [base.origemDados, incoming.origemDados].filter(Boolean).join('+'),
    criadoEm: base.criadoEm,
    atualizadoEm: new Date().toISOString(),
    id: base.id,
    tipo: 'series',
  });
}

function mergeExternalIntoCatalog(
  base: CatalogoCompleto,
  incoming: CatalogoCompleto,
  registry: SyncRegistry,
): { catalog: CatalogoCompleto; registry: SyncRegistry } {
  let reg = registry;
  const filmesMap = new Map(base.filmes.map((f) => [f.id, f]));
  const seriesMap = new Map(base.series.map((s) => [s.id, s]));

  for (const item of incoming.filmes) {
    const fonteId = item.fonteExternaId || item.id;
    const prev = findByFonteExternaId([...filmesMap.values()], fonteId);
    const merged = prev
      ? mergeFilmeExternal(prev, { ...item, id: prev.id, fonteExternaId: fonteId })
      : { ...item, id: fonteId, fonteExternaId: fonteId };
    reg = registerExternalTitle(reg, fonteId, merged.id);
    filmesMap.set(merged.id, merged);
  }

  for (const item of incoming.series) {
    const fonteId = item.fonteExternaId || item.id;
    const prev = findByFonteExternaId([...seriesMap.values()], fonteId);
    const merged = prev
      ? mergeSerieExternal(prev, { ...item, id: prev.id, fonteExternaId: fonteId })
      : { ...item, id: fonteId, fonteExternaId: fonteId };
    reg = registerExternalTitle(reg, fonteId, merged.id);
    seriesMap.set(merged.id, merged);
  }

  reg = finalizeBaseline(reg);

  const generoMap = new Map(base.generos.map((g) => [g.slug, g]));
  for (const t of [...incoming.filmes, ...incoming.series]) {
    for (const nome of t.generos || []) {
      const slug = slugify(nome);
      if (!generoMap.has(slug)) {
        generoMap.set(slug, { id: newId('gen'), nome, slug });
      }
    }
  }

  const mergedCatalog: CatalogoCompleto = {
    ...base,
    meta: {
      ...base.meta,
      atualizadoEm: new Date().toISOString(),
      origem: [base.meta.origem, 'sync-acervo-externo'].filter(Boolean).join('+'),
    },
    generos: Array.from(generoMap.values()).sort((a, b) =>
      a.nome.localeCompare(b.nome, 'pt-BR'),
    ),
    filmes: Array.from(filmesMap.values()),
    series: Array.from(seriesMap.values()),
  };

  return { catalog: mergedCatalog, registry: reg };
}

export function applyExternalCatalogMerge(
  base: CatalogoCompleto,
  externalJson: string,
  deps?: ApplyExternalCatalogMergeDeps,
): { catalog: CatalogoCompleto; registry: SyncRegistry; changed: boolean } {
  const loadRegistry = deps?.loadRegistry ?? loadSyncRegistry;
  const saveRegistry = deps?.saveRegistry ?? saveSyncRegistry;

  const incoming = catalogFromExternalJson(externalJson);
  const conflicts = detectIncomingDriveConflicts(base, incoming);
  if (conflicts.length > 0) {
    throw new ExternalCatalogDriveConflictError(conflicts);
  }

  const registry = loadRegistry();
  const sigBefore = signatureCatalog(base);
  const { catalog, registry: nextReg } = mergeExternalIntoCatalog(base, incoming, registry);
  saveRegistry(nextReg);
  const changed = signatureCatalog(catalog) !== sigBefore;
  return { catalog, registry: nextReg, changed };
}

function signatureCatalog(cat: CatalogoCompleto): string {
  const ids = [...cat.filmes, ...cat.series]
    .map((t) => `${t.id}:${t.atualizadoEm}`)
    .sort()
    .join('|');
  return `${cat.filmes.length}+${cat.series.length}:${ids.slice(0, 4000)}`;
}

export function tituloFromAcervoExterno(t: AnyTitulo): boolean {
  return Boolean(
    t.fonteExternaId ||
      (t.origemDados && t.origemDados.includes(ORIGEM_ACERVO_EXTERNO)),
  );
}