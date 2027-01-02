import type { ResolvedSubtitleTrack } from '../../lib/subtitles';

export const SUBTITLE_OFF_ID = '__off__';

export function applyPlayTvSubtitlesToVideo(
  video: HTMLVideoElement | null,
  subtitleTracks: ResolvedSubtitleTrack[],
  activeSubtitleId: string,
  offId: string = SUBTITLE_OFF_ID,
): void {
  if (!video) return;
  for (let i = 0; i < video.textTracks.length; i++) {
    const track = subtitleTracks[i];
    const show =
      track && track.id === activeSubtitleId && activeSubtitleId !== offId;
    video.textTracks[i].mode = show ? 'showing' : 'hidden';
  }
}