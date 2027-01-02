import type Player from 'video.js/dist/types/player';
import type { PlaybackQualityMenuOption } from './playbackQualityOptions';
import type { PlayTvSubtitleColor, PlayTvSubtitleSize } from './playTvSubtitleStyle';

export interface PlayTvMenuEntry {
  id: string;
  label: string;
  selected: boolean;
}

export interface PlayTvAppearanceEntry<T extends string = string> {
  id: T;
  label: string;
  selected: boolean;
}

export interface PlayTvMenusConfig {
  qualities: PlaybackQualityMenuOption[];
  audios: PlayTvMenuEntry[];
  showAudioSection: boolean;
  subtitles: PlayTvMenuEntry[];
  showSubtitlesSection: boolean;
  showSubtitleAppearance: boolean;
  subdlAvailable: boolean;
  subdlBusy: boolean;
  subtitleSizes: PlayTvAppearanceEntry<PlayTvSubtitleSize>[];
  subtitleColors: PlayTvAppearanceEntry<PlayTvSubtitleColor>[];
  onQuality: (id: string) => void;
  onAudio: (id: string) => void;
  onSubtitle: (id: string) => void;
  onSubtitleSize: (size: PlayTvSubtitleSize) => void;
  onSubtitleColor: (color: PlayTvSubtitleColor) => void;
  onFetchSubdl?: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type VideoJsApi = any;

export const PLAYTV_SETTINGS_EVENT = 'playtvsettings';

export function registerPlayTvVideoJsMenus(videojs: VideoJsApi): void {
  if (videojs.__playTvMenusRegistered) return;
  videojs.__playTvMenusRegistered = true;

  const Button = videojs.getComponent('Button');

  class PlayTvSettingsToggleButton extends Button {
    constructor(player: Player, options: Record<string, unknown>) {
      super(player, {
        ...options,
        className: 'vjs-playtv-settings-button',
      });
      this.setIcon('cog');
      this.controlText('Configurações');
      this.addClass('vjs-playtv-settings-toggle');
    }

    buildCSSClass() {
      return `vjs-playtv-settings-toggle ${super.buildCSSClass()}`;
    }

    handleClick() {
      this.player_.trigger(PLAYTV_SETTINGS_EVENT);
    }
  }

  videojs.registerComponent('PlayTvSettingsToggleButton', PlayTvSettingsToggleButton);
  /** @deprecated alias para opções antigas da barra */
  videojs.registerComponent('PlayTvSettingsMenuButton', PlayTvSettingsToggleButton);
}