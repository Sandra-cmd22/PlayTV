import { describe, expect, it } from 'vitest';
import type { CatalogoCompleto, Filme } from '../../types/catalog';
import { buildHomeBrandCollections, buildHomeCuratedRows, HOME_BRAND_TOPICS } from './homeCuratedRows';

function movie(id: string, titulo: string, ano = 2024): Filme {
  return {
    id, titulo, ano, tipo: 'movie', favorito: false, links: [], generos: [],
    criadoEm: '2024-01-01', atualizadoEm: '2024-01-01',
  };
}

const catalog: CatalogoCompleto = {
  filmes: [], series: [], generos: [], meta: { version: 1, atualizadoEm: '2024-01-01' },
};

describe('coleções da home', () => {
  it('exibe somente marcas com títulos, mesmo quando há um único título, sem duplicá-los', () => {
    const marvel = movie('m', 'Vingadores');
    const pixar = movie('p', 'Toy Story 4');
    const a24 = movie('a', 'A24: Coleção');
    const pool = [marvel, pixar, a24, marvel];
    const brands = buildHomeBrandCollections(catalog, pool);
    expect(brands.map(({ id }) => id)).toEqual(['pixar', 'marvel', 'a24']);
    expect(brands.map(({ row }) => row.items)).toEqual([[pixar], [marvel], [a24]]);
    expect(buildHomeBrandCollections(catalog, [])).toEqual([]);
  });

  it('coloca DC ao lado de Marvel sem repetir a fileira e mantém todos os títulos da coleção', () => {
    const pool = Array.from({ length: 22 }, (_, index) => [
      movie(`m${index}`, `Vingadores ${index}`),
      movie(`dc${index}`, `Batman ${index}`),
    ]).flat();
    const collections = buildHomeBrandCollections(catalog, pool);
    expect(collections.map(({ id }) => id)).toEqual(['marvel', 'dc']);
    expect(collections[0].row.items).toHaveLength(22);
    expect(collections[0].row.items.every(({ id }) => id.startsWith('m'))).toBe(true);
    const rows = buildHomeCuratedRows(catalog, pool, 'all', (items) => items, (items) => items);
    expect(rows.map((row) => row.id)).not.toContain('topic-dc');
    expect(rows.some((row) => HOME_BRAND_TOPICS.some(({ id }) => row.id === `topic-${id}`))).toBe(false);
  });
});
