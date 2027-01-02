import type Player from 'video.js/dist/types/player';
import { detectPlayTvPlatform, type PlayTvPlatform } from '../platform/detect';
import { getPlayTvDesktopMpvApi } from '../platform/playTvDesktopApi';
import type { PlayTvPlayer, PlayTvPlayerBackend } from './contract';
import { WebPlayerAdapter } from './web/WebPlayerAdapter';

export interface ResolvePlayerBackendInput {
  platform?: PlayTvPlatform;
  /** Reprodução Drive com Video.js (PWA atual). */
  useVideoJsDrive: boolean;
  /** `<video>` HTML sem Video.js (URL direta). */
  useNativeHtmlVideo?: boolean;
}

/**
 * Escolhe o backend de player para o contexto atual.
 * Fase 2: apenas `web-videojs` e `web-html5` (este último ainda sem adapter dedicado).
 */
export function resolvePlayerBackend(input: ResolvePlayerBackendInput): PlayTvPlayerBackend | null {
  const platform = input.platform ?? detectPlayTvPlatform().platform;
  if (platform !== 'web') {
    return platform === 'electron' ? 'desktop-mpv' : 'android-media3';
  }
  if (input.useVideoJsDrive) return 'web-videojs';
  if (input.useNativeHtmlVideo) return 'web-html5';
  return null;
}

/** Cria adaptador Video.js (não registra listeners — PlayScreen mantém sync UI). */
export function createVideoJsPlayer(player: Player): WebPlayerAdapter {
  return new WebPlayerAdapter(player);
}

export interface PlayTvPlayerFactoryResult {
  backend: PlayTvPlayerBackend;
  player: PlayTvPlayer | null;
}

/**
 * Fábrica principal: na Fase 2 só instancia `WebPlayerAdapter` quando há instância Video.js.
 */
export function attachPlayTvPlayerFromVideoJs(
  player: Player | null,
  existing?: PlayTvPlayer | null,
): PlayTvPlayerFactoryResult | null {
  if (existing) {
    existing.detach();
  }
  if (!player || player.isDisposed()) {
    return null;
  }
  const adapter = createVideoJsPlayer(player);
  return { backend: 'web-videojs', player: adapter };
}

/** Indica se o backend resolvido já tem implementação utilizável nesta fase. */
export function isPlayerBackendImplemented(backend: PlayTvPlayerBackend | null): boolean {
  if (backend === 'web-videojs') return true;
  if (backend === 'desktop-mpv') return getPlayTvDesktopMpvApi() != null;
  return false;
}