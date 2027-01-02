import type Player from 'video.js/dist/types/player';

export interface PlayTvMenuEntry {
  id: string;
  label: string;
  selected: boolean;
}

export interface PlayTvPlaybackRateEntry {
  rate: number;
  label: string;
  selected: boolean;
}

export interface PlayTvMenusConfig {
  playbackRates: PlayTvPlaybackRateEntry[];
  audios: PlayTvMenuEntry[];
  subtitles: PlayTvMenuEntry[];
  onPlaybackRate: (rate: number) => void;
  onAudio: (id: string) => void;
  onSubtitle: (id: string) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type VideoJsApi = any;

const EMPTY_MENUS: PlayTvMenusConfig = {
  playbackRates: [{ rate: 1, label: '1x', selected: true }],
  audios: [],
  subtitles: [{ id: '__off', label: 'Desativadas', selected: true }],
  onPlaybackRate: () => {},
  onAudio: () => {},
  onSubtitle: () => {},
};

export function getPlayTvMenus(player: Player): PlayTvMenusConfig {
  return (player as Player & { playTvMenus?: PlayTvMenusConfig }).playTvMenus ?? EMPTY_MENUS;
}

export function setPlayTvMenus(player: Player, config: PlayTvMenusConfig): void {
  (player as Player & { playTvMenus?: PlayTvMenusConfig }).playTvMenus = config;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const controlBar = player.getChild('controlBar') as any;
  const settings = controlBar?.getChild?.('playTvSettingsMenuButton');
  settings?.update?.();
  const subs = controlBar?.getChild?.('subsCapsButton');
  subs?.update?.();
}

export function registerPlayTvVideoJsMenus(videojs: VideoJsApi): void {
  if (videojs.__playTvMenusRegistered) return;
  videojs.__playTvMenusRegistered = true;

  const MenuButton = videojs.getComponent('MenuButton');
  const MenuItem = videojs.getComponent('MenuItem');

  class PlayTvSettingsMenuButton extends MenuButton {
    constructor(player: Player, options: Record<string, unknown>) {
      super(player, options);
      this.setIcon('cog');
      this.controlText('Configurações');
    }

    createItems() {
      const config = getPlayTvMenus(this.player_);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const items: any[] = [];

      const addHeading = (text: string) => {
        items.push(
          new MenuItem(this.player_, {
            label: text,
            selectable: false,
            className: 'vjs-playtv-menu-heading',
          }),
        );
      };

      addHeading('Reprodução');
      for (const entry of config.playbackRates) {
        items.push(
          new MenuItem(this.player_, {
            label: entry.label,
            selectable: true,
            selected: entry.selected,
            multiSelectable: false,
            click: () => config.onPlaybackRate(entry.rate),
          }),
        );
      }

      if (config.audios.length) {
        addHeading('Áudio');
        for (const entry of config.audios) {
          items.push(
            new MenuItem(this.player_, {
              label: entry.label,
              selectable: true,
              selected: entry.selected,
              multiSelectable: false,
              click: () => config.onAudio(entry.id),
            }),
          );
        }
      }

      addHeading('Legendas');
      const subs = config.subtitles.length
        ? config.subtitles
        : [{ id: '__off', label: 'Desativadas', selected: true }];
      for (const entry of subs) {
        items.push(
          new MenuItem(this.player_, {
            label: entry.label,
            selectable: true,
            selected: entry.selected,
            multiSelectable: false,
            click: () => config.onSubtitle(entry.id),
          }),
        );
      }

      return items;
    }
  }

  videojs.registerComponent('PlayTvSettingsMenuButton', PlayTvSettingsMenuButton);
}