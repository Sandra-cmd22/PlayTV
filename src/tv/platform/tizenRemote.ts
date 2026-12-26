/**
 * Camada isolada para eventos do controle remoto Samsung (Tizen).
 * Só é instalada quando `VITE_PLATFORM=tizen`; não altera o teclado do navegador.
 */

import { isTizenBuild } from './isTizenBuild';
import { registerTizenTvKeys } from './tizenTvKeys';

export type TizenRemoteAction =
  | 'back'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'enter'
  | 'media-play'
  | 'media-pause'
  | 'media-play-pause'
  | 'media-stop'
  | 'media-fast-forward'
  | 'media-rewind';

export type TizenRemoteHandler = (action: TizenRemoteAction, raw: Event | KeyboardEvent) => void;

const handlers = new Set<TizenRemoteHandler>();

let bridgeInstalled = false;

function emit(action: TizenRemoteAction, raw: Event | KeyboardEvent): void {
  handlers.forEach((fn) => {
    try {
      fn(action, raw);
    } catch {
      /* listener */
    }
  });
}

/** Samsung / Tizen — códigos comuns (variam por modelo). */
const KEY_BACK = 10009;
const KEY_MEDIA_PLAY = 415;
const KEY_MEDIA_PAUSE = 19;
const KEY_MEDIA_PLAY_PAUSE = 10252;
const KEY_MEDIA_STOP = 413;
const KEY_MEDIA_FF = 417;
const KEY_MEDIA_RW = 412;

export function actionFromKeyboard(e: KeyboardEvent): TizenRemoteAction | null {
  if (e.key === 'ArrowUp' || e.keyCode === 38) return 'up';
  if (e.key === 'ArrowDown' || e.keyCode === 40) return 'down';
  if (e.key === 'ArrowLeft' || e.keyCode === 37) return 'left';
  if (e.key === 'ArrowRight' || e.keyCode === 39) return 'right';
  if (e.key === 'Enter' || e.keyCode === 13) return 'enter';
  if (e.keyCode === KEY_BACK || e.key === 'Back' || e.key === 'Backspace') return 'back';

  switch (e.keyCode) {
    case KEY_MEDIA_PLAY:
      return 'media-play';
    case KEY_MEDIA_PAUSE:
      return 'media-pause';
    case KEY_MEDIA_PLAY_PAUSE:
      return 'media-play-pause';
    case KEY_MEDIA_STOP:
      return 'media-stop';
    case KEY_MEDIA_FF:
      return 'media-fast-forward';
    case KEY_MEDIA_RW:
      return 'media-rewind';
    default:
      return null;
  }
}

const HWKEY_MAP: Record<string, TizenRemoteAction> = {
  back: 'back',
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
  enter: 'enter',
};

function onTizenHwKey(e: Event): void {
  const detail = (e as CustomEvent<{ keyName?: string }>).detail;
  const name = detail?.keyName?.toLowerCase();
  if (!name) return;
  const action = HWKEY_MAP[name];
  if (action) emit(action, e);
}

/**
 * Registra listener de ações do controle remoto (somente build Tizen).
 * Retorna função para cancelar a inscrição.
 */
export function subscribeTizenRemote(handler: TizenRemoteHandler): () => void {
  handlers.add(handler);
  return () => handlers.delete(handler);
}

/** Instala bridge uma vez. Seguro chamar em TvApp; no-op na web. */
export function installTizenRemoteBridge(): void {
  if (bridgeInstalled || typeof document === 'undefined') return;
  if (!isTizenBuild()) return;

  bridgeInstalled = true;
  registerTizenTvKeys();
  document.addEventListener('tizenhwkey', onTizenHwKey as EventListener);
}

export function uninstallTizenRemoteBridge(): void {
  if (!bridgeInstalled) return;
  document.removeEventListener('tizenhwkey', onTizenHwKey as EventListener);
  bridgeInstalled = false;
}