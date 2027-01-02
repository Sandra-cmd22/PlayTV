import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
} from 'react';
import { useCatalog } from '../hooks/useCatalog';
import { catalogKindForId } from '../lib/mediaKind';
import { filtrarTitulosComReproducao, playLinksForPlayback } from '../lib/playLinks';
import { matchesQuery, sortTitulos } from '../lib/search';
import type { VideoLink } from '../types/catalog';

const PlayScreen = lazy(() =>
  import('./components/PlayScreen').then((m) => ({ default: m.PlayScreen })),
);
import { TvDetail } from './components/TvDetail';
import { TvBrandCarousel } from './components/TvBrandCarousel';
import { TvHero } from './components/TvHero';
import { TvRow } from './components/TvRow';
import { TvHeader, type TvNav } from './components/TvHeader';
import { TvGenreFilter } from './components/TvGenreFilter';
import {
  FocusProvider,
  sidebarIdForNav,
  useFocusManager,
} from './focus/FocusContext';
import {
  browseCacheFingerprint,
  hydrateBrowseRows,
  hydrateHeroItems,
  readBrowseLayoutCache,
  writeBrowseLayoutCache,
} from './cache/browseCache';
import { subscribeA24Index, warmA24TmdbDiscoverIndex } from '../lib/a24TmdbIndex';
import {
  subscribeTopicTags,
  warmHomeTopicTags,
} from '../lib/tmdbHomeTopics';
import { refreshHomeStreamingLogos } from './lib/homeTopicLogos';
import { buildHomeBrandCollections, type HomeBrandId } from './lib/homeCuratedRows';
import {
  buildTvRows,
  generosParaSecao,
  genreLabel,
  heroCandidates,
  type HomeFeedFilter,
  type TvRow as TvRowModel,
} from './lib/rows';
import type { PlayEpisodeInfo } from './play/types';
import { availableWatchProgress, getWatchProgress, subscribeWatchProgress } from './play/watchProgress';
import './tv.css';

type CatalogApi = ReturnType<typeof useCatalog>;

function mapNav(nav: TvNav): 'home' | 'movies' | 'series' | 'favorites' | 'browse' | 'search' {
  if (nav === 'movies') return 'movies';
  if (nav === 'series') return 'series';
  if (nav === 'favorites') return 'favorites';
  if (nav === 'browse') return 'browse';
  if (nav === 'search') return 'search';
  return 'home';
}

export default function TvApp() {
  const c = useCatalog();
  const [tvNav, setTvNav] = useState<TvNav>('home');
  const [homeBrand, setHomeBrand] = useState<HomeBrandId | null>(null);
  const [brandGridOpen, setBrandGridOpen] = useState(false);
  const [playingLink, setPlayingLink] = useState<VideoLink | null>(null);
  const [playEpisode, setPlayEpisode] = useState<PlayEpisodeInfo | null>(null);
  const [playEpisodeLinks, setPlayEpisodeLinks] = useState<VideoLink[]>([]);
  const [startSeconds, setStartSeconds] = useState<number>();
  const backHandlerRef = useRef<() => boolean>(() => false);
  const closeDetailRef = useRef(() => {});
  const closePlayerRef = useRef(() => {});

  const closePlayer = useCallback(() => {
    setPlayingLink(null);
    setPlayEpisode(null);
    setPlayEpisodeLinks([]);
    setStartSeconds(undefined);
  }, []);

  closePlayerRef.current = closePlayer;

  backHandlerRef.current = () => {
    if (playingLink) {
      closePlayerRef.current();
      return true;
    }
    if (c.selected) {
      closeDetailRef.current();
      return true;
    }
    return false;
  };

  if (!c.catalog) {
    return (
      <div className="tv-boot">
        <div className="tv-boot__spinner" aria-hidden />
        <p>Carregando Play-TV…</p>
      </div>
    );
  }

  /** Assistir → substitui o app pela tela de player (mesmo estado de catálogo). */
  if (c.selected && playingLink) {
    return (
      <Suspense
        fallback={
          <div className="tv-boot">
            <div className="tv-boot__spinner" aria-hidden />
            <p>Preparando player…</p>
          </div>
        }
      >
        <PlayScreen
          key={`${playingLink.url}-${playEpisode?.temporada ?? 0}-${playEpisode?.episodio ?? 0}`}
          titulo={c.selected}
          link={playingLink}
          episode={playEpisode}
          episodioLinks={playEpisodeLinks}
          startSeconds={startSeconds}
          onClose={closePlayer}
          onPlayEpisode={(link, episode, episodioLinks) => {
            setPlayingLink(link);
            setPlayEpisode(episode);
            setPlayEpisodeLinks(episodioLinks);
            setStartSeconds(undefined);
          }}
          onSwitchLink={(link) => {
            setPlayingLink(link);
            setStartSeconds(undefined);
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="tv-app">
      <FocusProvider
        initialSidebarId={sidebarIdForNav(tvNav)}
        onRequestSearchInput={() => {
          const el = document.getElementById('tv-header-search');
          if (el instanceof HTMLInputElement) el.focus();
          setTvNav('search');
        }}
        onBack={() => backHandlerRef.current()}
      >
        <TvAppBody
          c={c}
          tvNav={tvNav}
          setTvNav={setTvNav}
          homeBrand={homeBrand}
          setHomeBrand={setHomeBrand}
          brandGridOpen={brandGridOpen}
          setBrandGridOpen={setBrandGridOpen}
          onStartPlay={(link, episode, episodioLinks, seconds) => {
            setPlayingLink(link);
            setPlayEpisode(episode ?? null);
            setPlayEpisodeLinks(episodioLinks ?? []);
            setStartSeconds(seconds);
          }}
          onClearPlay={() => {
            setPlayingLink(null);
            setPlayEpisode(null);
            setPlayEpisodeLinks([]);
            setStartSeconds(undefined);
          }}
          closeDetailRef={closeDetailRef}
        />
      </FocusProvider>
    </div>
  );
}

function TvAppBody({
  c,
  tvNav,
  setTvNav,
  homeBrand,
  setHomeBrand,
  brandGridOpen,
  setBrandGridOpen,
  onStartPlay,
  onClearPlay,
  closeDetailRef,
}: {
  c: CatalogApi;
  tvNav: TvNav;
  setTvNav: (n: TvNav) => void;
  homeBrand: HomeBrandId | null;
  setHomeBrand: (id: HomeBrandId | null) => void;
  brandGridOpen: boolean;
  setBrandGridOpen: (open: boolean) => void;
  onStartPlay: (
    link: VideoLink,
    episode?: PlayEpisodeInfo | null,
    episodioLinks?: VideoLink[],
    startSeconds?: number,
  ) => void;
  onClearPlay: () => void;
  closeDetailRef: MutableRefObject<() => void>;
}) {
  const focus = useFocusManager();
  const [heroIndex, setHeroIndex] = useState(0);
  const [generoSlug, setGeneroSlug] = useState<string | null>(null);
  const homeFilter: HomeFeedFilter = 'all';
  const [homeTopicsRev, setHomeTopicsRev] = useState(0);

  useEffect(() => subscribeTopicTags(() => setHomeTopicsRev((n) => n + 1)), []);
  useEffect(() => subscribeA24Index(() => setHomeTopicsRev((n) => n + 1)), []);

  const inDetail = Boolean(c.selected);
  const section = mapNav(tvNav);
  const generoFiltroAtivo = tvNav === 'movies' || tvNav === 'series' ? generoSlug : null;

  const titulosTv = useMemo(
    () => filtrarTitulosComReproducao(c.todosTitulos),
    [c.todosTitulos],
  );
  const favoritosTv = useMemo(
    () => filtrarTitulosComReproducao(c.favoritos),
    [c.favoritos],
  );
  const recentesTv = useMemo(
    () => filtrarTitulosComReproducao(c.recentementeAdicionados),
    [c.recentementeAdicionados],
  );

  useEffect(() => {
    if (tvNav !== 'home') return;
    warmHomeTopicTags(titulosTv, c.catalog);
    warmA24TmdbDiscoverIndex();
    refreshHomeStreamingLogos();
  }, [tvNav, titulosTv, c.catalog]);

  useEffect(() => {
    const bump = () => setHomeTopicsRev((n) => n + 1);
    window.addEventListener('playtv-home-logos-updated', bump);
    return () => window.removeEventListener('playtv-home-logos-updated', bump);
  }, []);

  const titulosById = useMemo(
    () => new Map(titulosTv.map((t) => [t.id, t])),
    [titulosTv],
  );

  const browseFp = useMemo(
    () =>
      browseCacheFingerprint({
        catalog: c.catalog,
        tituloCount: titulosTv.length,
        section,
        generoSlug: generoFiltroAtivo,
        homeFilter,
        recentIds: recentesTv.map((t) => t.id),
        homeTopicsRev,
      }),
    [
      c.catalog,
      titulosTv.length,
      section,
      generoFiltroAtivo,
      homeFilter,
      recentesTv,
      homeTopicsRev,
    ],
  );

  const heroItems = useMemo(() => {
    if (!c.catalog) return [];
    if (section === 'home' && tvNav !== 'search') {
      const cached = readBrowseLayoutCache(browseFp);
      if (cached) {
        const hydrated = hydrateHeroItems(cached, titulosById);
        if (hydrated) return hydrated;
      }
    }
    return heroCandidates(titulosTv, c.catalog);
  }, [browseFp, c.catalog, titulosTv, titulosById, section, tvNav]);
  const selectedCatalogKind = useMemo(() => {
    if (!c.selected || !c.catalog) return null;
    return catalogKindForId(c.catalog, c.selected.id);
  }, [c.selected, c.catalog]);

  const generosSecao = useMemo(() => {
    if (!c.catalog || (tvNav !== 'movies' && tvNav !== 'series')) return [];
    return generosParaSecao(c.catalog, titulosTv, tvNav);
  }, [c.catalog, titulosTv, tvNav]);

  const rows = useMemo(() => {
    if (!c.catalog || tvNav === 'search') return [];
    const cached = readBrowseLayoutCache(browseFp);
    if (cached) {
      const hydrated = hydrateBrowseRows(cached, titulosById);
      if (hydrated) return hydrated;
    }
    return buildTvRows(
      c.catalog,
      titulosTv,
      favoritosTv,
      section === 'search' ? 'home' : section,
      generoFiltroAtivo,
      recentesTv,
      homeFilter,
    );
  }, [
    browseFp,
    c.catalog,
    titulosTv,
    titulosById,
    favoritosTv,
    recentesTv,
    section,
    generoFiltroAtivo,
    tvNav,
    homeFilter,
  ]);

  useEffect(() => {
    if (tvNav === 'search' || !c.catalog || rows.length === 0) return;
    if (readBrowseLayoutCache(browseFp)) return;
    writeBrowseLayoutCache(browseFp, heroItems, rows);
  }, [browseFp, rows, heroItems, tvNav, c.catalog]);

  const searchResults = useMemo(() => {
    if (!c.query.trim()) return [];
    return sortTitulos(titulosTv.filter((t) => matchesQuery(t, c.query)));
  }, [titulosTv, c.query]);

  const searchRows: TvRowModel[] = useMemo(() => {
    if (section !== 'search' || !c.query.trim() || !searchResults.length) return [];
    return [
      {
        id: 'search-results',
        title: searchResults.length === 1 ? '1 resultado' : `${searchResults.length} resultados`,
        items: searchResults,
      },
    ];
  }, [section, c.query, searchResults]);

  const brandCollections = useMemo(
    () => section === 'home' && c.catalog ? buildHomeBrandCollections(c.catalog, titulosTv) : [],
    [section, c.catalog, titulosTv, homeTopicsRev],
  );
  const activeBrand = brandCollections.find(({ id }) => id === homeBrand);
  const isBrandGrid = brandGridOpen && Boolean(activeBrand);
  const hasBrandCollections = !isBrandGrid && brandCollections.length > 0;
  const rowVariant = section === 'home' && !isBrandGrid ? 'carousel' : 'grid';
  const savedProgress = useSyncExternalStore(subscribeWatchProgress, getWatchProgress);
  const continueWatching = useMemo(
    () => section === 'home' ? availableWatchProgress(savedProgress, titulosById).slice(0, 12) : [],
    [section, savedProgress, titulosById],
  );
  const progressById = useMemo(
    () => new Map(continueWatching.map((entry) => [entry.titleId, entry])),
    [continueWatching],
  );
  const displayRows = useMemo(
    () => {
      if (section === 'search') return searchRows;
      if (activeBrand) return [activeBrand.row];
      if (!continueWatching.length) return rows;
      return [
        { id: 'continue-watching', title: 'Continuar assistindo', items: continueWatching.map(({ item }) => item) },
        ...rows.map((row) => ({ ...row, items: row.items.filter(({ id }) => !progressById.has(id)) }))
          .filter((row) => row.items.length),
      ];
    },
    [section, searchRows, activeBrand, rows, continueWatching, progressById],
  );

  const resumeRow = displayRows[0]?.id === 'continue-watching' ? displayRows[0] : undefined;

  useEffect(() => {
    focus.setBrowseLayout({
      hasHero: section === 'home' && !isBrandGrid && heroItems.length > 0,
      hasHomeFilter: hasBrandCollections,
      hasGenreFilter:
        (tvNav === 'movies' || tvNav === 'series') && generosSecao.length > 0,
      rows: displayRows.map((row, i) => ({
        rowKey: row.id,
        rowIndex: i,
        layout: rowVariant,
        itemCount: row.items.length,
      })),
    });
  }, [focus, section, isBrandGrid, rowVariant, heroItems.length, tvNav, generosSecao.length, displayRows, hasBrandCollections]);

  useEffect(() => {
    if (!focus.enabled) return;
    if (inDetail) focus.enterScope('detail', 'detail:back');
  }, [focus, inDetail]);

  const onNav = (nav: TvNav) => {
    c.setSelectedId(null);
    onClearPlay();
    setGeneroSlug(null);
    setHomeBrand(null);
    setBrandGridOpen(false);
    if (nav !== 'search') c.setQuery('');
    setTvNav(nav);
    if (focus.enabled) focus.setLastSidebarId(sidebarIdForNav(nav));
  };

  const openTitle = (id: string) => {
    if (focus.enabled) focus.rememberFocus();
    onClearPlay();
    c.setSelectedId(id);
  };

  const resumeTitle = (id: string) => {
    const entry = progressById.get(id);
    if (!entry) return;
    c.setSelectedId(id);
    onStartPlay(entry.link, entry.episode, entry.links, entry.seconds || undefined);
  };

  const startPlay = (id: string, link: VideoLink) => {
    c.setSelectedId(id);
    const titulo = c.catalog
      ? [...c.catalog.filmes, ...c.catalog.series].find((t) => t.id === id)
      : undefined;
    const alternates = titulo ? playLinksForPlayback(titulo) : [link];
    onStartPlay(link, null, alternates);
  };

  const onPlayLink = useCallback(
    (link: VideoLink, episode?: PlayEpisodeInfo | null, episodioLinks?: VideoLink[]) => {
      onStartPlay(link, episode, episodioLinks);
    },
    [onStartPlay],
  );

  const closeDetail = useCallback(() => {
    c.setSelectedId(null);
    onClearPlay();
    if (focus.enabled) focus.restoreFocus();
  }, [c, focus]);

  closeDetailRef.current = closeDetail;

  const isGridSection = section !== 'home';
  const browseScrollRef = useRef<HTMLDivElement>(null);
  const stageScrollRef = useRef<HTMLDivElement>(null);
  const brandTitleRef = useRef<HTMLHeadingElement>(null);
  const brandSeeAllRef = useRef<HTMLButtonElement>(null);
  const [headerSolid, setHeaderSolid] = useState(false);

  useEffect(() => {
    if (!inDetail && (section !== 'home' || isBrandGrid)) {
      setHeaderSolid(true);
      return;
    }

    const el = inDetail ? stageScrollRef.current : browseScrollRef.current;
    if (!el) {
      setHeaderSolid(false);
      return;
    }

    const onScroll = () => setHeaderSolid(el.scrollTop > 36);
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [inDetail, section, isBrandGrid]);

  useEffect(() => {
    if (!inDetail && isBrandGrid) {
      browseScrollRef.current?.scrollTo(0, 0);
      brandTitleRef.current?.focus({ preventScroll: true });
    }
  }, [inDetail, isBrandGrid]);

  useEffect(() => {
    if (inDetail) {
      stageScrollRef.current?.scrollTo(0, 0);
    }
  }, [inDetail, c.selected?.id]);

  return (
    <>
      <TvHeader
        active={tvNav}
        onChange={onNav}
        query={c.query}
        onQuery={c.setQuery}
        solid={headerSolid}
      />
      <div
        ref={stageScrollRef}
        className={`tv-stage${inDetail ? ' tv-stage--detail' : ''}`}
      >
        {c.selected ? (
          <TvDetail
            titulo={c.selected}
            catalog={c.catalog}
            catalogKind={selectedCatalogKind ?? (c.selected.tipo === 'series' ? 'series' : 'movie')}
            onClose={closeDetail}
            onToggleFavorito={() => c.toggleFavorito(c.selected!.id)}
            onPlay={onPlayLink}
            onOpenTitle={openTitle}
          />
        ) : (
          <div className="tv-browse-scroll" ref={browseScrollRef}>
            {section === 'home' && !isBrandGrid && (
              <TvHero
                items={heroItems}
                index={heroIndex}
                onIndexChange={setHeroIndex}
                onOpen={openTitle}
                onPlay={(item) => {
                  const link = playLinksForPlayback(item)[0];
                  if (link) startPlay(item.id, link);
                  else openTitle(item.id);
                }}
              />
            )}

            {resumeRow && (
              <div className="tv-resume-shelf">
                <TvRow
                  row={resumeRow}
                  rowIndex={0}
                  onSelect={resumeTitle}
                  progressById={progressById}
                />
              </div>
            )}

            {hasBrandCollections && (
              <TvBrandCarousel brands={brandCollections} selected={activeBrand?.id ?? null} onChange={setHomeBrand} />
            )}

            {isGridSection && (
              <header className="tv-page-head">
                <h1 className="tv-page-head__title">
                  {tvNav === 'search' && 'Buscar'}
                  {tvNav === 'movies' && 'Filmes'}
                  {tvNav === 'series' && 'Séries'}
                  {tvNav === 'favorites' && 'Minha lista'}
                  {tvNav === 'browse' && 'Catálogo'}
                </h1>
                {tvNav === 'search' && c.query.trim() && searchResults.length > 0 && (
                  <p className="tv-page-head__subtitle">
                    {searchResults.length === 1
                      ? '1 título encontrado'
                      : `${searchResults.length} títulos encontrados`}
                  </p>
                )}
              </header>
            )}

            {isBrandGrid && activeBrand && (
              <header className="tv-page-head">
                <button type="button" className="tv-action tv-action--secondary tv-brand-page__back" onClick={() => {
                  setBrandGridOpen(false);
                  requestAnimationFrame(() => brandSeeAllRef.current?.focus());
                }}>
                  ← Voltar à coleção
                </button>
                <h1 className="tv-page-head__title" ref={brandTitleRef} tabIndex={-1}>Coleção {activeBrand.row.title}</h1>
                <p className="tv-page-head__subtitle">{activeBrand.row.items.length} {activeBrand.row.items.length === 1 ? 'título disponível' : 'títulos disponíveis'}</p>
              </header>
            )}

            {(tvNav === 'movies' || tvNav === 'series') && generosSecao.length > 0 && (
              <section className="tv-genre-bar" aria-label="Filtrar por gênero">
                <p className="tv-genre-bar__label">Gêneros</p>
                <TvGenreFilter generos={generosSecao} value={generoSlug} onChange={setGeneroSlug} />
              </section>
            )}

            <div
              id={section === 'home' ? 'tv-home-collection' : undefined}
              className={`tv-rows-scroll ${rowVariant === 'carousel' ? 'tv-rows-scroll--home' : 'tv-rows-scroll--grid'}`}
            >
              {activeBrand && !isBrandGrid && (
                <div className="tv-collection-head">
                  <h2>Coleção {activeBrand.row.title}</h2>
                  <button
                    ref={brandSeeAllRef}
                    type="button"
                    className="tv-action tv-action--secondary"
                    onClick={() => setBrandGridOpen(true)}
                  >
                    Ver todos
                  </button>
                </div>
              )}
              {displayRows.map((row, i) => row === resumeRow ? null : (
                <TvRow
                  key={row.id}
                  row={row}
                  rowIndex={i}
                  onSelect={openTitle}
                  novoBadgeIds={c.novoBadgeIds}
                  variant={rowVariant}
                  hideTitle={section !== 'home' || Boolean(activeBrand)}
                  hoverPreview={rowVariant === 'carousel'}
                />
              ))}
              {section === 'search' && !c.query.trim() && (
                <p className="tv-empty tv-empty--search-hint">
                  Digite na busca no topo — título, ano ou gênero.
                </p>
              )}
              {section === 'search' && c.query.trim() && !searchResults.length && (
                <p className="tv-empty">Nenhum resultado para “{c.query.trim()}”.</p>
              )}
              {!displayRows.length && section !== 'home' && section !== 'search' && (
                <p className="tv-empty">
                  {generoFiltroAtivo
                    ? `Nenhum ${tvNav === 'series' ? 'série' : 'filme'} em ${genreLabel(generosSecao, generoFiltroAtivo).toLowerCase()}.`
                    : 'Nada aqui ainda.'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
