import { useEffect, useMemo, useState, type ReactNode, type Ref } from 'react';
import { useFocusable } from '../focus/useFocusable';
import { posterForTitulo } from '../../lib/mediaImages';
import { isSerieParaUi } from '../../lib/mediaKind';
import { isGenericAudioLabel } from '../../lib/audioVariant';
import { isSubtitleLink } from '../../lib/subtitles';
import { playLinksForTitulo } from '../../lib/playLinks';
import type { PlayEpisodeInfo } from '../play/types';
import { serieDeveMostrarEpisodios } from '../../lib/serieTemporadasUi';
import type { AnyTitulo, CatalogoCompleto, Episodio, MediaTipo, VideoLink } from '../../types/catalog';
import { useSerieTemporadasParaUi } from '../hooks/useSerieTemporadasParaUi';
import { useTmdbDetailExtras } from '../hooks/useTmdbDetailExtras';
import {
  episodeMetaKey,
  useTmdbEpisodeMeta,
} from '../hooks/useTmdbEpisodeMeta';
import { posterCoverBadges } from '../../lib/posterCoverBadges';
import { formatRuntime } from '../lib/rows';
import { IconPlay } from './IconPlay';
import { useHeroAssets } from '../hooks/useHeroAssets';
import { useTmdbDetailSuggestions } from '../hooks/useTmdbDetailSuggestions';
import { TvHeroBackdrop } from './TvHeroBackdrop';
import { TvRow } from './TvRow';
import { TvSmartImage } from './TvSmartImage';

function TvEpisodeFocusRow({
  epNum,
  order,
  disabled,
  className,
  onActivate,
  children,
}: {
  epNum: number;
  order: number;
  disabled: boolean;
  className: string;
  onActivate: () => void;
  children: ReactNode;
}) {
  const f = useFocusable(
    `detail:ep:${epNum}`,
    {
      scope: 'detail',
      region: 'detail',
      order,
      disabled,
      onActivate,
    },
    [onActivate, disabled, epNum],
  );
  return (
    <button
      ref={f.ref as Ref<HTMLButtonElement>}
      type="button"
      className={`${className} ${f.className}`.trim()}
      disabled={disabled}
      tabIndex={f.tabIndex}
      onClick={onActivate}
    >
      {children}
    </button>
  );
}

interface Props {
  titulo: AnyTitulo;
  catalog: CatalogoCompleto | null;
  catalogKind: MediaTipo;
  onClose: () => void;
  onToggleFavorito: () => void;
  onPlay: (
    link: VideoLink,
    episode?: PlayEpisodeInfo | null,
    episodioLinks?: VideoLink[],
  ) => void;
  onOpenTitle: (id: string) => void;
}

export function TvDetail({
  titulo,
  catalog,
  catalogKind,
  onClose,
  onToggleFavorito,
  onPlay,
  onOpenTitle,
}: Props) {
  const [epFocus, setEpFocus] = useState(1);
  const [seasonNum, setSeasonNum] = useState(1);
  const tituloRec = titulo as typeof titulo & Record<string, unknown>;
  const moviePlayLinks = useMemo(
    () => playLinksForTitulo(titulo).filter((l) => l?.url?.trim() && !isSubtitleLink(l)),
    [titulo],
  );
  const primaryLink = moviePlayLinks[0];
  const isSeries = catalogKind === 'series' && isSerieParaUi(titulo, catalog);
  const { logoUrl: movieLogoUrl, backdropUrls } = useHeroAssets(titulo);
  const tmdbExtras = useTmdbDetailExtras(titulo, !isSeries);
  const poster = posterForTitulo(tituloRec) || tmdbExtras.posterUrl;
  const { seasons, loading: seasonsLoading } = useSerieTemporadasParaUi(titulo, catalog);
  const showEpisodeUi = isSeries && serieDeveMostrarEpisodios(titulo, catalog);
  const allEps = useMemo(
    () => seasons.flatMap((t) => t.episodios.map((ep) => ({ ...ep, temporada: t.numero }))),
    [seasons],
  );

  const {
    sinopse,
    elenco,
    generos: tmdbGeneros,
    ano: tmdbAno,
    tituloOriginal: tmdbOriginal,
    duracaoMin: tmdbDuracaoMin,
    classificacao: tmdbClassificacao,
    loading: tmdbLoading,
  } = tmdbExtras;
  const { row: suggestionsRow } = useTmdbDetailSuggestions(
    titulo,
    catalog,
    catalogKind,
    !isSeries,
  );
  const epMeta = useTmdbEpisodeMeta(titulo, seasons);
  const tituloOriginalLinha = titulo.tituloOriginal || tmdbOriginal;

  const sortedSeasons = useMemo(
    () => [...seasons].sort((a, b) => a.numero - b.numero),
    [seasons],
  );

  const activeSeason = useMemo(
    () => sortedSeasons.find((s) => s.numero === seasonNum) ?? sortedSeasons[0],
    [sortedSeasons, seasonNum],
  );

  const episodeDisplayTitle = (
    ep: Episodio,
    temporada: number,
  ): string => {
    const fromTmdb = epMeta[episodeMetaKey(temporada, ep.numero)]?.titulo;
    const raw = fromTmdb || ep.titulo?.trim() || '';
    if (!raw || /^epis[oó]dio\s*\d+$/i.test(raw)) {
      return '';
    }
    return raw;
  };

  const formatAirDate = (iso?: string): string => {
    if (!iso || iso.length < 10) return '';
    const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const episodeMetaLine = (ep: Episodio, temporada: number): string => {
    const meta = epMeta[episodeMetaKey(temporada, ep.numero)];
    const min = ep.duracaoMin ?? meta?.duracaoMin ?? titulo.duracaoMin;
    const duration = min ? formatRuntime(min) : '';
    const date = formatAirDate(meta?.dataExibicao);
    return [date, duration].filter(Boolean).join(' · ');
  };

  const episodeThumb = (ep: Episodio, temporada: number): string => {
    const meta = epMeta[episodeMetaKey(temporada, ep.numero)];
    return meta?.stillUrl?.trim() || ep.capa?.trim() || poster || '';
  };

  const episodeCount = allEps.length;
  const generosDisplay = titulo.generos?.length ? titulo.generos : tmdbGeneros;
  const anoLinha = titulo.ano ?? tmdbAno;
  const duracaoLinha = titulo.duracaoMin ?? tmdbDuracaoMin;
  const qualityBadges = posterCoverBadges(moviePlayLinks).map((b) => b.label);
  const metaPrimary = [
    anoLinha ? String(anoLinha) : '',
    tmdbClassificacao ? `${tmdbClassificacao}+` : '',
    duracaoLinha ? formatRuntime(duracaoLinha) : '',
    isSeries && episodeCount > 0 ? `${episodeCount} episódios` : '',
  ].filter(Boolean);

  const openSuggestion = (id: string) => {
    if (id.startsWith('tmdb-suggest:')) {
      const tmdbId = Number(id.slice('tmdb-suggest:'.length));
      if (!Number.isFinite(tmdbId)) return;
      const hit =
        catalog?.filmes.find((f) => f.tmdbId === tmdbId) ??
        catalog?.series.find((s) => s.tmdbId === tmdbId);
      if (hit) onOpenTitle(hit.id);
      return;
    }
    onOpenTitle(id);
  };

  const castFeatured = elenco.slice(0, 5);

  useEffect(() => {
    if (sortedSeasons.length) {
      setSeasonNum(sortedSeasons[0].numero);
    }
  }, [titulo.id, sortedSeasons]);

  useEffect(() => {
    const eps = activeSeason?.episodios ?? [];
    if (eps.length && !eps.some((e) => e.numero === epFocus)) {
      setEpFocus(eps[0]?.numero ?? 1);
    }
  }, [activeSeason, epFocus]);

  const seasonIndex = sortedSeasons.findIndex((s) => s.numero === seasonNum);

  const playEpisode = (ep: Episodio, temporada: number) => {
    const link = ep.links.find((l) => l?.url?.trim() && !isSubtitleLink(l));
    if (!link) return;
    const rawTitulo = episodeDisplayTitle(ep, temporada) || ep.titulo?.trim();
    const tituloEp =
      rawTitulo && !isGenericAudioLabel(rawTitulo) ? rawTitulo : undefined;
    onPlay(
      link,
      {
        temporada,
        episodio: ep.numero,
        tituloEpisodio: tituloEp,
      },
      ep.links,
    );
  };

  const backF = useFocusable('detail:back', { scope: 'detail', region: 'detail', order: 0, onActivate: onClose }, [onClose]);
  const playF = useFocusable(
    'detail:play',
    {
      scope: 'detail',
      region: 'detail',
      order: 1,
      disabled: !primaryLink,
      onActivate: () => primaryLink && onPlay(primaryLink, null, moviePlayLinks),
    },
    [primaryLink, onPlay],
  );
  const favF = useFocusable(
    'detail:fav',
    { scope: 'detail', region: 'detail', order: 2, onActivate: onToggleFavorito },
    [onToggleFavorito],
  );

  const seasonPrevF = useFocusable(
    'detail:seasonPrev',
    {
      scope: 'detail',
      region: 'detail',
      order: 3,
      disabled: seasonIndex <= 0,
      onActivate: () => {
        const prev = sortedSeasons[seasonIndex - 1];
        if (prev) setSeasonNum(prev.numero);
      },
    },
    [seasonIndex, sortedSeasons],
  );

  const seasonNextF = useFocusable(
    'detail:seasonNext',
    {
      scope: 'detail',
      region: 'detail',
      order: 4,
      disabled: seasonIndex < 0 || seasonIndex >= sortedSeasons.length - 1,
      onActivate: () => {
        const next = sortedSeasons[seasonIndex + 1];
        if (next) setSeasonNum(next.numero);
      },
    },
    [seasonIndex, sortedSeasons],
  );

  const proseBlock = (
    <>
      {sinopse ? (
        <p className="tv-detail__synopsis">{sinopse}</p>
      ) : tmdbLoading ? (
        <p className="tv-detail__synopsis tv-detail__synopsis--muted">Carregando sinopse…</p>
      ) : null}
    </>
  );

  const metaBlock = (
    <>
      {metaPrimary.length > 0 || qualityBadges.length > 0 ? (
        <div className="tv-detail__meta-cluster">
          {metaPrimary.length > 0 ? (
            <p className="tv-detail__meta-primary">{metaPrimary.join(' • ')}</p>
          ) : null}
          {qualityBadges.length > 0 ? (
            <ul className="tv-detail__meta-badges" aria-label="Qualidade">
              {qualityBadges.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {generosDisplay.length > 0 ? (
        <p className="tv-detail__genres">{generosDisplay.join(' • ')}</p>
      ) : null}
    </>
  );

  const castBlock =
    castFeatured.length > 0 ? (
      <section className="tv-detail__cast-row" aria-label="Elenco">
        <h2 className="tv-detail__section-title">Elenco</h2>
        <ul className="tv-detail__cast-list">
          {castFeatured.map((person) => (
            <li key={`${person.name}-${person.character ?? ''}`} className="tv-detail__cast-person">
              <span className="tv-detail__cast-avatar">
                {person.profileUrl ? (
                  <img
                    src={person.profileUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="tv-detail__cast-initial" aria-hidden>
                    {person.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </span>
              <span className="tv-detail__cast-name">{person.name}</span>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <div
      className={`tv-detail tv-detail--page${isSeries ? ' tv-detail--series' : ' tv-detail--movie'}`}
      role="main"
      aria-label={titulo.titulo}
    >
      <div className="tv-detail__backdrop" aria-hidden>
        <TvHeroBackdrop item={titulo} variant="detail" heroUrls={backdropUrls} />
        <div className="tv-detail__shade" />
      </div>
      <div className="tv-detail__panel">
        <button
          ref={backF.ref as Ref<HTMLButtonElement>}
          type="button"
          className={`tv-btn tv-detail__back ${backF.className}`.trim()}
          onClick={onClose}
          aria-label="Voltar"
          tabIndex={backF.tabIndex}
        >
          ←
        </button>
        {!isSeries ? (
          <header className="tv-detail__masthead">
            {movieLogoUrl ? (
              <>
                <h1 className="visually-hidden">{titulo.titulo}</h1>
                <img
                  src={movieLogoUrl}
                  alt=""
                  aria-hidden
                  className="tv-detail__logo"
                  referrerPolicy="no-referrer"
                  decoding="async"
                />
              </>
            ) : (
              <h1 className="tv-detail__title">{titulo.titulo}</h1>
            )}
            {tituloOriginalLinha && tituloOriginalLinha !== titulo.titulo ? (
              <p className="tv-detail__original">{tituloOriginalLinha}</p>
            ) : null}
            {metaBlock}
            <div className="tv-hero__cta-row tv-detail__masthead-cta">
              <button
                ref={playF.ref as Ref<HTMLButtonElement>}
                type="button"
                className={`tv-hero__cta tv-hero__cta--play ${playF.className}`.trim()}
                onClick={() => primaryLink && onPlay(primaryLink, null, moviePlayLinks)}
                disabled={!primaryLink}
                title={!primaryLink ? 'Nenhum link cadastrado — adicione no painel #admin' : undefined}
                tabIndex={playF.tabIndex}
              >
                <IconPlay size={20} />
                Assistir
              </button>
              <button
                ref={favF.ref as Ref<HTMLButtonElement>}
                type="button"
                className={`tv-hero__cta tv-hero__cta--secondary ${favF.className}`.trim()}
                onClick={onToggleFavorito}
                tabIndex={favF.tabIndex}
              >
                {titulo.favorito ? 'Na lista' : 'Minha lista'}
              </button>
            </div>
          </header>
        ) : null}
        {isSeries ? (
          <div className="tv-detail__grid tv-detail__grid--series">
            {poster ? (
              <TvSmartImage
                src={poster}
                className="tv-detail__poster"
                loading="eager"
                fallbackLabel={titulo.titulo}
              />
            ) : null}
            <div className="tv-detail__head">
              <p className="tv-detail__type visually-hidden">Série</p>
              <h1 className="tv-detail__title">{titulo.titulo}</h1>
              {tituloOriginalLinha && tituloOriginalLinha !== titulo.titulo ? (
                <p className="tv-detail__original">{tituloOriginalLinha}</p>
              ) : null}
              {metaBlock}
              <div className="tv-detail__actions">
                <button
                  ref={playF.ref as Ref<HTMLButtonElement>}
                  type="button"
                  className={`tv-btn tv-btn--play tv-btn--play-main ${playF.className}`.trim()}
                  onClick={() => primaryLink && onPlay(primaryLink, null, moviePlayLinks)}
                  disabled={!primaryLink}
                  title={!primaryLink ? 'Nenhum link cadastrado — adicione no painel #admin' : undefined}
                  tabIndex={playF.tabIndex}
                >
                  <IconPlay size={22} />
                  Assistir
                </button>
                <button
                  ref={favF.ref as Ref<HTMLButtonElement>}
                  type="button"
                  className={`tv-btn tv-btn--primary ${favF.className}`.trim()}
                  onClick={onToggleFavorito}
                  tabIndex={favF.tabIndex}
                >
                  {titulo.favorito ? 'Na lista' : 'Minha lista'}
                </button>
              </div>
            </div>
            {sinopse || tmdbLoading ? (
              <div className="tv-detail__prose">{proseBlock}</div>
            ) : null}
            {showEpisodeUi && seasonsLoading && !seasons.length ? (
              <p className="tv-detail__eps-loading muted">Carregando episódios…</p>
            ) : null}
            {showEpisodeUi && activeSeason ? (
              <section className="tv-detail__seasons" aria-label="Episódios">
                <div className="tv-season-picker">
                  <button
                    ref={seasonPrevF.ref as Ref<HTMLButtonElement>}
                    type="button"
                    className={`tv-season-picker__arrow ${seasonPrevF.className}`.trim()}
                    aria-label="Temporada anterior"
                    disabled={seasonIndex <= 0}
                    tabIndex={seasonPrevF.tabIndex}
                    onClick={() => {
                      const prev = sortedSeasons[seasonIndex - 1];
                      if (prev) setSeasonNum(prev.numero);
                    }}
                  >
                    ‹
                  </button>
                  <label className="tv-season-picker__label">
                    <span className="visually-hidden">Temporada</span>
                    <select
                      className="tv-season-picker__select"
                      value={seasonNum}
                      onChange={(e) => setSeasonNum(Number(e.target.value))}
                    >
                      {sortedSeasons.map((s) => (
                        <option key={s.numero} value={s.numero}>
                          Temporada {s.numero}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    ref={seasonNextF.ref as Ref<HTMLButtonElement>}
                    type="button"
                    className={`tv-season-picker__arrow ${seasonNextF.className}`.trim()}
                    aria-label="Próxima temporada"
                    disabled={seasonIndex < 0 || seasonIndex >= sortedSeasons.length - 1}
                    tabIndex={seasonNextF.tabIndex}
                    onClick={() => {
                      const next = sortedSeasons[seasonIndex + 1];
                      if (next) setSeasonNum(next.numero);
                    }}
                  >
                    ›
                  </button>
                </div>
                <ul className="tv-ep-list">
                  {[...activeSeason.episodios]
                    .sort((a, b) => a.numero - b.numero)
                    .map((ep) => {
                      const tempNum = activeSeason.numero;
                      const hasLink = ep.links.some((l) => l?.url?.trim());
                      const name = episodeDisplayTitle(ep, tempNum);
                      const metaLine = episodeMetaLine(ep, tempNum);
                      const thumb = episodeThumb(ep, tempNum);
                      const headline = name
                        ? `Ep ${ep.numero}: ${name}`
                        : `Ep ${ep.numero}`;
                      return (
                        <li key={ep.numero}>
                          <TvEpisodeFocusRow
                            epNum={ep.numero}
                            order={10 + ep.numero}
                            disabled={!hasLink}
                            className={`tv-ep-row${!hasLink ? ' is-disabled' : ''}`}
                            onActivate={() => {
                              setEpFocus(ep.numero);
                              playEpisode(ep, tempNum);
                            }}
                          >
                            <span className="tv-ep-row__thumb">
                              {thumb ? (
                                <TvSmartImage
                                  src={thumb}
                                  className="tv-ep-row__thumb-img"
                                  fallbackLabel={name || `Ep ${ep.numero}`}
                                />
                              ) : (
                                <span className="tv-ep-row__thumb-fallback">{ep.numero}</span>
                              )}
                              <span className="tv-ep-row__play" aria-hidden>
                                <IconPlay size={16} />
                              </span>
                            </span>
                            <span className="tv-ep-row__copy">
                              <span className="tv-ep-row__headline">{headline}</span>
                              <span className="tv-ep-row__meta">
                                {metaLine || '—'}
                                {ep.links.length > 1 ? ` · ${ep.links.length} fontes` : ''}
                              </span>
                            </span>
                          </TvEpisodeFocusRow>
                        </li>
                      );
                    })}
                </ul>
              </section>
            ) : null}
          </div>
        ) : (
          (sinopse || tmdbLoading) && (
            <div className="tv-detail__prose tv-detail__prose--movie">{proseBlock}</div>
          )
        )}
        {castBlock}
      </div>
      {suggestionsRow ? (
        <div className="tv-detail__suggestions">
          <TvRow
            row={suggestionsRow}
            rowIndex={0}
            onSelect={openSuggestion}
            variant="carousel"
          />
        </div>
      ) : null}
    </div>
  );
}