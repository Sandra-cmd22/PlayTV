import { aplicarFlagIncompleto } from '../lib/completeness';
import { createVideoLink } from '../lib/hosting';
import { newId } from '../lib/id';
import {
  parseTmdbId,
  pickBackdropFromRaw,
  pickNonEmpty,
  pickPosterFromRaw,
  resolveBackdropImage,
  resolvePosterImage,
} from '../lib/mediaImages';
import { acervoMediaTypeOrigem, resolveCatalogMediaTipo } from '../lib/acervoMediaTipo';
import { normalizeLinksArray, parseLinksFromRaw, parseTemporadasFromRaw } from '../lib/playLinks';
import { slugify } from '../lib/slug';
import type { VideoLink } from '../types/catalog';
import type {
  CatalogoCompleto,
  Episodio,
  Filme,
  Genero,
  MediaTipo,
  Serie,
  Temporada,
} from '../types/catalog';

function parseGeneros(raw?: string | string[]): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (!raw?.trim()) return [];
  return raw
    .split(/[;,|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseGenerosFromRaw(raw: Record<string, unknown>): string[] {
  const g = raw.generos ?? raw.genero ?? raw.genres;
  if (Array.isArray(g)) {
    return g
      .map((x) => (typeof x === 'string' ? x : (x as { name?: string })?.name || ''))
      .filter(Boolean);
  }
  if (typeof g === 'string') return parseGeneros(g);
  return [];
}

function nowIso(): string {
  return new Date().toISOString();
}

function asRawRecord(raw: Partial<Filme> | Partial<Serie>): Record<string, unknown> {
  return raw as Record<string, unknown>;
}

export function catalogTipoStats(catalog: CatalogoCompleto): {
  filmes: number;
  series: number;
  total: number;
} {
  return {
    filmes: catalog.filmes.length,
    series: catalog.series.length,
    total: catalog.filmes.length + catalog.series.length,
  };
}

export function withCatalogTipoStats(catalog: CatalogoCompleto): CatalogoCompleto {
  const stats = catalogTipoStats(catalog);
  return {
    ...catalog,
    meta: {
      ...catalog.meta,
      contagemFilmes: stats.filmes,
      contagemSeries: stats.series,
      titulosCatalogo: stats.total,
      atualizadoEm: nowIso(),
    },
  };
}

function normalizeTemporadasFromRaw(raw: Partial<Serie> & Record<string, unknown>): Temporada[] {
  const fromRaw = (raw.temporadas || raw.seasons || []) as Temporada[];
  if (fromRaw.length > 0) {
    return fromRaw.map((temp) => ({
      ...temp,
      episodios: (temp.episodios || []).map((ep) => ({
        ...ep,
        links: normalizeLinksArray(ep.links),
      })),
    }));
  }
  return parseTemporadasFromRaw(raw);
}

function mergeLinks(base: VideoLink[], incoming: VideoLink[]): VideoLink[] {
  const seen = new Set<string>();
  const out: VideoLink[] = [];
  for (const l of [...base, ...incoming]) {
    const url = l?.url?.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(l);
  }
  return out;
}

export function normalizeFilme(raw: Partial<Filme> & Record<string, unknown>): Filme {
  const rec = asRawRecord(raw);
  const ts = nowIso();
  const capaResolved = pickPosterFromRaw(rec);
  const fundoResolved = pickBackdropFromRaw(rec);
  const generos = raw.generos?.length ? raw.generos : parseGenerosFromRaw(rec);

  return aplicarFlagIncompleto({
    id: String(raw.id || newId('filme')),
    tipo: 'movie',
    titulo: String(raw.titulo || raw.title || raw.nome || raw.name || 'Sem título').trim(),
    tituloOriginal: pickNonEmpty(
      raw.tituloOriginal || (raw.originalTitle as string) || (raw.original_title as string),
      undefined,
    ),
    sinopse: pickNonEmpty(raw.sinopse || (raw.overview as string) || (raw.resumo as string), undefined),
    capa:
      pickNonEmpty(capaResolved, raw.capa ? resolvePosterImage(raw.capa) || String(raw.capa) : '') ||
      undefined,
    imagemFundo:
      pickNonEmpty(
        fundoResolved,
        raw.imagemFundo ? resolveBackdropImage(raw.imagemFundo) || String(raw.imagemFundo) : '',
      ) || undefined,
    ano: raw.ano ?? (Number(rec.year || rec.ano) || undefined),
    generos,
    duracaoMin: raw.duracaoMin ?? (Number(rec.duracao || rec.duration || rec.runtime) || undefined),
    nota: raw.nota ?? (Number(rec.voteAverage ?? rec.vote_average ?? rec.nota) || undefined),
    tmdbId: raw.tmdbId ?? parseTmdbId(rec),
    fonteMediaTipo: 'movie',
    mediaTypeOrigem: acervoMediaTypeOrigem(rec),
    links: parseLinksFromRaw(rec, normalizeLinksArray(raw.links)),
    favorito: Boolean(raw.favorito),
    fonteExternaId: raw.fonteExternaId ? String(raw.fonteExternaId) : undefined,
    origemDados: raw.origemDados || 'import',
    criadoEm: raw.criadoEm || ts,
    atualizadoEm: raw.atualizadoEm || ts,
  });
}

export function normalizeSerie(raw: Partial<Serie> & Record<string, unknown>): Serie {
  const rec = asRawRecord(raw);
  const ts = nowIso();
  const capaResolved = pickPosterFromRaw(rec);
  const fundoResolved = pickBackdropFromRaw(rec);
  const generos = raw.generos?.length ? raw.generos : parseGenerosFromRaw(rec);

  return aplicarFlagIncompleto({
    id: String(raw.id || newId('serie')),
    tipo: 'series',
    titulo: String(raw.titulo || raw.title || raw.nome || raw.name || 'Sem título').trim(),
    tituloOriginal: pickNonEmpty(
      raw.tituloOriginal || (raw.originalTitle as string) || (raw.original_title as string),
      undefined,
    ),
    sinopse: pickNonEmpty(raw.sinopse || (raw.overview as string), undefined),
    capa:
      pickNonEmpty(capaResolved, raw.capa ? resolvePosterImage(raw.capa) || String(raw.capa) : '') ||
      undefined,
    imagemFundo:
      pickNonEmpty(
        fundoResolved,
        raw.imagemFundo ? resolveBackdropImage(raw.imagemFundo) || String(raw.imagemFundo) : '',
      ) || undefined,
    ano: raw.ano ?? (Number(rec.year || rec.ano) || undefined),
    generos,
    duracaoMin: raw.duracaoMin,
    nota: raw.nota ?? (Number(rec.voteAverage ?? rec.vote_average) || undefined),
    tmdbId: raw.tmdbId ?? parseTmdbId(rec),
    fonteMediaTipo: 'series',
    mediaTypeOrigem: acervoMediaTypeOrigem(rec),
    links: parseLinksFromRaw(rec, normalizeLinksArray(raw.links)),
    temporadas: normalizeTemporadasFromRaw(raw),
    favorito: Boolean(raw.favorito),
    fonteExternaId: raw.fonteExternaId ? String(raw.fonteExternaId) : undefined,
    origemDados: raw.origemDados || 'import',
    criadoEm: raw.criadoEm || ts,
    atualizadoEm: raw.atualizadoEm || ts,
  });
}

function mergeFilme(base: Filme, incoming: Filme): Filme {
  return aplicarFlagIncompleto({
    ...base,
    ...incoming,
    id: base.id,
    criadoEm: base.criadoEm,
    capa: pickNonEmpty(incoming.capa, base.capa),
    imagemFundo: pickNonEmpty(incoming.imagemFundo, base.imagemFundo),
    sinopse: pickNonEmpty(incoming.sinopse, base.sinopse),
    titulo: pickNonEmpty(incoming.titulo, base.titulo) || base.titulo,
    tituloOriginal: pickNonEmpty(incoming.tituloOriginal, base.tituloOriginal),
    generos: incoming.generos.length ? incoming.generos : base.generos,
    links: mergeLinks(base.links, incoming.links),
    favorito: incoming.favorito || base.favorito,
    tmdbId: incoming.tmdbId ?? base.tmdbId,
    ano: incoming.ano ?? base.ano,
    nota: incoming.nota ?? base.nota,
    duracaoMin: incoming.duracaoMin ?? base.duracaoMin,
    origemDados: [base.origemDados, incoming.origemDados].filter(Boolean).join('+'),
    mediaTypeOrigem:
      pickNonEmpty(incoming.mediaTypeOrigem, base.mediaTypeOrigem) || base.mediaTypeOrigem,
    fonteExternaId: base.fonteExternaId || incoming.fonteExternaId,
    tipo: 'movie',
    fonteMediaTipo: 'movie',
    atualizadoEm: nowIso(),
  });
}

function mergeSerie(base: Serie, incoming: Serie): Serie {
  return aplicarFlagIncompleto({
    ...base,
    ...incoming,
    id: base.id,
    criadoEm: base.criadoEm,
    capa: pickNonEmpty(incoming.capa, base.capa),
    imagemFundo: pickNonEmpty(incoming.imagemFundo, base.imagemFundo),
    sinopse: pickNonEmpty(incoming.sinopse, base.sinopse),
    titulo: pickNonEmpty(incoming.titulo, base.titulo) || base.titulo,
    generos: incoming.generos.length ? incoming.generos : base.generos,
    links: mergeLinks(base.links || [], incoming.links || []),
    temporadas: incoming.temporadas.length ? incoming.temporadas : base.temporadas,
    favorito: incoming.favorito || base.favorito,
    tmdbId: incoming.tmdbId ?? base.tmdbId,
    mediaTypeOrigem:
      pickNonEmpty(incoming.mediaTypeOrigem, base.mediaTypeOrigem) || base.mediaTypeOrigem,
    fonteExternaId: base.fonteExternaId || incoming.fonteExternaId,
    tipo: 'series',
    fonteMediaTipo: 'series',
    atualizadoEm: nowIso(),
  });
}

export { resolveCatalogMediaTipo } from '../lib/acervoMediaTipo';

function findByTmdbId<T extends { id: string; tmdbId?: number }>(
  map: Map<string, T>,
  tmdbId?: number,
): T | undefined {
  if (!tmdbId) return undefined;
  for (const item of map.values()) {
    if (item.tmdbId === tmdbId) return item;
  }
  return undefined;
}

export function mergeCatalog(
  base: CatalogoCompleto,
  incoming: CatalogoCompleto,
  origem = 'import-json',
): CatalogoCompleto {
  const byIdFilme = new Map(base.filmes.map((f) => [f.id, f]));
  const byIdSerie = new Map(base.series.map((s) => [s.id, s]));

  incoming.filmes.forEach((incomingFilme) => {
    let prev = byIdFilme.get(incomingFilme.id);
    if (!prev && incomingFilme.tmdbId) {
      const match = findByTmdbId(byIdFilme, incomingFilme.tmdbId);
      if (match) {
        prev = match;
        incomingFilme = { ...incomingFilme, id: match.id };
      }
    }
    byIdFilme.set(incomingFilme.id, prev ? mergeFilme(prev, incomingFilme) : incomingFilme);
  });

  incoming.series.forEach((incomingSerie) => {
    let prev = byIdSerie.get(incomingSerie.id);
    if (!prev && incomingSerie.tmdbId) {
      const match = findByTmdbId(byIdSerie, incomingSerie.tmdbId);
      if (match) {
        prev = match;
        incomingSerie = { ...incomingSerie, id: match.id };
      }
    }
    byIdSerie.set(incomingSerie.id, prev ? mergeSerie(prev, incomingSerie) : incomingSerie);
  });

  const generoMap = new Map(base.generos.map((g) => [g.slug, g]));
  incoming.generos.forEach((g) => {
    if (!generoMap.has(g.slug)) generoMap.set(g.slug, g);
  });

  return {
    meta: {
      version: base.meta.version,
      atualizadoEm: nowIso(),
      origem,
    },
    generos: Array.from(generoMap.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    filmes: Array.from(byIdFilme.values()),
    series: Array.from(byIdSerie.values()),
  };
}

export function parseCatalogJson(text: string): CatalogoCompleto {
  const parsed = JSON.parse(text) as unknown;
  if (Array.isArray(parsed)) {
    const filmes: Filme[] = [];
    const series: Serie[] = [];
    parsed.forEach((item) => {
      const row = item as Record<string, unknown>;
      if (resolveCatalogMediaTipo(row) === 'series') {
        series.push(normalizeSerie(row as Partial<Serie>));
      } else {
        filmes.push(normalizeFilme(row as Partial<Filme>));
      }
    });
    return withCatalogTipoStats({
      meta: { version: 1, atualizadoEm: nowIso(), origem: 'import-json-array' },
      generos: [],
      filmes,
      series,
    });
  }
  const obj = parsed as Partial<CatalogoCompleto> & Record<string, unknown>;
  const bucketItems = [
    ...((obj.filmes || []) as unknown[]),
    ...((obj.series || []) as unknown[]),
    ...((obj.items || []) as unknown[]),
    ...((obj.titulos || []) as unknown[]),
  ];
  if (bucketItems.length > 0) {
    const filmes: Filme[] = [];
    const series: Serie[] = [];
    const seen = new Set<string>();
    for (const item of bucketItems) {
      const row = item as Record<string, unknown>;
      const id = String(row.id || '').trim();
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      if (resolveCatalogMediaTipo(row) === 'series') {
        series.push(normalizeSerie(row as Partial<Serie>));
      } else {
        filmes.push(normalizeFilme(row as Partial<Filme>));
      }
    }
    return withCatalogTipoStats({
      meta: (obj.meta as CatalogoCompleto['meta']) || {
        version: 1,
        atualizadoEm: nowIso(),
        origem: 'import-json',
      },
      generos: (obj.generos || []) as Genero[],
      filmes,
      series,
    });
  }
  const filmes: Filme[] = [];
  const series: Serie[] = [];
  const seenIds = new Set<string>();
  const legacyRows = [...((obj.filmes || []) as unknown[]), ...((obj.series || []) as unknown[])];
  for (const item of legacyRows) {
    const row = item as Record<string, unknown>;
    const id = String(row.id || '').trim();
    if (id && seenIds.has(id)) continue;
    if (id) seenIds.add(id);
    if (resolveCatalogMediaTipo(row) === 'series') {
      series.push(normalizeSerie(row as Partial<Serie>));
    } else {
      filmes.push(normalizeFilme(row as Partial<Filme>));
    }
  }
  return withCatalogTipoStats({
    meta: (obj.meta as CatalogoCompleto['meta']) || {
      version: 1,
      atualizadoEm: nowIso(),
      origem: 'import-json',
    },
    generos: (obj.generos || []) as Genero[],
    filmes,
    series,
  });
}

/** CSV com capa/backdrop opcionais */
export function parseCatalogCsv(text: string): CatalogoCompleto {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV precisa de cabeçalho e ao menos uma linha de dados');
  }

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (name: string) => header.indexOf(name);

  const filmesMap = new Map<string, Filme>();
  const seriesMap = new Map<string, Serie>();

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const get = (name: string) => {
      const j = idx(name);
      return j >= 0 ? (cols[j] || '').trim() : '';
    };

    const tipoRaw = get('tipo') || get('type') || 'movie';
    const tipo: MediaTipo = /serie|tv|series/i.test(tipoRaw) ? 'series' : 'movie';
    const id = get('id') || newId(tipo === 'movie' ? 'filme' : 'serie');
    const titulo = get('titulo') || get('title') || 'Sem título';
    const tituloOriginal = get('titulo_original') || get('original_title') || '';
    const sinopse = get('sinopse') || get('overview') || '';
    const ano = Number(get('ano') || get('year')) || undefined;
    const generos = parseGeneros(get('generos') || get('genres'));
    const tmdbId = Number(get('tmdb_id') || get('tmdbid')) || undefined;
    const linkUrl = get('link_url') || get('url') || '';
    const linkLabel = get('link_label') || get('label') || '';
    const favorito = /^(1|true|sim|yes)$/i.test(get('favorito') || get('favorite') || '');
    const temporada = Number(get('temporada') || get('season')) || 1;
    const episodio = Number(get('episodio') || get('episode')) || 1;
    const capaRaw =
      get('capa') ||
      get('poster_url') ||
      get('posterurl') ||
      get('poster_path') ||
      '';
    const fundoRaw =
      get('imagem_fundo') ||
      get('backdrop_url') ||
      get('backdropurl') ||
      '';

    const imageRec: Record<string, unknown> = {
      capa: capaRaw,
      posterUrl: capaRaw,
      imagemFundo: fundoRaw,
      backdropUrl: fundoRaw,
    };

    if (tipo === 'movie') {
      let filme = filmesMap.get(id);
      if (!filme) {
        filme = normalizeFilme({
          id,
          titulo,
          tituloOriginal: tituloOriginal || undefined,
          sinopse: sinopse || undefined,
          ano,
          generos,
          tmdbId,
          favorito,
          origemDados: 'import-csv',
          links: [],
          ...imageRec,
        });
        filmesMap.set(id, filme);
      } else if (capaRaw || fundoRaw) {
        filmesMap.set(
          id,
          normalizeFilme({
            ...filme,
            ...imageRec,
            capa: pickNonEmpty(pickPosterFromRaw(imageRec), filme.capa),
            imagemFundo: pickNonEmpty(pickBackdropFromRaw(imageRec), filme.imagemFundo),
          }),
        );
      }
      filme = filmesMap.get(id)!;
      if (linkUrl) {
        filme.links = mergeLinks(filme.links, [createVideoLink(linkUrl, linkLabel || 'Assistir')]);
        filme.atualizadoEm = nowIso();
      }
    } else {
      let serie = seriesMap.get(id);
      if (!serie) {
        serie = normalizeSerie({
          id,
          titulo,
          tituloOriginal: tituloOriginal || undefined,
          sinopse: sinopse || undefined,
          ano,
          generos,
          tmdbId,
          favorito,
          origemDados: 'import-csv',
          temporadas: [],
          links: [],
          ...imageRec,
        });
        seriesMap.set(id, serie);
      }
      serie = seriesMap.get(id)!;
      if (linkUrl) {
        let temp = serie.temporadas.find((t) => t.numero === temporada);
        if (!temp) {
          temp = { numero: temporada, episodios: [] };
          serie.temporadas.push(temp);
        }
        let ep = temp.episodios.find((e) => e.numero === episodio);
        if (!ep) {
          ep = { numero: episodio, links: [] };
          temp.episodios.push(ep);
        }
        ep.links = mergeLinks(ep.links, [
          createVideoLink(linkUrl, linkLabel || `T${temporada}E${episodio}`),
        ]);
        serie.temporadas.sort((a, b) => a.numero - b.numero);
        temp.episodios.sort((a, b) => a.numero - b.numero);
        serie.atualizadoEm = nowIso();
      }
    }
  }

  const generosSet = new Set<string>();
  filmesMap.forEach((f) => f.generos.forEach((g) => generosSet.add(g)));
  seriesMap.forEach((s) => s.generos.forEach((g) => generosSet.add(g)));
  const generos: Genero[] = Array.from(generosSet).map((nome) => ({
    id: `gen_${slugify(nome)}`,
    nome,
    slug: slugify(nome),
  }));

  return {
    meta: { version: 1, atualizadoEm: nowIso(), origem: 'import-csv' },
    generos,
    filmes: Array.from(filmesMap.values()).map((f) => aplicarFlagIncompleto(f)),
    series: Array.from(seriesMap.values()).map((s) => aplicarFlagIncompleto(s)),
  };
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

export function ensureGeneroFromNome(catalog: CatalogoCompleto, nome: string): Genero {
  const slug = slugify(nome);
  const existente = catalog.generos.find((g) => g.slug === slug);
  if (existente) return existente;
  const novo: Genero = { id: newId('gen'), nome, slug };
  catalog.generos.push(novo);
  return novo;
}

export function criarFilmeVazio(): Filme {
  return normalizeFilme({ titulo: 'Novo filme', origemDados: 'manual' });
}

export function criarSerieVazia(): Serie {
  return normalizeSerie({
    titulo: 'Nova série',
    origemDados: 'manual',
    temporadas: [{ numero: 1, episodios: [{ numero: 1, links: [] }] }],
  });
}

export function upsertTemporada(serie: Serie, numero: number): Temporada {
  let t = serie.temporadas.find((x) => x.numero === numero);
  if (!t) {
    t = { numero, episodios: [] };
    serie.temporadas.push(t);
    serie.temporadas.sort((a, b) => a.numero - b.numero);
  }
  return t;
}

export function upsertEpisodio(temp: Temporada, numero: number): Episodio {
  let ep = temp.episodios.find((x) => x.numero === numero);
  if (!ep) {
    ep = { numero, links: [] };
    temp.episodios.push(ep);
    temp.episodios.sort((a, b) => a.numero - b.numero);
  }
  return ep;
}

/** Separa filmes e séries pelo tipo inferido (evita tudo na lista errada após import). */
export function repartitionCatalogByMediaTipo(catalog: CatalogoCompleto): CatalogoCompleto {
  const byId = new Map<string, Filme | Serie>();
  for (const f of catalog.filmes) {
    byId.set(f.id, f);
  }
  for (const s of catalog.series) {
    if (!byId.has(s.id)) byId.set(s.id, s);
  }

  const filmes: Filme[] = [];
  const series: Serie[] = [];

  for (const item of byId.values()) {
    const rec = item as unknown as Record<string, unknown>;
    if (item.mediaTypeOrigem?.toLowerCase() === 'tv') {
      rec.mediaType = 'tv';
    } else if (item.mediaTypeOrigem?.toLowerCase() === 'movie') {
      rec.mediaType = 'movie';
    }
    if (resolveCatalogMediaTipo(rec) === 'series') {
      series.push(normalizeSerie(item as Partial<Serie>));
    } else {
      filmes.push(normalizeFilme(item as Partial<Filme>));
    }
  }

  return withCatalogTipoStats({
    ...catalog,
    filmes,
    series,
  });
}

/** Reaplica aliases de capa/fundo em registros já salvos. */
export function migrateCatalogMediaFields(catalog: CatalogoCompleto): CatalogoCompleto {
  const repartitioned = repartitionCatalogByMediaTipo(catalog);
  return withCatalogTipoStats({
    ...repartitioned,
    filmes: repartitioned.filmes.map((f) => normalizeFilme(f as Partial<Filme>)),
    series: repartitioned.series.map((s) => normalizeSerie(s as Partial<Serie>)),
  });
}