import { useCallback, useEffect, useState } from 'react';
import { backdropForTitulo, imageUrlAlternates, posterForTitulo } from '../../lib/mediaImages';
import { isValidHeroBackdropImage } from '../../lib/heroTmdbImages';
import type { AnyTitulo } from '../../types/catalog';

interface Props {
  item: AnyTitulo;
  variant?: 'hero' | 'detail';
  /** URLs em alta (original → w1280), mesma fonte que o banner da home. */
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

  const detailFallback = (() => {
    const primary = backdropForTitulo(rec);
    const poster = posterForTitulo(rec);
    const list = [...imageUrlAlternates(primary)];
    if (poster && poster !== primary) list.push(...imageUrlAlternates(poster));
    return [...new Set(list.filter(Boolean))];
  })();

  const candidates = heroUrls.length > 0 ? heroUrls : detailFallback;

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
      const img = e.currentTarget;
      if (heroUrls.length > 0 && !isValidHeroBackdropImage(img)) {
        tryNext();
      }
    },
    [heroUrls.length, tryNext],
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