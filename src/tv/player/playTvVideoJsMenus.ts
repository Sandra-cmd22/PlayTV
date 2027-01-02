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
  subtitles: PlayTvMenuEntry[];
  showSubtitlesSection: boolean;
  showSubtitleAppearance: boolean;
  subdlAvailable: boolean;
  subdlBusy: boolean;
  subtitleSizes: PlayTvAppearanceEntry<PlayTvSubtitleSize>[];
  subtitleColors: PlayTvAppearanceEntry<PlayTvSubtitleColor>[];
  onQuality: (id: string) => void;
  onSubtitle: (id: string) => void;
  onSubtitleSize: (size: PlayTvSubtitleSize) => void;
  onSubtitleColor: (color: PlayTvSubtitleColor) => void;
  onFetchSubdl?: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type VideoJsApi = any;

const EMPTY_MENUS: PlayTvMenusConfig = {
  qualities: [{ id: '_', label: 'Detectando…', selected: true, selectable: false }],
  subtitles: [],
  showSubtitlesSection: false,
  showSubtitleAppearance: false,
  subdlAvailable: false,
  subdlBusy: false,
  subtitleSizes: [],
  subtitleColors: [],
  onQuality: () => {},
  onSubtitle: () => {},
  onSubtitleSize: () => {},
  onSubtitleColor: () => {},
};

export function getPlayTvMenus(player: Player): PlayTvMenusConfig {
  return (player as Player & { playTvMenus?: PlayTvMenusConfig }).playTvMenus ?? EMPTY_MENUS;
}

function settingsMenuButtonFromControlBar(controlBar: {
  getChild?: (name: string) => { update?: () => void } | undefined;
} | undefined) {
  if (!controlBar?.getChild) return undefined;
  return (
    controlBar.getChild('PlayTvSettingsMenuButton') ||
    controlBar.getChild('playtvsettingsmenubutton')
  );
}

export function setPlayTvMenus(player: Player, config: PlayTvMenusConfig): void {
  (player as Player & { playTvMenus?: PlayTvMenusConfig }).playTvMenus = config;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const controlBar = player.getChild('controlBar') as any;
  settingsMenuButtonFromControlBar(controlBar)?.update?.();
}

export function registerPlayTvVideoJsMenus(videojs: VideoJsApi): void {
  if (videojs.__playTvMenusRegistered) return;
  videojs.__playTvMenusRegistered = true;

  const MenuButton = videojs.getComponent('MenuButton');
  const MenuItem = videojs.getComponent('MenuItem');

  class PlayTvSettingsMenuButton extends MenuButton {
    constructor(player: Player, options: Record<string, unknown>) {
      super(player, {
        ...options,
        className: 'vjs-playtv-settings-button',
      });
      this.setIcon('cog');
      this.controlText('Configurações');
    }

    buildCSSClass() {
      return `vjs-playtv-settings-button ${super.buildCSSClass()}`;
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

      const addOption = (opts: {
        label: string;
        selected: boolean;
        selectable: boolean;
        className?: string;
        onPick: () => void;
      }) => {
        items.push(
          new MenuItem(this.player_, {
            label: opts.label,
            selectable: opts.selectable,
            selected: opts.selected,
            multiSelectable: false,
            className: opts.className ?? 'vjs-playtv-menu-option',
            click: () => {
              if (opts.selectable) opts.onPick();
            },
          }),
        );
      };

      addHeading('Vídeo');
      for (const entry of config.qualities) {
        addOption({
          label: entry.label,
          selected: entry.selected,
          selectable: entry.selectable,
          className: entry.selectable ? 'vjs-playtv-menu-option' : 'vjs-playtv-menu-static',
          onPick: () => config.onQuality(entry.id),
        });
      }

      if (config.showSubtitlesSection) {
        addHeading('Legendas');
        for (const entry of config.subtitles) {
          addOption({
            label: entry.label,
            selected: entry.selected,
            selectable: true,
            onPick: () => config.onSubtitle(entry.id),
          });
        }

        if (config.subdlAvailable) {
          addOption({
            label: config.subdlBusy ? 'Buscando legendas online…' : 'Buscar legendas (SubDL)',
            selected: false,
            selectable: !config.subdlBusy,
            className: 'vjs-playtv-menu-option vjs-playtv-menu-action',
            onPick: () => config.onFetchSubdl?.(),
          });
        }

        if (config.showSubtitleAppearance) {
          addHeading('Tamanho da legenda');
          for (const entry of config.subtitleSizes) {
            addOption({
              label: entry.label,
              selected: entry.selected,
              selectable: true,
              onPick: () => config.onSubtitleSize(entry.id),
            });
          }

          addHeading('Cor da legenda');
          for (const entry of config.subtitleColors) {
            addOption({
              label: entry.label,
              selected: entry.selected,
              selectable: true,
              onPick: () => config.onSubtitleColor(entry.id),
            });
          }
        }
      }

      return items;
    }
  }

  videojs.registerComponent('PlayTvSettingsMenuButton', PlayTvSettingsMenuButton);
}