import { useEffect, useState } from 'react';
import { posterForTituloCard } from '../../lib/mediaImages';
import { fetchMoviePosterCached } from '../../lib/tmdbPosterCache';
import type { AnyTitulo } from '../../types/catalog';

/**
 * Capa para cards de filme: usa catálogo ou busca TMDB ao entrar na tela (lazy).
 */
export function useMoviePosterSrc(
  item: AnyTitulo,
  visible: boolean,
): string {
  const rec = item as AnyTitulo & Record<string, unknown>;
  const fromCatalog = posterForTituloCard(rec);
  const [fetched, setFetched] = useState('');

  useEffect(() => {
    setFetched('');
  }, [item.id, fromCatalog]);

  useEffect(() => {
    if (fromCatalog || !visible) return undefined;

    let cancel = false;
    void fetchMoviePosterCached(item).then((url) => {
      if (!cancel && url) setFetched(url);
    });
    return () => {
      cancel = true;
    };
  }, [item, fromCatalog, visible]);

  return fromCatalog || fetched;
}