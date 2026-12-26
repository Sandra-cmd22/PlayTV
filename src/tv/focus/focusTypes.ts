export type FocusScope = 'sidebar' | 'browse' | 'detail' | 'player';

export type FocusRegion =
  | 'sidebar'
  | 'hero'
  | 'homeFilter'
  | 'genreFilter'
  | 'poster'
  | 'detail'
  | 'player';

export type FocusDirection = 'up' | 'down' | 'left' | 'right';

export type PosterLayout = 'carousel' | 'grid';

export interface FocusNodeMeta {
  id: string;
  scope: FocusScope;
  region: FocusRegion;
  /** Ordem linear dentro da região (sidebar, hero, filtros). */
  order?: number;
  rowKey?: string;
  rowIndex?: number;
  colIndex?: number;
  posterLayout?: PosterLayout;
  /** Colunas estimadas na grelha (TV 1080p). */
  gridColumns?: number;
  onActivate?: () => void;
  getScrollTrack?: () => HTMLElement | null;
}

export interface RegisteredFocusNode extends FocusNodeMeta {
  element: HTMLElement;
}

export interface FocusStackEntry {
  id: string;
  scope: FocusScope;
  scrollLeft?: number;
}

export interface BrowseLayoutSnapshot {
  hasHero: boolean;
  hasHomeFilter: boolean;
  hasGenreFilter: boolean;
  rows: {
    rowKey: string;
    rowIndex: number;
    layout: PosterLayout;
    itemCount: number;
  }[];
}

export const SIDEBAR_ORDER = [
  'sidebar:search',
  'sidebar:home',
  'sidebar:movies',
  'sidebar:series',
  'sidebar:favorites',
  'sidebar:browse',
] as const;

/** Colunas fixas para navegação em grelha (1920×1080). */
export const TV_GRID_COLUMNS = 5;