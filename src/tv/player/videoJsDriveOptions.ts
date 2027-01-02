/** Opções padrão do Video.js 8 para stream Drive (barra completa, skip 10s). */
export const PLAYTV_PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function buildVideoJsDriveOptions(src: string) {
  return {
    autoplay: 'muted' as const,
    controls: true,
    preload: 'metadata' as const,
    fluid: false,
    fill: true,
    responsive: false,
    playsinline: true,
    inactivityTimeout: 4200,
    playbackRates: [...PLAYTV_PLAYBACK_RATES],
    userActions: {
      click: true,
      doubleClick: true,
    },
    sources: [{ src, type: 'video/mp4' }],
    html5: {
      nativeVideoTracks: true,
      nativeAudioTracks: true,
      nativeTextTracks: true,
    },
    controlBar: {
      skipButtons: {
        backward: 10,
        forward: 10,
      },
      pictureInPictureToggle: true,
      children: [
        'skipBackward',
        'playToggle',
        'skipForward',
        'volumePanel',
        'currentTimeDisplay',
        'timeDivider',
        'durationDisplay',
        'progressControl',
        'subsCapsButton',
        'playTvSettingsMenuButton',
        'pictureInPictureToggle',
        'fullscreenToggle',
      ],
    },
  };
}