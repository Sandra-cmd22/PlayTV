import { memo, useCallback, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { posterCoverBadges } from '../../lib/posterCoverBadges';
import {
  backdropForTitulo,
  heroBackdropUrlAlternates,
  pickBackdropFromRaw,
  posterCardUrlAlternates,
  posterForTituloCard,
} from '../../lib/mediaImages';
import { posterHoverMetaParts, truncateSynopsis } from '../lib/posterHoverMeta';
import type { AnyTitulo } from '../../types/catalog';
import { TV_GRID_COLUMNS } from '../focus/focusTypes';
import { useFocusable } from '../focus/useFocusable';
import { useMoviePosterSrc } from '../hooks/useMoviePosterSrc';
import type { TvRow as TvRowModel } from '../lib/rows';
import type { WatchProgress } from '../play/watchProgress';
import { IconPlay } from './IconPlay';
import { TvRowTitle } from './TvRowTitle';
import { TvSmartImage } from './TvSmartImage';

interface Props {
  row: TvRowModel;
  onSelect: (id: string) => void;
  rowIndex: number;
  novoBadgeIds?: Set<string>;
  variant?: 'carousel' | 'grid';
  hideTitle?: boolean;
  /** Home: card landscape ao passar o mouse (estilo streaming). */
  hoverPreview?: boolean;
  progressById?: ReadonlyMap<string, WatchProgress>;
}

export const TvRow = memo(function TvRow({
  row,
  onSelect,
  rowIndex,
  novoBadgeIds,
  variant = 'carousel',
  hideTitle = false,
  hoverPreview = false,
  progressById,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const isGrid = variant === 'grid';
  const showCarouselNav = !isGrid;

  const scrollRow = useCallback((dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.72));
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * step, behavior: reduceMotion ? 'instant' : 'smooth' });
  }, []);

  const isTopicRow = row.id.startsWith('topic-');
  const topicId = isTopicRow ? row.id.slice('topic-'.length) : undefined;

  return (
    <section
      className={`tv-row${isGrid ? ' tv-row--grid' : ''}`}
      {...(isTopicRow ? { 'data-topic-row': true, 'data-topic-id': topicId } : {})}
      aria-label={row.title}
    >
      {!hideTitle ? <TvRowTitle title={row.title} titleLogo={row.titleLogo} /> : null}
      <div
        className={`tv-row__track-wrap${showCarouselNav ? ' tv-row__track-wrap--carousel' : ''}`}
      >
        {showCarouselNav ? (
          <button
            type="button"
            className="tv-row__arrow tv-row__arrow--prev"
            aria-label={`Títulos anteriores em ${row.title}`}
            onClick={() => scrollRow(-1)}
          >
            ‹
          </button>
        ) : null}
        <div
          className={`tv-row__track${isGrid ? ' tv-row__track--grid' : ''}${hoverPreview ? ' tv-row__track--hover-preview' : ''}`}
          ref={trackRef}
          data-row-index={rowIndex}
        >
          {row.items.map((item, i) => (
            <TvPosterCard
              key={item.id}
              item={item}
              onSelect={() => onSelect(item.id)}
              index={i}
              rowKey={row.id}
              rowIndex={rowIndex}
              isGrid={isGrid}
              showNovo={novoBadgeIds?.has(item.id)}
              hoverPreview={hoverPreview}
              progress={progressById?.get(item.id)}
              getScrollTrack={() => trackRef.current}
            />
          ))}
        </div>
        {showCarouselNav ? (
          <button
            type="button"
            className="tv-row__arrow tv-row__arrow--next"
            aria-label={`Próximos títulos em ${row.title}`}
            onClick={() => scrollRow(1)}
          >
            ›
          </button>
        ) : null}
      </div>
    </section>
  );
});

function ResumeArt({ item, poster }: { item: AnyTitulo; poster: string }) {
  const backdrop = pickBackdropFromRaw(item as AnyTitulo & Record<string, unknown>);
  const [failedBackdrop, setFailedBackdrop] = useState('');
  const showBackdrop = Boolean(backdrop && backdrop !== failedBackdrop);

  return (
    <span className={`tv-resume-art${showBackdrop ? '' : ' tv-resume-art--poster'}`} aria-hidden="true">
      {showBackdrop ? (
        <img
          className="tv-resume-art__backdrop"
          src={backdrop}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedBackdrop(backdrop)}
        />
      ) : (
        <TvSmartImage
          src={poster}
          className="tv-resume-art__poster"
          fallbackLabel={item.titulo}
          urlAlternates={posterCardUrlAlternates}
        />
      )}
      <span className="tv-resume-art__play"><IconPlay size={20} /></span>
    </span>
  );
}

const TvPosterCard = memo(function TvPosterCard({
  item,
  onSelect,
  index,
  rowKey,
  rowIndex,
  isGrid,
  showNovo,
  hoverPreview,
  progress,
  getScrollTrack,
}: {
  item: AnyTitulo;
  onSelect: () => void;
  index: number;
  rowKey: string;
  rowIndex: number;
  isGrid: boolean;
  showNovo?: boolean;
  hoverPreview?: boolean;
  progress?: WatchProgress;
  getScrollTrack: () => HTMLDivElement | null;
}) {
  const catalogPoster = posterForTituloCard(item as AnyTitulo & Record<string, unknown>);
  const src = useMoviePosterSrc(item, !catalogPoster);
  const coverBadges = posterCoverBadges(item.links || []);
  const focusId = `poster:${rowKey}:${index}`;
  const f = useFocusable(
    focusId,
    {
      scope: 'browse',
      region: 'poster',
      rowKey,
      rowIndex,
      colIndex: index,
      posterLayout: isGrid ? 'grid' : 'carousel',
      gridColumns: isGrid ? TV_GRID_COLUMNS : undefined,
      onActivate: onSelect,
      getScrollTrack,
    },
    [onSelect, rowKey, rowIndex, index, isGrid],
  );

  const ariaLabel = `${item.titulo}${item.ano ? `, ${item.ano}` : ''}`;
  const progressPercent = progress && progress.duration > 0
    ? Math.round(progress.seconds / progress.duration * 100)
    : null;
  const episodeLabel = progress?.episode ? `T${progress.episode.temporada} · E${progress.episode.episodio}` : '';
  const onPosterKeyDown = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelect();
      }
    },
    [onSelect],
  );

  const backdropSrc = useMemo(
    () => backdropForTitulo(item as AnyTitulo & Record<string, unknown>),
    [item],
  );
  const metaLine = useMemo(() => posterHoverMetaParts(item).join(' • '), [item]);
  const synopsis = useMemo(() => truncateSynopsis(item.sinopse), [item.sinopse]);

  const posterArt = src ? (
    <span className="tv-poster__frame">
      <TvSmartImage
        src={src}
        className="tv-poster__img"
        fallbackLabel={item.titulo}
        urlAlternates={posterCardUrlAlternates}
      />
      <span className="tv-poster__shade" aria-hidden />
    </span>
  ) : (
    <span className="tv-poster__fallback">{item.titulo}</span>
  );
  const posterTitle = <span className="tv-poster__caption">{item.titulo}</span>;

  const badges = (
    <>
      {coverBadges.length ? (
        <span className="tv-poster__badges-tr" aria-hidden>
          {coverBadges.map((b) => (
            <span
              key={`${b.tone}-${b.label}`}
              className={`tv-poster__badge tv-poster__badge--${b.tone}`}
            >
              {b.label}
            </span>
          ))}
        </span>
      ) : null}
      {showNovo && <span className="tv-poster__badge tv-poster__badge--novo">NOVO</span>}
      {item.favorito && <span className="tv-poster__badge tv-poster__badge--fav">★</span>}
    </>
  );

  if (hoverPreview) {
    return (
      <div
        ref={f.ref as Ref<HTMLDivElement>}
        role="button"
        className={`tv-poster tv-poster--card tv-poster--hover-preview ${f.className}`.trim()}
        onClick={onSelect}
        onKeyDown={onPosterKeyDown}
        data-col={index}
        tabIndex={f.tabIndex ?? 0}
        aria-label={ariaLabel}
      >
        <span className="tv-poster__stage">
          {posterArt}
          <div className="tv-poster__expand">
            {backdropSrc ? (
              <TvSmartImage
                src={backdropSrc}
                className="tv-poster__expand-bg"
                alt=""
                loading="lazy"
                fallbackLabel={item.titulo}
                urlAlternates={heroBackdropUrlAlternates}
              />
            ) : (
              <span className="tv-poster__expand-bg tv-poster__expand-bg--fallback">{item.titulo}</span>
            )}
            <div className="tv-poster__expand-shade" />
            <div className="tv-poster__expand-body">
              <p className="tv-poster__expand-title">{item.titulo}</p>
              {metaLine ? <p className="tv-poster__expand-meta">{metaLine}</p> : null}
              <div className="tv-poster__expand-tags">
                {showNovo ? <span className="tv-poster__expand-tag tv-poster__expand-tag--novo">Novo</span> : null}
                {coverBadges.slice(0, 2).map((b) => (
                  <span key={`${b.tone}-${b.label}`} className="tv-poster__expand-tag">
                    {b.label}
                  </span>
                ))}
              </div>
              {synopsis ? <p className="tv-poster__expand-desc">{synopsis}</p> : null}
              <div className="tv-poster__expand-actions">
                <button
                  type="button"
                  className="tv-action tv-action--secondary"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect();
                  }}
                >
                  Detalhes
                </button>
              </div>
            </div>
          </div>
          {badges}
        </span>
        {posterTitle}
      </div>
    );
  }

  return (
    <button
      ref={f.ref as Ref<HTMLButtonElement>}
      type="button"
      className={`tv-poster tv-poster--card${progress ? ' tv-poster--resume' : ''} ${f.className}`.trim()}
      onClick={onSelect}
      data-col={index}
      tabIndex={f.tabIndex}
      aria-label={progress ? `Continuar ${ariaLabel}${episodeLabel ? `, ${episodeLabel}` : ''}${progressPercent !== null ? `, ${progressPercent}% assistido` : ''}` : ariaLabel}
    >
      <span className="tv-poster__stage">
        {progress ? <ResumeArt item={item} poster={src || ''} /> : <>{posterArt}{badges}</>}
        {progress && (episodeLabel || progressPercent !== null) && (
          <span className="tv-poster__progress" aria-hidden="true">
            {episodeLabel && <span>{episodeLabel}</span>}
            {progressPercent !== null && <progress value={progress.seconds} max={progress.duration} />}
          </span>
        )}
      </span>
      {posterTitle}
    </button>
  );
});
