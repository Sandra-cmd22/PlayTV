import { useEffect, useState } from 'react';
import type { AnyTitulo } from '../../types/catalog';
import { fetchHeroAssetsFromTmdb, localHeroBackdropUrls } from '../../lib/heroTmdbImages';

export function useHeroAssets(item: AnyTitulo | null) {
  const [backdropUrls, setBackdropUrls] = useState<string[]>(() =>
    item ? localHeroBackdropUrls(item) : [],
  );
  const [logoUrl, setLogoUrl] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!item) {
      setBackdropUrls([]);
      setLogoUrl('');
      setReady(false);
      return;
    }

    let cancelled = false;
    setReady(false);
    const local = localHeroBackdropUrls(item);
    setBackdropUrls(local);

    fetchHeroAssetsFromTmdb(item).then((assets) => {
      if (cancelled) return;
      setBackdropUrls(assets.backdropUrls.length ? assets.backdropUrls : local);
      setLogoUrl(assets.logoUrl);
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.tmdbId, item?.imagemFundo, item]);

  return { backdropUrls, logoUrl, ready };
}