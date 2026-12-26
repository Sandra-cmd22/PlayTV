import { useCallback, useEffect, useState } from 'react';
import { backdropForTitulo, imageUrlAlternates, posterForTitulo } from '../../lib/mediaImages';
import { isValidHeroBackdropImage } from '../../lib/heroTmdbImages';
import type { AnyTitulo } from '../../types/catalog';

interface Props {
  item: AnyTitulo;
  variant?: 'hero' | 'detail';
  /** URLs do hero (TMDB original/w1280); só variant hero. */
  heroUrls?: string[];
  isActive?: boolean;
  onExhausted?: () => void;
}

export function TvHeroBackdrop({
  item,
  variant = 'hero',
  heroUrls = [],
  isActive = true,
  onExhausted,
}: Props) {
  const bgClass = variant === 'detail' ? 'tv-detail__bg' : 'tv-hero__bg';
  const emptyClass =
    variant === 'detail' ? 'tv-detail__bg tv-detail__bg--empty' : 'tv-hero__bg tv-hero__bg--empty';
  const rec = item as AnyTitulo & Record<string, unknown>;

  const detailCandidates =
    variant === 'detail'
      ? (() => {
          const primary = backdropForTitulo(rec);
          const poster = posterForTitulo(rec);
          const list = [...imageUrlAlternates(primary)];
          if (poster && poster !== primary) list.push(...imageUrlAlternates(poster));
          return [...new Set(list.filter(Boolean))];
        })()
      : [];

  const candidates = variant === 'hero' ? heroUrls : detailCandidates;

  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setIndex(0);
    setFailed(false);
  }, [item.id, candidates.join('|')]);

  const tryNext = useCallback(() => {
    setIndex((i) => {
      if (i < candidates.length - 1) return i + 1;
      setFailed(true);
      onExhausted?.();
      return i;
    });
  }, [candidates.length, onExhausted]);

  const src = !failed && candidates[index] ? candidates[index] : '';

  const onError = useCallback(() => {
    tryNext();
  }, [tryNext]);

  const onLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      if (variant !== 'hero') return;
      const img = e.currentTarget;
      if (!isValidHeroBackdropImage(img)) {
        tryNext();
      }
    },
    [variant, tryNext],
  );

  if (!src) {
    return <div className={emptyClass} aria-hidden />;
  }

  return (
    <img
      className={bgClass}
      src={src}
      alt=""
      aria-hidden
      referrerPolicy="no-referrer"
      decoding="async"
      loading={isActive ? 'eager' : 'lazy'}
      onError={onError}
      onLoad={onLoad}
    />
  );
}