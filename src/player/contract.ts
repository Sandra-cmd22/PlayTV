/** Backend concreto do motor de reprodução. */
export type PlayTvPlayerBackend = 'web-videojs' | 'web-html5' | 'desktop-mpv' | 'android-media3';

export interface PlayTvAudioTrack {
  id: string;
  label: string;
  selected: boolean;
}

export interface PlayTvSubtitleTrack {
  id: string;
  label: string;
  selected: boolean;
}

export interface PlayTvPlayOptions {
  url: string;
  mimeType?: string;
  autoplay?: boolean;
  startSeconds?: number;
}

export type PlayTvPlayerEvent =
  | 'play'
  | 'pause'
  | 'timeupdate'
  | 'durationchange'
  | 'ended'
  | 'error'
  | 'volumechange';

export type PlayTvPlayerEventHandler = () => void;

/**
 * Contrato comum do player (PWA Video.js hoje; mpv / Media3 nas fases seguintes).
 * Implementações não devem destruir recursos externos no `detach()` — apenas soltar referências.
 */
export interface PlayTvPlayer {
  readonly backend: PlayTvPlayerBackend;

  isActive(): boolean;

  play(): Promise<void>;
  pause(): void;
  togglePlay(): Promise<void>;

  seek(seconds: number): void;
  getCurrentTime(): number;
  getDuration(): number;

  setVolume(level0to1: number): void;
  getVolume(): number;
  setMuted(muted: boolean): void;
  isMuted(): boolean;

  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;

  getAudioTracks(): PlayTvAudioTrack[];
  selectAudioTrack(id: string): void;

  getSubtitleTracks(): PlayTvSubtitleTrack[];
  selectSubtitleTrack(id: string): void;
  loadSubtitle(url: string, label?: string): Promise<void>;

  enterFullscreen(): Promise<void>;

  /** Remove listeners internos; não dispose do Video.js / mpv. */
  detach(): void;
}