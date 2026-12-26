import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { isTizenBuild } from '../platform/isTizenBuild';
import {
  browseEntryNodeId,
  defaultSidebarId,
  resolveNextFocusId,
} from './focusGraph';
import {
  applyFocusVisual,
  clearFocusVisual,
  getFocusedId,
  getFocusScope,
  setFocusedId,
  setFocusScope,
} from './focusStore';
import type {
  BrowseLayoutSnapshot,
  FocusDirection,
  FocusScope,
  FocusStackEntry,
  RegisteredFocusNode,
} from './focusTypes';
import { SIDEBAR_ORDER } from './focusTypes';
import { scrollFocusIntoView } from './scrollFocus';
import { installTizenFocusInput, type FocusInputHandlers } from './tizenInputBridge';

export interface FocusManagerValue {
  enabled: boolean;
  register: (node: RegisteredFocusNode) => void;
  unregister: (id: string) => void;
  focus: (id: string, opts?: { scroll?: boolean }) => void;
  move: (direction: FocusDirection) => void;
  activate: () => void;
  rememberFocus: () => void;
  restoreFocus: () => boolean;
  setBrowseLayout: (layout: BrowseLayoutSnapshot) => void;
  setLastSidebarId: (id: string) => void;
  enterScope: (scope: FocusScope, focusId: string) => void;
}

const FocusContext = createContext<FocusManagerValue | null>(null);

export function useFocusManager(): FocusManagerValue {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error('useFocusManager must be used within FocusProvider');
  return ctx;
}

export function useFocusManagerOptional(): FocusManagerValue | null {
  return useContext(FocusContext);
}

export interface FocusProviderProps {
  children: ReactNode;
  initialSidebarId?: string;
  onRequestSearchInput?: () => void;
  onBack?: () => boolean;
}

export function FocusProvider({
  children,
  initialSidebarId = 'sidebar:home',
  onRequestSearchInput,
  onBack,
}: FocusProviderProps) {
  const enabled = isTizenBuild();
  const registryRef = useRef(new Map<string, RegisteredFocusNode>());
  const layoutRef = useRef<BrowseLayoutSnapshot>({
    hasHero: false,
    hasHomeFilter: false,
    hasGenreFilter: false,
    rows: [],
  });
  const stackRef = useRef<FocusStackEntry[]>([]);
  const lastSidebarRef = useRef(initialSidebarId);

  const blurNativeFocus = useCallback(() => {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.id !== 'tv-sidebar-search' &&
      !active.classList.contains('tv-detail__link-input')
    ) {
      active.blur();
    }
  }, []);

  const applyFocus = useCallback((id: string, scroll = true) => {
    const node = registryRef.current.get(id);
    if (!node) return;

    blurNativeFocus();
    setFocusedId(id);
    setFocusScope(node.scope);
    applyFocusVisual(node.element);

    if (node.scope === 'sidebar') {
      lastSidebarRef.current = id;
    }
    if (scroll) scrollFocusIntoView(node);
  }, [blurNativeFocus]);

  const register = useCallback((node: RegisteredFocusNode) => {
    registryRef.current.set(node.id, node);
    if (getFocusedId() === node.id) {
      applyFocusVisual(node.element);
    }
  }, []);

  const unregister = useCallback((id: string) => {
    registryRef.current.delete(id);
    if (getFocusedId() === id) {
      clearFocusVisual();
      setFocusedId(null);
    }
  }, []);

  const setBrowseLayout = useCallback((layout: BrowseLayoutSnapshot) => {
    layoutRef.current = layout;
  }, []);

  const setLastSidebarId = useCallback((id: string) => {
    lastSidebarRef.current = id;
  }, []);

  const focus = useCallback(
    (id: string, opts?: { scroll?: boolean }) => {
      if (!enabled) return;
      if (!registryRef.current.has(id)) return;
      applyFocus(id, opts?.scroll !== false);
    },
    [enabled, applyFocus],
  );

  const enterScope = useCallback(
    (nextScope: FocusScope, focusId: string) => {
      setFocusScope(nextScope);
      applyFocus(focusId);
    },
    [applyFocus],
  );

  const rememberFocus = useCallback(() => {
    const fid = getFocusedId();
    if (!fid) return;
    const node = registryRef.current.get(fid);
    stackRef.current.push({
      id: fid,
      scope: getFocusScope(),
      scrollLeft: node?.getScrollTrack?.()?.scrollLeft,
    });
  }, []);

  const restoreFocus = useCallback((): boolean => {
    const entry = stackRef.current.pop();
    if (!entry) return false;
    setFocusScope(entry.scope);
    window.setTimeout(() => {
      if (registryRef.current.has(entry.id)) {
        applyFocus(entry.id);
        const node = registryRef.current.get(entry.id);
        const track = node?.getScrollTrack?.();
        if (track != null && entry.scrollLeft != null) {
          track.scrollLeft = entry.scrollLeft;
        }
      } else {
        const fallback =
          entry.scope === 'sidebar'
            ? defaultSidebarId(registryRef.current)
            : browseEntryNodeId(layoutRef.current, registryRef.current, lastSidebarRef.current);
        applyFocus(fallback);
      }
    }, 0);
    return true;
  }, [applyFocus]);

  const move = useCallback(
    (direction: FocusDirection) => {
      if (!enabled) return;

      const focusedId = getFocusedId();
      const scope = getFocusScope();

      if (!focusedId) {
        const start = registryRef.current.has(initialSidebarId)
          ? initialSidebarId
          : defaultSidebarId(registryRef.current);
        setFocusScope('sidebar');
        applyFocus(start, false);
        return;
      }

      if (scope === 'sidebar') {
        if (direction === 'right') {
          setFocusScope('browse');
          const entry = browseEntryNodeId(
            layoutRef.current,
            registryRef.current,
            lastSidebarRef.current,
          );
          applyFocus(entry);
          return;
        }
        const next = resolveNextFocusId(
          focusedId,
          direction,
          registryRef.current,
          layoutRef.current,
          scope,
        );
        if (next) applyFocus(next);
        return;
      }

      if (scope === 'browse' && direction === 'left') {
        const current = registryRef.current.get(focusedId);
        if (current) {
          let blocked = false;
          if (current.region === 'poster') {
            if (current.posterLayout === 'carousel' && (current.colIndex ?? 0) > 0) {
              blocked = true;
            }
            if (current.posterLayout === 'grid') {
              const cols = current.gridColumns ?? 5;
              if ((current.colIndex ?? 0) % cols > 0) blocked = true;
            }
          }
          if (current.region === 'hero') {
            const list = [...registryRef.current.values()]
              .filter((n) => n.region === 'hero')
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            const i = list.findIndex((n) => n.id === focusedId);
            if (i > 0) blocked = true;
          }
          if (current.region === 'homeFilter' || current.region === 'genreFilter') {
            const list = [...registryRef.current.values()]
              .filter((n) => n.region === current.region)
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            const i = list.findIndex((n) => n.id === focusedId);
            if (i > 0) blocked = true;
          }
          if (!blocked) {
            setFocusScope('sidebar');
            applyFocus(lastSidebarRef.current);
            return;
          }
        }
      }

      const next = resolveNextFocusId(
        focusedId,
        direction,
        registryRef.current,
        layoutRef.current,
        scope,
      );
      if (next && next !== focusedId) applyFocus(next);
    },
    [enabled, applyFocus, initialSidebarId],
  );

  const activate = useCallback(() => {
    if (!enabled) return;
    const focusedId = getFocusedId();
    if (!focusedId) return;
    const node = registryRef.current.get(focusedId);
    if (!node) return;
    if (focusedId === 'sidebar:search') {
      onRequestSearchInput?.();
    }
    node.onActivate?.();
  }, [enabled, onRequestSearchInput]);

  const value = useMemo<FocusManagerValue>(
    () => ({
      enabled,
      register,
      unregister,
      focus,
      move,
      activate,
      rememberFocus,
      restoreFocus,
      setBrowseLayout,
      setLastSidebarId,
      enterScope,
    }),
    [
      enabled,
      register,
      unregister,
      focus,
      move,
      activate,
      rememberFocus,
      restoreFocus,
      setBrowseLayout,
      setLastSidebarId,
      enterScope,
    ],
  );

  const handlersRef = useRef<FocusInputHandlers>({
    move: () => {},
    activate: () => {},
    back: () => false,
  });
  handlersRef.current = {
    move,
    activate,
    back: () => {
      if (restoreFocus()) return true;
      return onBack?.() ?? false;
    },
  };

  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add('tv-tizen-widget');
    return () => {
      document.documentElement.classList.remove('tv-tizen-widget');
      clearFocusVisual();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const blockNativeFocus = (e: MouseEvent) => {
      const t = e.target;
      if (!(t instanceof Element) || !t.closest('.tv-app')) return;
      if (t.closest('#tv-sidebar-search, .tv-detail__link-input, input, textarea')) return;
      e.preventDefault();
    };
    document.addEventListener('mousedown', blockNativeFocus, true);
    return () => document.removeEventListener('mousedown', blockNativeFocus, true);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    return installTizenFocusInput(() => handlersRef.current);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || getFocusedId()) return;
    const t = window.setTimeout(() => {
      const start = registryRef.current.has(initialSidebarId)
        ? initialSidebarId
        : defaultSidebarId(registryRef.current);
      setFocusScope('sidebar');
      applyFocus(start, false);
    }, 80);
    return () => window.clearTimeout(t);
  }, [enabled, initialSidebarId, applyFocus]);

  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

export function sidebarIdForNav(nav: string): string {
  switch (nav) {
    case 'search':
      return 'sidebar:search';
    case 'movies':
      return 'sidebar:movies';
    case 'series':
      return 'sidebar:series';
    case 'favorites':
      return 'sidebar:favorites';
    case 'browse':
      return 'sidebar:browse';
    default:
      return 'sidebar:home';
  }
}

export function navFromSidebarId(id: string): string | null {
  if (!SIDEBAR_ORDER.includes(id as (typeof SIDEBAR_ORDER)[number])) return null;
  return id.replace('sidebar:', '');
}