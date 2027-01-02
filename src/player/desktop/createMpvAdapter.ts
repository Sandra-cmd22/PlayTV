import type { PlayTvDesktopMpvApi } from '../../platform/playTvDesktopApi';
import { DesktopMpvPlayerAdapter } from './DesktopMpvPlayerAdapter';

/** Carregado via `import()` no Electron — não puxado no bundle principal da PWA. */
export function createDesktopMpvPlayer(api: PlayTvDesktopMpvApi): DesktopMpvPlayerAdapter {
  return new DesktopMpvPlayerAdapter(api);
}