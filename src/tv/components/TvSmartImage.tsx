import { useCallback, useEffect, useMemo, useState } from 'react';
import { imageUrlAlternates } from '../../lib/mediaImages';
import { isTizenBuild } from '../platform/isTizenBuild';

interface Props {
  src: string;
  alt?: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  fallbackLabel?: string;
  urlAlternates?: (url: string) => string[];
}

export function TvSmartImage({
  src,
  alt = '',
  className,
  loading: loadingProp,
  fallbackLabel,
  urlAlternates,
}: Props) {
  const loading = loadingProp ?? (isTizenBuild() ? 'eager' : 'lazy');
  const candidates = useMemo(
    () => (urlAlternates ? urlAlternates(src) : imageUrlAlternates(src)),
    [src, urlAlternates],
  );
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setIndex(0);
    setFailed(false);
  }, [src]);

  const current = candidates[index] || '';

  const onError = useCallback(() => {
    if (index < candidates.length - 1) {
      setIndex((i) => i + 1);
      return;
    }
    setFailed(true);
  }, [index, candidates.length]);

  if (!src || failed || !current) {
    return (
      <span className={`tv-smart-img__fallback ${className || ''}`} aria-hidden={!alt}>
        {fallbackLabel?.slice(0, 2).toUpperCase() || '—'}
      </span>
    );
  }

  return (
    <img
      src={current}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={onError}
    />
  );
}