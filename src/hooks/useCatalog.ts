import { useCallback, useEffect, useMemo, useState } from 'react';
import { aplicarFlagIncompleto } from '../lib/completeness';
import { createVideoLink } from '../lib/hosting';
import { pickNonEmpty, posterForTitulo } from '../lib/mediaImages';
import { matchesGenero, matchesQuery, sortTitulos } from '../lib/search';
import {
  CATALOG_SYNC_INTERVAL_MS,
  syncExternalCatalog,
  type CatalogSyncResult,
} from '../services/catalogSync';
import { invalidateBrowseLayoutCache } from '../tv/cache/browseCache';
import {
  bootstrapCatalog,
  catalogoVazio,
  downloadJson,
  loadCatalogFromStorage,
  reloadCatalogFromAcervo,
  saveCatalogToStorage,
  splitExports,
} from '../services/catalogStorage';
import {
  getRecentLocalIds,
  loadSyncRegistry,
  type SyncRegistry,
} from '../services/syncRegistry';
import {
  criarFilmeVazio,
  criarSerieVazia,
  mergeCatalog,
  migrateCatalogMediaFields,
  parseCatalogCsv,
  parseCatalogJson,
} from '../services/importExport';
import {
  backdropUrl,
  durationFromTmdb,
  fetchTmdbDetails,
  posterUrl,
  tmdbConfigured,
  tituloFromTmdb,
  tituloOriginalFromTmdb,
  yearFromTmdb,
} from '../services/tmdb';
import {
  enrichCatalogFromTmdb,
  type EnrichProgress,
} from '../services/tmdbEnrich';
import { classifyCatalogWithTmdb } from '../services/tmdbClassify';
import type {
  AnyTitulo,
  AppView,
  CatalogoCompleto,
  Filme,
  MediaTipo,
  Serie,
  VideoLink,
} from '../types/catalog';

function readInitialCatalog(): CatalogoCompleto {
  return loadCatalogFromStorage() ?? catalogoVazio();
}

export function useCatalog() {
  const [catalog, setCatalog] = useState<CatalogoCompleto | null>(readInitialCatalog);
  const [loading] = useState(false);
  const [view, setView] = useState<AppView>('inicio');
  const [query, setQuery] = useState('');
  const [generoSlug, setGeneroSlug] = useState<string | null>(null);
  const [somenteIncompletos, setSomenteIncompletos] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AnyTitulo | null>(null);
  const [enrichProgress, setEnrichProgress] = useState<EnrichProgress | null>(null);
  const [enrichBusy, setEnrichBusy] = useState(false);
  const [syncRegistry, setSyncRegistry] = useState<SyncRegistry>(() => loadSyncRegistry());

  useEffect(() => {
    let cancelled = false;

    const runRemoteSync = async (cat: CatalogoCompleto): Promise<CatalogSyncResult> => {
      const sync = await syncExternalCatalog(cat);
      if (!cancelled) setSyncRegistry(loadSyncRegistry());
      if (sync.updated && sync.catalog) {
        invalidateBrowseLayoutCache();
        saveCatalogToStorage(sync.catalog);
      }
      return sync;
    };

    const normalizeCat = (raw: CatalogoCompleto): CatalogoCompleto => {
      const migrated = migrateCatalogMediaFields(raw);
      return {
        ...migrated,
        filmes: migrated.filmes.map((f) => aplicarFlagIncompleto(f)),
        series: migrated.series.map((s) => aplicarFlagIncompleto(s)),
      };
    };

    const persistSafe = (next: CatalogoCompleto) => {
      try {
        saveCatalogToStorage(next);
      } catch {
        /* quota / storage cheio */
      }
    };

    (async () => {
      let cat: CatalogoCompleto;
      try {
        if (import.meta.env.VITE_CATALOG_FROM_ACERVO === '1') {
          cat = normalizeCat(await reloadCatalogFromAcervo());
        } else {
          cat = normalizeCat(await bootstrapCatalog());
        }
      } catch {
        cat = normalizeCat(readInitialCatalog());
      }
      if (cancelled) return;
      setCatalog(cat);

      const runBackground = async () => {
        try {
          const sync = await runRemoteSync(cat);
          if (cancelled) return;
          if (sync.updated && sync.catalog) {
            cat = normalizeCat(sync.catalog);
            setCatalog(cat);
            persistSafe(cat);
            try {
              cat = normalizeCat(await classifyCatalogWithTmdb(cat));
              persistSafe(cat);
              if (!cancelled) setCatalog(cat);
            } catch {
              /* classificação só após catálogo novo */
            }
          }
        } catch {
          /* sync opcional */
        }
        if (cancelled) return;

        const precisaImagens = [...cat.filmes, ...cat.series].some(
          (t) =>
            t.tmdbId &&
            !posterForTitulo(t as AnyTitulo & Record<string, unknown>)?.trim(),
        );

        if (precisaImagens && tmdbConfigured() && !cancelled) {
          setEnrichBusy(true);
          setEnrichProgress({ done: 0, total: 0, errors: [] });
          try {
            const enriched = normalizeCat(
              await enrichCatalogFromTmdb(cat, (p) => {
                if (!cancelled) setEnrichProgress(p);
              }),
            );
            persistSafe(enriched);
            if (!cancelled) setCatalog(enriched);
          } catch {
            /* mantém catálogo sem enriquecer */
          } finally {
            if (!cancelled) setEnrichBusy(false);
          }
        }
      };

      void runBackground();
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const tick = async () => {
      const current = loadCatalogFromStorage();
      if (!current) return;
      const sync = await syncExternalCatalog(current);
      setSyncRegistry(loadSyncRegistry());
      if (sync.updated && sync.catalog) {
        invalidateBrowseLayoutCache();
        saveCatalogToStorage(sync.catalog);
        setCatalog(sync.catalog);
      }
    };
    const id = window.setInterval(tick, CATALOG_SYNC_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  const persist = useCallback((next: CatalogoCompleto) => {
    const migrated = migrateCatalogMediaFields(next);
    const normalized: CatalogoCompleto = {
      ...migrated,
      filmes: migrated.filmes.map((f) => aplicarFlagIncompleto(f)),
      series: migrated.series.map((s) => aplicarFlagIncompleto(s)),
    };
    saveCatalogToStorage(normalized);
    setCatalog(normalized);
  }, []);

  const todosTitulos = useMemo(() => {
    if (!catalog) return [];
    return sortTitulos([...catalog.filmes, ...catalog.series]);
  }, [catalog]);

  const filmesFiltrados = useMemo(() => {
    if (!catalog) return [];
    return sortTitulos(
      catalog.filmes.filter(
        (f) =>
          matchesQuery(f, query) &&
          matchesGenero(f, generoSlug) &&
          (!somenteIncompletos || f.incompleto),
      ),
    );
  }, [catalog, query, generoSlug, somenteIncompletos]);

  const seriesFiltradas = useMemo(() => {
    if (!catalog) return [];
    return sortTitulos(
      catalog.series.filter(
        (s) =>
          matchesQuery(s, query) &&
          matchesGenero(s, generoSlug) &&
          (!somenteIncompletos || s.incompleto),
      ),
    );
  }, [catalog, query, generoSlug, somenteIncompletos]);

  const favoritos = useMemo(
    () => todosTitulos.filter((t) => t.favorito && matchesQuery(t, query)),
    [todosTitulos, query],
  );

  const incompletos = useMemo(() => todosTitulos.filter((t) => t.incompleto), [todosTitulos]);

  const recentementeAdicionados = useMemo(() => {
    const ids = getRecentLocalIds(syncRegistry);
    if (!ids.length) return [];
    const byId = new Map(todosTitulos.map((t) => [t.id, t]));
    return ids.map((id) => byId.get(id)).filter((t): t is AnyTitulo => Boolean(t));
  }, [syncRegistry, todosTitulos]);

  const novoBadgeIds = useMemo(
    () => new Set(recentementeAdicionados.map((t) => t.id)),
    [recentementeAdicionados],
  );

  const selected = useMemo(() => {
    if (!selectedId || !catalog) return null;
    return (
      catalog.filmes.find((f) => f.id === selectedId) ||
      catalog.series.find((s) => s.id === selectedId) ||
      null
    );
  }, [catalog, selectedId]);

  const toggleFavorito = useCallback(
    (id: string) => {
      if (!catalog) return;
      const next = { ...catalog };
      next.filmes = next.filmes.map((f) =>
        f.id === id ? aplicarFlagIncompleto({ ...f, favorito: !f.favorito }) : f,
      );
      next.series = next.series.map((s) =>
        s.id === id ? aplicarFlagIncompleto({ ...s, favorito: !s.favorito }) : s,
      );
      persist(next);
    },
    [catalog, persist],
  );

  const removeTitulo = useCallback(
    (id: string) => {
      if (!catalog) return;
      persist({
        ...catalog,
        filmes: catalog.filmes.filter((f) => f.id !== id),
        series: catalog.series.filter((s) => s.id !== id),
      });
      setSelectedId(null);
      setEditing(null);
    },
    [catalog, persist],
  );

  const addPlayLink = useCallback(
    (id: string, url: string): VideoLink | null => {
      if (!catalog || !url.trim()) return null;
      const link = createVideoLink(url.trim(), 'Assistir');
      const next = { ...catalog };
      const filmeIdx = next.filmes.findIndex((f) => f.id === id);
      if (filmeIdx >= 0) {
        const filme = next.filmes[filmeIdx];
        next.filmes[filmeIdx] = aplicarFlagIncompleto({
          ...filme,
          links: [...filme.links.filter((l) => l.url !== link.url), link],
          atualizadoEm: new Date().toISOString(),
        });
        persist(next);
        return link;
      }
      const serieIdx = next.series.findIndex((s) => s.id === id);
      if (serieIdx >= 0) {
        const serie = next.series[serieIdx];
        const temporadas = serie.temporadas.length
          ? [...serie.temporadas]
          : [{ numero: 1, episodios: [{ numero: 1, links: [] as VideoLink[] }] }];
        const t0 = { ...temporadas[0] };
        const ep0 = t0.episodios[0]
          ? { ...t0.episodios[0] }
          : { numero: 1, links: [] as VideoLink[] };
        ep0.links = [...(ep0.links || []).filter((l) => l.url !== link.url), link];
        t0.episodios = [ep0, ...t0.episodios.filter((e) => e.numero !== 1)];
        t0.episodios.sort((a, b) => a.numero - b.numero);
        temporadas[0] = t0;
        next.series[serieIdx] = aplicarFlagIncompleto({
          ...serie,
          temporadas,
          links: [...(serie.links || []).filter((l) => l.url !== link.url), link],
          atualizadoEm: new Date().toISOString(),
        });
        persist(next);
        return link;
      }
      return null;
    },
    [catalog, persist],
  );

  const saveTitulo = useCallback(
    (titulo: AnyTitulo) => {
      if (!catalog) return;
      const next = { ...catalog };
      if (titulo.tipo === 'movie') {
        const filme = aplicarFlagIncompleto({
          ...(titulo as Filme),
          atualizadoEm: new Date().toISOString(),
        });
        const idx = next.filmes.findIndex((f) => f.id === filme.id);
        if (idx >= 0) next.filmes[idx] = filme;
        else next.filmes.push(filme);
      } else {
        const serie = aplicarFlagIncompleto({
          ...(titulo as Serie),
          atualizadoEm: new Date().toISOString(),
        });
        const idx = next.series.findIndex((s) => s.id === serie.id);
        if (idx >= 0) next.series[idx] = serie;
        else next.series.push(serie);
      }
      persist(next);
      setEditing(null);
      setSelectedId(titulo.id);
    },
    [catalog, persist],
  );

  const enrichFromTmdb = useCallback(
    async (titulo: AnyTitulo, tmdbId?: number) => {
      const id = tmdbId ?? titulo.tmdbId;
      if (!id) throw new Error('Informe um ID TMDB');
      const tipo: MediaTipo = titulo.tipo === 'series' ? 'series' : 'movie';
      const details = await fetchTmdbDetails(id, tipo === 'movie' ? 'movie' : 'series');
      const mediaTipo = tipo === 'movie' ? 'movie' : 'series';
      const atualizado: AnyTitulo = {
        ...titulo,
        tmdbId: details.id,
        titulo: tituloFromTmdb(details, mediaTipo),
        tituloOriginal: tituloOriginalFromTmdb(details, mediaTipo) || titulo.tituloOriginal,
        sinopse: details.overview || titulo.sinopse,
        capa:
          pickNonEmpty(posterUrl(details.poster_path) || '', titulo.capa) || titulo.capa,
        imagemFundo:
          pickNonEmpty(backdropUrl(details.backdrop_path) || '', titulo.imagemFundo) ||
          titulo.imagemFundo,
        ano: yearFromTmdb(details, mediaTipo) ?? titulo.ano,
        duracaoMin: durationFromTmdb(details, mediaTipo) ?? titulo.duracaoMin,
        nota: details.vote_average ?? titulo.nota,
        generos:
          details.genres?.map((g) => g.name) ||
          titulo.generos,
        origemDados: [titulo.origemDados, 'tmdb'].filter(Boolean).join('+'),
        atualizadoEm: new Date().toISOString(),
      };
      return aplicarFlagIncompleto(atualizado);
    },
    [],
  );

  const enrichCatalog = useCallback(
    async (target?: CatalogoCompleto) => {
      const base = target ?? catalog;
      if (!base) return base;
      setEnrichBusy(true);
      setEnrichProgress({ done: 0, total: 0, errors: [] });
      try {
        const enriched = await enrichCatalogFromTmdb(base, setEnrichProgress);
        if (!target) persist(enriched);
        return enriched;
      } finally {
        setEnrichBusy(false);
      }
    },
    [catalog, persist],
  );

  const importJson = useCallback(
    async (text: string, mode: 'merge' | 'replace', enrichAfter = false) => {
      if (!catalog) return;
      const incoming = parseCatalogJson(text);
      let next = mode === 'replace' ? incoming : mergeCatalog(catalog, incoming);
      if (enrichAfter) {
        next = (await enrichCatalog(next)) ?? next;
      }
      persist(next);
    },
    [catalog, persist, enrichCatalog],
  );

  const importCsv = useCallback(
    async (text: string, mode: 'merge' | 'replace', enrichAfter = false) => {
      if (!catalog) return;
      const incoming = parseCatalogCsv(text);
      let next = mode === 'replace' ? incoming : mergeCatalog(catalog, incoming);
      if (enrichAfter) {
        next = (await enrichCatalog(next)) ?? next;
      }
      persist(next);
    },
    [catalog, persist, enrichCatalog],
  );

  const exportAll = useCallback(() => {
    if (!catalog) return;
    const parts = splitExports(catalog);
    downloadJson('filmes.json', parts.filmes);
    downloadJson('series.json', parts.series);
    downloadJson('generos.json', parts.generos);
    downloadJson('catalogo_completo.json', parts.catalogo_completo);
  }, [catalog]);

  const resetFromSeed = useCallback(async () => {
    localStorage.removeItem('playtv_catalog_v1');
    const fresh = await bootstrapCatalog();
    setCatalog(fresh);
  }, []);

  const novoFilme = useCallback(() => setEditing(criarFilmeVazio()), []);
  const novaSerie = useCallback(() => setEditing(criarSerieVazia()), []);

  return {
    catalog,
    loading,
    view,
    setView,
    query,
    setQuery,
    generoSlug,
    setGeneroSlug,
    somenteIncompletos,
    setSomenteIncompletos,
    selectedId,
    setSelectedId,
    selected,
    editing,
    setEditing,
    filmesFiltrados,
    seriesFiltradas,
    favoritos,
    incompletos,
    todosTitulos,
    toggleFavorito,
    removeTitulo,
    saveTitulo,
    addPlayLink,
    enrichFromTmdb,
    importJson,
    importCsv,
    enrichCatalog,
    enrichProgress,
    enrichBusy,
    exportAll,
    resetFromSeed,
    novoFilme,
    novaSerie,
    recentementeAdicionados,
    novoBadgeIds,
    syncRegistry,
  };
}