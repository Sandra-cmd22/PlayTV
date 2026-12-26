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

function toVideoLinks(raw: unknown): VideoLink[] {
  if (!Array.isArray(raw)) return [];
  const out: VideoLink[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim().startsWith('http')) {
      out.push(createVideoLink(item.trim()));
    } else if (item && typeof item === 'object' && 'url' in item) {
      const url = String((item as { url?: string }).url || '').trim();
      if (url) {
        const label = String((item as { label?: string }).label || '').trim();
        out.push(createVideoLink(url, label || undefined));
      }
    }
  }
  return out;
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

function mergeFilmeExternal(base: Filme, incoming: Filme): Filme {
  return aplicarFlagIncompleto({
    ...base,
    titulo: pickNonEmpty(incoming.titulo, base.titulo) || base.titulo,
    tituloOriginal: pickNonEmpty(incoming.tituloOriginal, base.tituloOriginal),
    sinopse: pickNonEmpty(incoming.sinopse, base.sinopse),
    capa: pickNonEmpty(incoming.capa, base.capa),
    imagemFundo: pickNonEmpty(incoming.imagemFundo, base.imagemFundo),
    generos: incoming.generos.length ? incoming.generos : base.generos,
    links: incoming.links?.length ? incoming.links : base.links,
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
    links: incoming.links?.length ? incoming.links : base.links,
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
): { catalog: CatalogoCompleto; registry: SyncRegistry; changed: boolean } {
  const incoming = catalogFromExternalJson(externalJson);
  const registry = loadSyncRegistry();
  const sigBefore = signatureCatalog(base);
  const { catalog, registry: nextReg } = mergeExternalIntoCatalog(base, incoming, registry);
  saveSyncRegistry(nextReg);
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