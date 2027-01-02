import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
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
import { buildHomeBrandRow, type HomeBrandId } from './lib/homeCuratedRows';
import {
  buildTvRows,
  generosParaSecao,
  genreLabel,
  heroCandidates,
  type HomeFeedFilter,
  type TvRow as TvRowModel,
} from './lib/rows';
import type { PlayEpisodeInfo } from './play/types';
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
  const [playingLink, setPlayingLink] = useState<VideoLink | null>(null);
  const [playEpisode, setPlayEpisode] = useState<PlayEpisodeInfo | null>(null);
  const [playEpisodeLinks, setPlayEpisodeLinks] = useState<VideoLink[]>([]);
  const backHandlerRef = useRef<() => boolean>(() => false);
  const closeDetailRef = useRef(() => {});
  const closePlayerRef = useRef(() => {});

  const closePlayer = useCallback(() => {
    setPlayingLink(null);
    setPlayEpisode(null);
    setPlayEpisodeLinks([]);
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
          onClose={closePlayer}
          onPlayEpisode={(link, episode, episodioLinks) => {
            setPlayingLink(link);
            setPlayEpisode(episode);
            setPlayEpisodeLinks(episodioLinks);
          }}
          onSwitchLink={(link) => setPlayingLink(link)}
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
          onStartPlay={(link, episode, episodioLinks) => {
            setPlayingLink(link);
            setPlayEpisode(episode ?? null);
            setPlayEpisodeLinks(episodioLinks ?? []);
          }}
          onClearPlay={() => {
            setPlayingLink(null);
            setPlayEpisode(null);
            setPlayEpisodeLinks([]);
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
  onStartPlay,
  onClearPlay,
  closeDetailRef,
}: {
  c: CatalogApi;
  tvNav: TvNav;
  setTvNav: (n: TvNav) => void;
  homeBrand: HomeBrandId | null;
  setHomeBrand: (id: HomeBrandId | null) => void;
  onStartPlay: (
    link: VideoLink,
    episode?: PlayEpisodeInfo | null,
    episodioLinks?: VideoLink[],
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
    warmHomeTopicTags(titulosTv);
    warmA24TmdbDiscoverIndex();
    refreshHomeStreamingLogos();
  }, [tvNav, titulosTv]);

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

  const brandRow = useMemo(
    () => section === 'home' && homeBrand && c.catalog
      ? buildHomeBrandRow(c.catalog, titulosTv, homeBrand)
      : undefined,
    [section, homeBrand, c.catalog, titulosTv, homeTopicsRev],
  );
  const displayRows = useMemo(
    () => section === 'search' ? searchRows : brandRow ? (brandRow.items.length ? [brandRow] : []) : rows,
    [section, searchRows, brandRow, rows],
  );

  useEffect(() => {
    focus.setBrowseLayout({
      hasHero: section === 'home' && heroItems.length > 0,
      hasHomeFilter: section === 'home',
      hasGenreFilter:
        (tvNav === 'movies' || tvNav === 'series') && generosSecao.length > 0,
      rows: displayRows.map((row, i) => ({
        rowKey: row.id,
        rowIndex: i,
        layout: section === 'home' ? 'carousel' : 'grid',
        itemCount: row.items.length,
      })),
    });
  }, [focus, section, heroItems.length, tvNav, generosSecao.length, displayRows]);

  useEffect(() => {
    if (!focus.enabled) return;
    if (inDetail) focus.enterScope('detail', 'detail:back');
  }, [focus, inDetail]);

  useEffect(() => {
    if (inDetail || section !== 'home' || heroItems.length < 2) return;
    const t = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % Math.min(heroItems.length, 8));
    }, 9000);
    return () => window.clearInterval(t);
  }, [section, heroItems.length, inDetail]);

  const onNav = (nav: TvNav) => {
    c.setSelectedId(null);
    onClearPlay();
    setGeneroSlug(null);
    setHomeBrand(null);
    if (nav !== 'search') c.setQuery('');
    setTvNav(nav);
    if (focus.enabled) focus.setLastSidebarId(sidebarIdForNav(nav));
  };

  const openTitle = (id: string) => {
    if (focus.enabled) focus.rememberFocus();
    onClearPlay();
    c.setSelectedId(id);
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
  const [headerSolid, setHeaderSolid] = useState(false);

  useEffect(() => {
    if (!inDetail && section !== 'home') {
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
  }, [inDetail, section]);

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
            {section === 'home' && (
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

            {section === 'home' && <TvBrandCarousel selected={homeBrand} onChange={setHomeBrand} />}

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

            {(tvNav === 'movies' || tvNav === 'series') && generosSecao.length > 0 && (
              <section className="tv-genre-bar" aria-label="Filtrar por gênero">
                <p className="tv-genre-bar__label">Gêneros</p>
                <TvGenreFilter generos={generosSecao} value={generoSlug} onChange={setGeneroSlug} />
              </section>
            )}

            <div
              id={section === 'home' ? 'tv-home-collection' : undefined}
              className={`tv-rows-scroll ${section === 'home' ? 'tv-rows-scroll--home' : 'tv-rows-scroll--grid'}`}
            >
              {brandRow && !brandRow.items.length && (
                <p className="tv-empty" role="status">Nenhum título de {brandRow.title} disponível no catálogo.</p>
              )}
              {displayRows.map((row, i) => (
                <TvRow
                  key={row.id}
                  row={row}
                  rowIndex={i}
                  onSelect={openTitle}
                  novoBadgeIds={c.novoBadgeIds}
                  variant={section === 'home' ? 'carousel' : 'grid'}
                  hideTitle={section !== 'home'}
                  hoverPreview={section === 'home'}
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
