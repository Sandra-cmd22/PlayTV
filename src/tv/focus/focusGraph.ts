import type {
  BrowseLayoutSnapshot,
  FocusDirection,
  RegisteredFocusNode,
} from './focusTypes';
import { SIDEBAR_ORDER, TV_GRID_COLUMNS } from './focusTypes';

function nodesInRegion(
  registry: Map<string, RegisteredFocusNode>,
  region: RegisteredFocusNode['region'],
): RegisteredFocusNode[] {
  return [...registry.values()]
    .filter((n) => n.region === region)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function posterNodes(registry: Map<string, RegisteredFocusNode>): RegisteredFocusNode[] {
  return [...registry.values()]
    .filter((n) => n.region === 'poster')
    .sort((a, b) => {
      const ri = (a.rowIndex ?? 0) - (b.rowIndex ?? 0);
      if (ri !== 0) return ri;
      return (a.colIndex ?? 0) - (b.colIndex ?? 0);
    });
}

function moveSidebar(
  currentId: string,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
): string | null {
  if (direction === 'left' || direction === 'right') return null;
  const list = SIDEBAR_ORDER.filter((id) => registry.has(id));
  if (!list.length) return null;
  const i = list.indexOf(currentId as (typeof SIDEBAR_ORDER)[number]);
  const idx = i < 0 ? 0 : i;
  if (direction === 'down') return list[Math.min(idx + 1, list.length - 1)] ?? list[0];
  return list[Math.max(idx - 1, 0)] ?? list[0];
}

function moveLinearRegion(
  region: RegisteredFocusNode['region'],
  currentId: string,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
): string | null {
  if (direction === 'up' || direction === 'down') return null;
  const list = nodesInRegion(registry, region);
  if (list.length < 2) return null;
  const i = list.findIndex((n) => n.id === currentId);
  if (i < 0) return null;
  if (direction === 'right') return list[Math.min(i + 1, list.length - 1)]?.id ?? currentId;
  return list[Math.max(i - 1, 0)]?.id ?? currentId;
}

function findPoster(
  registry: Map<string, RegisteredFocusNode>,
  rowKey: string,
  colIndex: number,
): RegisteredFocusNode | undefined {
  return [...registry.values()].find(
    (n) => n.region === 'poster' && n.rowKey === rowKey && n.colIndex === colIndex,
  );
}

function movePosterCarousel(
  node: RegisteredFocusNode,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
  layout: BrowseLayoutSnapshot,
): string | null {
  const rowKey = node.rowKey!;
  const col = node.colIndex ?? 0;
  const rowMeta = layout.rows.find((r) => r.rowKey === rowKey);
  const maxCol = (rowMeta?.itemCount ?? 1) - 1;

  if (direction === 'left') {
    if (col > 0) return findPoster(registry, rowKey, col - 1)?.id ?? null;
    return null;
  }
  if (direction === 'right') {
    if (col < maxCol) return findPoster(registry, rowKey, col + 1)?.id ?? null;
    return null;
  }

  const rowIdx = node.rowIndex ?? 0;
  const targetRow =
    direction === 'down'
      ? layout.rows.find((r) => r.rowIndex === rowIdx + 1)
      : layout.rows.find((r) => r.rowIndex === rowIdx - 1);

  if (!targetRow) return null;
  const clampedCol = Math.min(col, Math.max(0, targetRow.itemCount - 1));
  return findPoster(registry, targetRow.rowKey, clampedCol)?.id ?? null;
}

function movePosterGrid(
  node: RegisteredFocusNode,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
  layout: BrowseLayoutSnapshot,
): string | null {
  const rowKey = node.rowKey!;
  const flat = node.colIndex ?? 0;
  const rowMeta = layout.rows.find((r) => r.rowKey === rowKey);
  const total = rowMeta?.itemCount ?? 1;
  const cols = node.gridColumns ?? TV_GRID_COLUMNS;
  const row = Math.floor(flat / cols);
  const col = flat % cols;

  let nr = row;
  let nc = col;
  if (direction === 'left') nc = Math.max(0, col - 1);
  else if (direction === 'right') nc = Math.min(cols - 1, col + 1);
  else if (direction === 'up') nr = Math.max(0, row - 1);
  else if (direction === 'down') nr = row + 1;

  let nextFlat = nr * cols + nc;
  if (nextFlat >= total) {
    if (direction === 'down') return null;
    nextFlat = Math.min(total - 1, nextFlat);
  }
  if (nextFlat < 0) return null;
  return findPoster(registry, rowKey, nextFlat)?.id ?? null;
}

function moveBrowseVertical(
  current: RegisteredFocusNode,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
  layout: BrowseLayoutSnapshot,
): string | null {
  const posters = posterNodes(registry);
  const firstPoster = posters[0]?.id;
  const resumeRow = layout.rows[0]?.rowKey === 'continue-watching' ? layout.rows[0] : undefined;
  const resumePoster = resumeRow && findPoster(registry, resumeRow.rowKey, 0)?.id;
  const firstBrand = layout.hasHomeFilter ? nodesInRegion(registry, 'homeFilter')[0]?.id : undefined;

  if (current.region === 'hero') {
    if (direction === 'down') {
      return resumePoster ?? firstBrand ?? firstPoster ?? null;
    }
    return null;
  }

  if (current.region === 'homeFilter') {
    if (direction === 'up') return resumePoster ?? (registry.has('hero:play') ? 'hero:play' : null);
    if (direction === 'down') return posters.find((poster) => poster.rowKey !== resumeRow?.rowKey)?.id ?? null;
    return null;
  }

  if (current.region === 'genreFilter') {
    if (direction === 'down') return firstPoster ?? null;
    return null;
  }

  if (current.region === 'poster' && direction === 'down' && current.rowKey === resumeRow?.rowKey) {
    return firstBrand ?? null;
  }

  if (current.region === 'poster' && direction === 'up') {
    const rowIdx = current.rowIndex ?? 0;
    const prevRow = layout.rows.find((r) => r.rowIndex === rowIdx - 1);
    if (prevRow) {
      if (prevRow === resumeRow && firstBrand) return firstBrand;
      const col = Math.min(current.colIndex ?? 0, prevRow.itemCount - 1);
      return findPoster(registry, prevRow.rowKey, col)?.id ?? null;
    }
    if (layout.hasGenreFilter) {
      const chips = nodesInRegion(registry, 'genreFilter');
      return chips[Math.min(current.colIndex ?? 0, chips.length - 1)]?.id ?? chips[0]?.id ?? null;
    }
    if (firstBrand && current.rowKey !== resumeRow?.rowKey) return firstBrand;
    if (layout.hasHero) return 'hero:play';
    return null;
  }

  return null;
}

function moveDetail(
  currentId: string,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
): string | null {
  const list = nodesInRegion(registry, 'detail');
  const i = list.findIndex((n) => n.id === currentId);
  if (i < 0) return null;

  if (direction === 'left' || direction === 'right') {
    return moveLinearRegion('detail', currentId, direction, registry);
  }
  if (direction === 'down') return list[Math.min(i + 1, list.length - 1)]?.id ?? currentId;
  return list[Math.max(i - 1, 0)]?.id ?? currentId;
}

function movePlayer(
  currentId: string,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
): string | null {
  return moveLinearRegion('player', currentId, direction, registry);
}

export function resolveNextFocusId(
  currentId: string,
  direction: FocusDirection,
  registry: Map<string, RegisteredFocusNode>,
  layout: BrowseLayoutSnapshot,
  scope: 'sidebar' | 'browse' | 'detail' | 'player',
): string | null {
  const current = registry.get(currentId);
  if (!current) return null;

  if (scope === 'sidebar') {
    return moveSidebar(currentId, direction, registry);
  }

  if (scope === 'browse') {
    if (current.region === 'hero') {
      const linear = moveLinearRegion('hero', currentId, direction, registry);
      if (linear && linear !== currentId && (direction === 'left' || direction === 'right')) {
        return linear;
      }
      if (direction === 'up' || direction === 'down') {
        return moveBrowseVertical(current, direction, registry, layout);
      }
    }

    if (current.region === 'homeFilter' || current.region === 'genreFilter') {
      if (direction === 'left' || direction === 'right') {
        return moveLinearRegion(current.region, currentId, direction, registry);
      }
      return moveBrowseVertical(current, direction, registry, layout);
    }

    if (current.region === 'poster') {
      if (direction === 'up') {
        const v = moveBrowseVertical(current, direction, registry, layout);
        if (v) return v;
      }
      if (direction === 'down') {
        const v = moveBrowseVertical(current, direction, registry, layout);
        if (v) return v;
        const d =
          current.posterLayout === 'grid'
            ? movePosterGrid(current, 'down', registry, layout)
            : movePosterCarousel(current, 'down', registry, layout);
        if (d) return d;
      }
      if (direction === 'left' || direction === 'right') {
        if (current.posterLayout === 'grid') {
          return movePosterGrid(current, direction, registry, layout);
        }
        return movePosterCarousel(current, direction, registry, layout);
      }
    }
  }

  if (scope === 'detail') return moveDetail(currentId, direction, registry);
  if (scope === 'player') return movePlayer(currentId, direction, registry);

  return null;
}

export function browseEntryNodeId(
  layout: BrowseLayoutSnapshot,
  registry: Map<string, RegisteredFocusNode>,
  sidebarId: string,
): string {
  if (layout.hasHero && registry.has('hero:play')) return 'hero:play';
  if (layout.rows[0]?.rowKey === 'continue-watching') {
    const resume = findPoster(registry, layout.rows[0].rowKey, 0);
    if (resume) return resume.id;
  }
  if (layout.hasGenreFilter) {
    const g = nodesInRegion(registry, 'genreFilter');
    if (g[0]) return g[0].id;
  }
  if (layout.hasHomeFilter) {
    const h = nodesInRegion(registry, 'homeFilter');
    if (h[0]) return h[0].id;
  }
  const posters = posterNodes(registry);
  if (posters[0]) return posters[0].id;
  return sidebarId;
}

export function defaultSidebarId(registry: Map<string, RegisteredFocusNode>): string {
  for (const id of SIDEBAR_ORDER) {
    if (registry.has(id)) return id;
  }
  return 'sidebar:home';
}
