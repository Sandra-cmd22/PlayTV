/** Opções padrão do Video.js 8 para stream Drive (barra completa, skip 10s). */
export function buildVideoJsDriveOptions(src: string, sourceType = 'video/mp4') {
  return {
    autoplay: 'muted' as const,
    controls: false,
    preload: 'metadata' as const,
    fluid: false,
    fill: true,
    responsive: false,
    playsinline: true,
    inactivityTimeout: 4200,
    experimentalSvgIcons: true,
    userActions: {
      click: true,
      doubleClick: true,
    },
    sources: [{ src, type: sourceType }],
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
        'progressControl',
        'skipBackward',
        'playToggle',
        'skipForward',
        'currentTimeDisplay',
        'timeDivider',
        'durationDisplay',
        'volumePanel',
        'customControlSpacer',
        'subsCapsButton',
        'playTvSettingsToggleButton',
        'pictureInPictureToggle',
        'fullscreenToggle',
      ],
    },
  };
}