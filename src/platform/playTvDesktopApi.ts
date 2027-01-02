export type MpvBridgeEvent =
  | { type: 'time'; seconds: number }
  | { type: 'duration'; seconds: number }
  | { type: 'pause'; paused: boolean }
  | { type: 'volume'; volume: number; muted: boolean }
  | { type: 'ended' }
  | { type: 'error'; message: string }
  | { type: 'load-error'; message: string }
  | {
      type: 'presentation-recovery';
      strategy: 'hwdec-no-reload' | 'audio-unmute';
      reasons: string[];
    };

export type MpvSubtitleApplyPayload =
  | { mode: 'off' }
  | { mode: 'url'; url: string }
  | { mode: 'vtt'; content: string };

/** API exposta pelo preload do Electron (`desktop/preload.ts`). */
export interface PlayTvDesktopMpvApi {
  loadMedia: (options: { url: string; startSeconds?: number }) => Promise<void>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  seek: (seconds: number) => Promise<void>;
  setVolume: (level0to1: number) => Promise<void>;
  setMuted: (muted: boolean) => Promise<void>;
  applySubtitle: (payload: MpvSubtitleApplyPayload) => Promise<void>;
  stop: () => Promise<void>;
  getState: () => Promise<{
    currentTime: number;
    duration: number;
    paused: boolean;
    volume: number;
    muted: boolean;
    idle: boolean;
  }>;
  onEvent: (handler: (event: MpvBridgeEvent) => void) => () => void;
}

export interface PlayTvElectronApi {
  platform: 'electron';
  mpv: PlayTvDesktopMpvApi;
}

declare global {
  interface Window {
    electronAPI?: PlayTvElectronApi;
  }
}

/** Retorna a API mpv no renderer Electron, ou `null` na PWA. */
export function getPlayTvDesktopMpvApi(): PlayTvDesktopMpvApi | null {
  if (typeof window === 'undefined') return null;
  const api = window.electronAPI;
  if (!api || api.platform !== 'electron') return null;
  return api.mpv ?? null;
}