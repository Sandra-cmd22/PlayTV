import { useEffect, useRef } from 'react';
import type Player from 'video.js/dist/types/player';
import type { ResolvedSubtitleTrack } from '../../lib/subtitles';
import { applyPlayTvSubtitlesToVideo } from '../player/applyPlayTvSubtitles';
import {
  registerPlayTvVideoJsMenus,
  setPlayTvMenus,
  type PlayTvMenusConfig,
} from '../player/playTvVideoJsMenus';
import { buildVideoJsDriveOptions } from '../player/videoJsDriveOptions';

interface Props {
  src: string;
  subtitleTracks: ResolvedSubtitleTrack[];
  activeSubtitleId: string;
  subtitleOffId: string;
  onError?: (detail: { mediaErrorCode?: number }) => void;
  onEnded: () => void;
  onStreamInfo?: (info: { width: number; height: number; duration: number }) => void;
  onPlayerReady?: (player: Player | null) => void;
  onTextTrackModeChange?: () => void;
  playTvMenus?: PlayTvMenusConfig;
  wrapClassName?: string;
  sourceType?: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
}

function setExternalVideoRef(
  ref: React.RefObject<HTMLVideoElement | null> | undefined,
  el: HTMLVideoElement | null,
): void {
  if (!ref) return;
  ref.current = el;
}

export function VideoJsDriveVideo({
  src,
  subtitleTracks,
  activeSubtitleId,
  subtitleOffId,
  onError,
  onEnded,
  onStreamInfo,
  onPlayerReady,
  onTextTrackModeChange,
  playTvMenus,
  wrapClassName = '',
  sourceType = 'video/mp4',
  videoRef: externalVideoRef,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerInstanceRef = useRef<Player | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const onErrorRef = useRef(onError);
  const onEndedRef = useRef(onEnded);
  const onStreamInfoRef = useRef(onStreamInfo);
  const onPlayerReadyRef = useRef(onPlayerReady);
  const onTextTrackModeChangeRef = useRef(onTextTrackModeChange);
  const playTvMenusRef = useRef(playTvMenus);
  const activeSubtitleIdRef = useRef(activeSubtitleId);
  const subtitleTracksRef = useRef(subtitleTracks);

  onErrorRef.current = onError;
  onEndedRef.current = onEnded;
  onStreamInfoRef.current = onStreamInfo;
  onPlayerReadyRef.current = onPlayerReady;
  onTextTrackModeChangeRef.current = onTextTrackModeChange;
  playTvMenusRef.current = playTvMenus;
  activeSubtitleIdRef.current = activeSubtitleId;
  subtitleTracksRef.current = subtitleTracks;

  const trackKey = subtitleTracks.map((t) => t.id).join('|');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let player: Player | null = null;
    let cancelled = false;
    let textTrackChangeHandler: (() => void) | null = null;

    const boot = async () => {
      await import('video.js/dist/video-js.css');
      const mod = await import('video.js');
      const videojs = mod.default;
      registerPlayTvVideoJsMenus(videojs);
      if (cancelled || !containerRef.current) return;

      containerRef.current.replaceChildren();
      const videoEl = document.createElement('video');
      videoEl.className = 'video-js vjs-big-play-centered play-screen__vjs-video';
      videoEl.setAttribute('playsinline', 'true');
      videoEl.crossOrigin = 'anonymous';
      containerRef.current.appendChild(videoEl);
      videoElRef.current = videoEl;
      setExternalVideoRef(externalVideoRef, videoEl);

      for (const tr of subtitleTracks) {
        const trackEl = document.createElement('track');
        trackEl.kind = 'subtitles';
        trackEl.src = tr.vttUrl;
        trackEl.label = tr.label;
        trackEl.srclang = tr.lang;
        videoEl.appendChild(trackEl);
      }

      const prev = videojs.getPlayer(videoEl);
      if (prev && !prev.isDisposed()) prev.dispose();

      player = videojs(videoEl, buildVideoJsDriveOptions(src, sourceType));
      playerInstanceRef.current = player;

      const syncSubs = () => {
        applyPlayTvSubtitlesToVideo(
          videoEl,
          subtitleTracksRef.current,
          activeSubtitleIdRef.current,
          subtitleOffId,
        );
      };

      textTrackChangeHandler = () => onTextTrackModeChangeRef.current?.();
      videoEl.textTracks.addEventListener('change', textTrackChangeHandler);

      player.ready(() => {
        if (!player || player.isDisposed()) return;
        if (playTvMenusRef.current) setPlayTvMenus(player, playTvMenusRef.current);
        syncSubs();
      });

      const emitStreamInfo = () => {
        onStreamInfoRef.current?.({
          width: videoEl.videoWidth,
          height: videoEl.videoHeight,
          duration: player?.duration() ?? 0,
        });
      };

      const onMeta = () => {
        emitStreamInfo();
        syncSubs();
      };

      const tryAudiblePlay = () => {
        if (!player || player.isDisposed()) return;
        player.muted(false);
        player.volume(1);
        const playAttempt = player.play();
        if (playAttempt && typeof playAttempt.catch === 'function') {
          playAttempt.catch(() => {
            if (!player || player.isDisposed()) return;
            player.muted(true);
            void player.play();
          });
        }
      };

      player.on('loadedmetadata', onMeta);
      player.on('loadeddata', emitStreamInfo);
      player.on('resize', emitStreamInfo);
      player.on('error', () => {
        const mediaCode = videoEl.error?.code;
        onErrorRef.current?.({ mediaErrorCode: mediaCode });
      });
      player.on('ended', () => onEndedRef.current());
      player.one('canplay', tryAudiblePlay);
      onPlayerReadyRef.current?.(player);
    };

    void boot();

    return () => {
      cancelled = true;
      if (textTrackChangeHandler && videoElRef.current) {
        videoElRef.current.textTracks.removeEventListener('change', textTrackChangeHandler);
      }
      if (player && !player.isDisposed()) player.dispose();
      onPlayerReadyRef.current?.(null);
      playerInstanceRef.current = null;
      videoElRef.current = null;
      container.replaceChildren();
      setExternalVideoRef(externalVideoRef, null);
    };
  }, [src, sourceType, trackKey, externalVideoRef, subtitleOffId]);

  useEffect(() => {
    activeSubtitleIdRef.current = activeSubtitleId;
    subtitleTracksRef.current = subtitleTracks;
    applyPlayTvSubtitlesToVideo(
      videoElRef.current,
      subtitleTracks,
      activeSubtitleId,
      subtitleOffId,
    );
    const player = playerInstanceRef.current;
    if (player && !player.isDisposed() && playTvMenus) {
      playTvMenusRef.current = playTvMenus;
      setPlayTvMenus(player, playTvMenus);
    }
  }, [activeSubtitleId, subtitleTracks, subtitleOffId, playTvMenus]);

  useEffect(() => {
    if (!playTvMenus) return;
    playTvMenusRef.current = playTvMenus;
    const player = playerInstanceRef.current;
    if (player && !player.isDisposed()) setPlayTvMenus(player, playTvMenus);
  }, [playTvMenus]);

  return (
    <div
      ref={containerRef}
      className={`play-screen__vjs-wrap${wrapClassName ? ` ${wrapClassName}` : ''}`}
      data-vjs-player
    />
  );
}