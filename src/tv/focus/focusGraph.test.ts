import { describe, expect, it } from 'vitest';
import { browseEntryNodeId, resolveNextFocusId } from './focusGraph';
import type { BrowseLayoutSnapshot, FocusNodeMeta, RegisteredFocusNode } from './focusTypes';

const nodes: FocusNodeMeta[] = [
  { id: 'hero:play', region: 'hero', scope: 'browse' },
  { id: 'resume', region: 'poster', scope: 'browse', rowKey: 'continue-watching', rowIndex: 0, colIndex: 0, posterLayout: 'carousel' },
  { id: 'brand', region: 'homeFilter', scope: 'browse' },
  { id: 'film', region: 'poster', scope: 'browse', rowKey: 'films', rowIndex: 1, colIndex: 0, posterLayout: 'carousel' },
];
const registry = new Map<string, RegisteredFocusNode>(
  nodes.map((node) => [node.id, { ...node, element: {} as HTMLElement }]),
);
const layout: BrowseLayoutSnapshot = {
  hasHero: true,
  hasHomeFilter: true,
  hasGenreFilter: false,
  rows: [
    { rowKey: 'continue-watching', rowIndex: 0, layout: 'carousel', itemCount: 1 },
    { rowKey: 'films', rowIndex: 1, layout: 'carousel', itemCount: 1 },
  ],
};

describe('navegação da home com o controle', () => {
  it('segue a ordem destaque, continuar assistindo, marcas e filmes nas duas direções', () => {
    const order = ['hero:play', 'resume', 'brand', 'film'];
    for (let index = 0; index < order.length - 1; index++) {
      expect(resolveNextFocusId(order[index], 'down', registry, layout, 'browse')).toBe(order[index + 1]);
      expect(resolveNextFocusId(order[index + 1], 'up', registry, layout, 'browse')).toBe(order[index]);
    }
  });

  it('vai direto à retomada sem destaque e navega entre fileiras sem marcas', () => {
    expect(browseEntryNodeId({ ...layout, hasHero: false }, registry, 'sidebar:home')).toBe('resume');
    const noBrands = { ...layout, hasHomeFilter: false };
    expect(resolveNextFocusId('resume', 'down', registry, noBrands, 'browse')).toBe('film');
    expect(resolveNextFocusId('film', 'up', registry, noBrands, 'browse')).toBe('resume');
  });
});
