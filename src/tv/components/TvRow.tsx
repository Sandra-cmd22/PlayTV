import { memo, useRef, type Ref } from 'react';
import { posterCoverBadges } from '../../lib/posterCoverBadges';
import { posterCardUrlAlternates, posterForTituloCard } from '../../lib/mediaImages';
import type { AnyTitulo } from '../../types/catalog';
import { TV_GRID_COLUMNS } from '../focus/focusTypes';
import { useFocusable } from '../focus/useFocusable';
import { useMoviePosterSrc } from '../hooks/useMoviePosterSrc';
import type { TvRow as TvRowModel } from '../lib/rows';
import { TvSmartImage } from './TvSmartImage';

interface Props {
  row: TvRowModel;
  onSelect: (id: string) => void;
  rowIndex: number;
  novoBadgeIds?: Set<string>;
  variant?: 'carousel' | 'grid';
  hideTitle?: boolean;
}

export const TvRow = memo(function TvRow({
  row,
  onSelect,
  rowIndex,
  novoBadgeIds,
  variant = 'carousel',
  hideTitle = false,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const isGrid = variant === 'grid';

  return (
    <section
      className={`tv-row${isGrid ? ' tv-row--grid' : ''}`}
      aria-label={row.title}
    >
      {!hideTitle ? (
        <div className="tv-row__head">
          <h2 className="tv-row__title">{row.title}</h2>
        </div>
      ) : null}
      <div className="tv-row__track-wrap">
        <div
          className={`tv-row__track${isGrid ? ' tv-row__track--grid' : ''}`}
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
              getScrollTrack={() => trackRef.current}
            />
          ))}
        </div>
      </div>
    </section>
  );
});

const TvPosterCard = memo(function TvPosterCard({
  item,
  onSelect,
  index,
  rowKey,
  rowIndex,
  isGrid,
  showNovo,
  getScrollTrack,
}: {
  item: AnyTitulo;
  onSelect: () => void;
  index: number;
  rowKey: string;
  rowIndex: number;
  isGrid: boolean;
  showNovo?: boolean;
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

  return (
    <button
      ref={f.ref as Ref<HTMLButtonElement>}
      type="button"
      className={`tv-poster tv-poster--card ${f.className}`.trim()}
      onClick={onSelect}
      data-col={index}
      tabIndex={f.tabIndex}
      aria-label={`${item.titulo}${item.ano ? `, ${item.ano}` : ''}`}
    >
      {src ? (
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
      )}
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
    </button>
  );
});