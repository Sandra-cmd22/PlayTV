import {
  actionFromKeyboard,
  subscribeTizenRemote,
  type TizenRemoteAction,
} from '../platform/tizenRemote';
import { isTizenBuild } from '../platform/isTizenBuild';
import { registerTizenTvKeys } from '../platform/tizenTvKeys';
import type { FocusDirection } from './focusTypes';

export interface FocusInputHandlers {
  move: (direction: FocusDirection) => void;
  activate: () => void;
  back: () => boolean;
}

function directionFromAction(action: TizenRemoteAction): FocusDirection | null {
  if (action === 'up') return 'up';
  if (action === 'down') return 'down';
  if (action === 'left') return 'left';
  if (action === 'right') return 'right';
  return null;
}

function dispatchAction(action: TizenRemoteAction, getHandlers: () => FocusInputHandlers): void {
  const h = getHandlers();
  const dir = directionFromAction(action);
  if (dir) {
    h.move(dir);
    return;
  }
  if (action === 'enter') {
    h.activate();
    return;
  }
  if (action === 'back') {
    h.back();
  }
}

export function installTizenFocusInput(getHandlers: () => FocusInputHandlers): () => void {
  if (!isTizenBuild()) return () => {};

  registerTizenTvKeys();
  const retryKeys = window.setTimeout(() => registerTizenTvKeys(), 400);

  /**
   * Capture no window (antes de qualquer stopPropagation no document).
   * Trata setas/Enter/Back e evita scroll do WebView.
   */
  const onKeyDownCapture = (e: KeyboardEvent) => {
    const action = actionFromKeyboard(e);
    if (!action) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.id !== 'tv-sidebar-search' &&
      !active.classList.contains('tv-detail__link-input')
    ) {
      active.blur();
    }
    dispatchAction(action, getHandlers);
  };

  window.addEventListener('keydown', onKeyDownCapture, true);
  document.body.classList.add('tv-tizen-input');

  /** Fallback Samsung (hwkey), ex. Back em alguns firmwares. */
  const unsub = subscribeTizenRemote((action, raw) => {
    if (raw instanceof KeyboardEvent) return;
    dispatchAction(action, getHandlers);
  });

  return () => {
    window.clearTimeout(retryKeys);
    unsub();
    window.removeEventListener('keydown', onKeyDownCapture, true);
    document.body.classList.remove('tv-tizen-input');
  };
}