import { resolveCatalogMediaTipo } from './acervoMediaTipo';
import type { AnyTitulo, CatalogoCompleto } from '../types/catalog';

/** Série de verdade — pode listar episódios na TV. */
export function isSerieParaUi(t: AnyTitulo, catalog?: CatalogoCompleto | null): boolean {
  if (catalog) {
    if (catalog.filmes.some((f) => f.id === t.id)) return false;
    if (catalog.series.some((s) => s.id === t.id)) return true;
  }
  const origem = t.mediaTypeOrigem?.toLowerCase();
  if (origem === 'movie') return false;
  if (origem === 'tv') return true;
  if (t.fonteMediaTipo === 'movie') return false;
  if (t.fonteMediaTipo === 'series') return true;
  return resolveCatalogMediaTipo(t as unknown as Record<string, unknown>) === 'series';
}

export function isFilmeParaUi(t: AnyTitulo, catalog?: CatalogoCompleto | null): boolean {
  return !isSerieParaUi(t, catalog);
}

export function catalogKindForId(
  catalog: CatalogoCompleto,
  id: string,
): 'movie' | 'series' | null {
  if (catalog.filmes.some((f) => f.id === id)) return 'movie';
  if (catalog.series.some((s) => s.id === id)) return 'series';
  return null;
}