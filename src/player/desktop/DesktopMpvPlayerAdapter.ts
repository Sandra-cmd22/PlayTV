import type { MpvBridgeEvent, PlayTvDesktopMpvApi } from '../../platform/playTvDesktopApi';
import type {
  PlayTvAudioTrack,
  PlayTvPlayer,
  PlayTvPlayerBackend,
  PlayTvSubtitleTrack,
} from '../contract';

/** Renderer → main process → subprocesso mpv (Fase 3). */
export class DesktopMpvPlayerAdapter implements PlayTvPlayer {
  readonly backend: PlayTvPlayerBackend = 'desktop-mpv';

  private alive = true;
  private snapshot = {
    currentTime: 0,
    duration: 0,
    volume: 1,
    muted: false,
    paused: true,
  };

  private readonly api: PlayTvDesktopMpvApi;

  constructor(api: PlayTvDesktopMpvApi) {
    this.api = api;
  }

  ingestEvent(event: MpvBridgeEvent): void {
    switch (event.type) {
      case 'time':
        this.snapshot.currentTime = event.seconds;
        break;
      case 'duration':
        this.snapshot.duration = event.seconds;
        break;
      case 'volume':
        this.snapshot.volume = event.volume;
        this.snapshot.muted = event.muted;
        break;
      case 'pause':
        this.snapshot.paused = event.paused;
        break;
      default:
        break;
    }
  }

  isActive(): boolean {
    return this.alive;
  }

  async play(): Promise<void> {
    await this.api.play();
  }

  pause(): void {
    void this.api.pause();
  }

  async togglePlay(): Promise<void> {
    const state = await this.api.getState();
    if (state.paused) {
      if ((state.volume ?? 0) === 0) {
        await this.api.setVolume(1);
      }
      await this.api.setMuted(false);
      await this.play();
    } else {
      this.pause();
    }
  }

  seek(seconds: number): void {
    void this.api.seek(seconds);
  }

  getCurrentTime(): number {
    return this.snapshot.currentTime;
  }

  getDuration(): number {
    return this.snapshot.duration;
  }

  setVolume(level0to1: number): void {
    void this.api.setVolume(level0to1);
  }

  getVolume(): number {
    return this.snapshot.volume;
  }

  setMuted(muted: boolean): void {
    void this.api.setMuted(muted);
  }

  isMuted(): boolean {
    return this.snapshot.muted;
  }

  setPlaybackRate(_rate: number): void {
    /* mpv: fase futura via set_property speed */
  }

  getPlaybackRate(): number {
    return 1;
  }

  getAudioTracks(): PlayTvAudioTrack[] {
    return [];
  }

  selectAudioTrack(_id: string): void {}

  getSubtitleTracks(): PlayTvSubtitleTrack[] {
    return [];
  }

  selectSubtitleTrack(_id: string): void {}

  async loadSubtitle(url: string, _label?: string): Promise<void> {
    await this.api.applySubtitle({ mode: 'url', url });
  }

  async enterFullscreen(): Promise<void> {
    await document.documentElement.requestFullscreen?.();
  }

  detach(): void {
    this.alive = false;
    void this.api.stop();
  }
}