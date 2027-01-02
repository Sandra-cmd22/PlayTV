import type Player from 'video.js/dist/types/player';
import type {
  PlayTvAudioTrack,
  PlayTvPlayer,
  PlayTvPlayerBackend,
  PlayTvSubtitleTrack,
} from '../contract';

/** Adaptador Video.js 8 → `PlayTvPlayer` (não chama `player.dispose()`). */
export class WebPlayerAdapter implements PlayTvPlayer {
  readonly backend: PlayTvPlayerBackend = 'web-videojs';

  private player: Player | null;

  constructor(player: Player | null = null) {
    this.player = player;
  }

  attach(player: Player): void {
    this.player = player;
  }

  private get p(): Player | null {
    const player = this.player;
    if (!player || player.isDisposed()) return null;
    return player;
  }

  isActive(): boolean {
    return this.p !== null;
  }

  async play(): Promise<void> {
    const player = this.p;
    if (!player) return;
    const attempt = player.play();
    if (attempt && typeof (attempt as Promise<void>).catch === 'function') {
      await (attempt as Promise<void>).catch(() => undefined);
    }
  }

  pause(): void {
    this.p?.pause();
  }

  async togglePlay(): Promise<void> {
    const player = this.p;
    if (!player) return;
    if (player.paused()) {
      player.muted(false);
      const vol = player.volume();
      if ((vol ?? 0) === 0) player.volume(1);
      await this.play();
    } else {
      player.pause();
    }
  }

  seek(seconds: number): void {
    const player = this.p;
    if (!player) return;
    const d = player.duration();
    const max = typeof d === 'number' && Number.isFinite(d) ? d : seconds;
    player.currentTime(Math.min(max, Math.max(0, seconds)));
  }

  getCurrentTime(): number {
    const t = this.p?.currentTime();
    return typeof t === 'number' && Number.isFinite(t) ? t : 0;
  }

  getDuration(): number {
    const d = this.p?.duration();
    return typeof d === 'number' && Number.isFinite(d) ? d : 0;
  }

  setVolume(level0to1: number): void {
    const player = this.p;
    if (!player) return;
    const level = Math.min(1, Math.max(0, level0to1));
    player.volume(level);
    player.muted(level === 0);
  }

  getVolume(): number {
    return this.p?.volume() ?? 0;
  }

  setMuted(muted: boolean): void {
    this.p?.muted(muted);
  }

  isMuted(): boolean {
    return Boolean(this.p?.muted());
  }

  setPlaybackRate(rate: number): void {
    const player = this.p;
    if (!player) return;
    const safe = Math.min(4, Math.max(0.25, rate));
    player.playbackRate(safe);
  }

  getPlaybackRate(): number {
    const r = this.p?.playbackRate();
    return typeof r === 'number' && Number.isFinite(r) ? r : 1;
  }

  getAudioTracks(): PlayTvAudioTrack[] {
    return [];
  }

  selectAudioTrack(_id: string): void {
    /* Faixas de áudio embutidas: fase desktop/android; Drive usa links do catálogo. */
  }

  getSubtitleTracks(): PlayTvSubtitleTrack[] {
    const video = this.p?.el() as HTMLVideoElement | undefined;
    if (!video?.textTracks) return [];
    const out: PlayTvSubtitleTrack[] = [];
    for (let i = 0; i < video.textTracks.length; i++) {
      const tr = video.textTracks[i];
      if (tr.kind !== 'subtitles' && tr.kind !== 'captions') continue;
      out.push({
        id: tr.id || String(i),
        label: tr.label || tr.language || `Legenda ${i + 1}`,
        selected: tr.mode === 'showing',
      });
    }
    return out;
  }

  selectSubtitleTrack(id: string): void {
    const video = this.p?.el() as HTMLVideoElement | undefined;
    if (!video?.textTracks) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      const tr = video.textTracks[i];
      const tid = tr.id || String(i);
      tr.mode = tid === id ? 'showing' : 'disabled';
    }
  }

  async loadSubtitle(_url: string, _label?: string): Promise<void> {
    /* Legendas Drive/SubDL continuam via `<track>` em VideoJsDriveVideo. */
  }

  async enterFullscreen(): Promise<void> {
    const el = this.p?.el() as HTMLElement | undefined;
    if (!el) return;
    if (document.fullscreenElement === el) {
      await document.exitFullscreen();
      return;
    }
    await el.requestFullscreen?.();
  }

  userActive(): void {
    this.p?.userActive(true);
  }

  detach(): void {
    this.player = null;
  }
}