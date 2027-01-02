import {
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { PlayTvMenusConfig } from '../../player/playTvVideoJsMenus';
import { IconBack } from '../PlayerIcons';

const icons = {
  play: (
    <path
      d="M6 4.8a1 1 0 0 1 1.5-.86l12 7.2a1 1 0 0 1 0 1.72l-12 7.2A1 1 0 0 1 6 19.2z"
      fill="currentColor"
      stroke="none"
    />
  ),
  pause: (
    <>
      <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  back10: (
    <>
      <path d="M4 11a8 8 0 1 0 8-8H6m0 0 3-2M6 3l3 3" />
      <text
        x="12"
        y="15"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontSize="8"
        fontWeight="700"
      >
        10
      </text>
    </>
  ),
  next10: (
    <>
      <path d="M20 11a8 8 0 1 1-8-8h6m0 0-3-2m3 2-3 3" />
      <text
        x="12"
        y="15"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontSize="8"
        fontWeight="700"
      >
        10
      </text>
    </>
  ),
  volume: <path d="M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />,
  mute: <path d="M11 5 6 9H3v6h3l5 4zM16 9l5 6m0-6-5 6" />,
  captions: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
      <path d="M10.5 9.6a2.5 2.5 0 1 0 0 4.8m7-4.8a2.5 2.5 0 1 0 0 4.8" />
    </>
  ),
  settings: (
    <>
      <path d="M9.6 3h4.8l.5 2.3 1.6.9 2.2-.7 2.4 4.1-1.7 1.6v1.7l1.7 1.6-2.4 4.1-2.2-.7-1.6.9-.5 2.2H9.6l-.5-2.2-1.6-.9-2.2.7-2.4-4.1 1.7-1.6v-1.7L2.9 9.6l2.4-4.1 2.2.7 1.6-.9z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  fullscreen: <path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4" />,
  minimize: <path d="M4 8h4V4m12 4h-4V4M8 20v-4H4m12 4v-4h4" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  screen: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8m-4-4v4" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
  arrow: <path d="m12 5-7 7 7 7m-7-7h15" />,
  check: <path d="m5 12 4 4L19 6" />,
} as const;

type IconName = keyof typeof icons;

function Icon({ name, className = 'drive-player-icon drive-player-icon--md' }: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {icons[name]}
    </svg>
  );
}

function Control({
  label,
  icon,
  onClick,
  active,
  expanded,
}: {
  label: string;
  icon: IconName;
  onClick: () => void;
  active?: boolean;
  expanded?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      aria-controls={expanded ? 'drive-player-settings' : undefined}
      onClick={onClick}
      className={`drive-player-control${active ? ' is-active' : ''}`}
    >
      <Icon name={icon} />
    </button>
  );
}

function Slider({
  label,
  value,
  max,
  onChange,
  valueText,
  className = '',
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
  valueText: string;
  className?: string;
}) {
  const safeMax = max > 0 ? max : 1;
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      min={0}
      max={safeMax}
      step={label === 'Posição da reprodução' ? 0.25 : 1}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      style={{ '--progress': `${(value / safeMax) * 100}%` } as CSSProperties}
      className={`drive-player-slider ${className}`.trim()}
    />
  );
}

function SettingRow({
  children,
  onClick,
  setting,
  pressed,
}: {
  children: ReactNode;
  onClick: () => void;
  setting?: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      data-setting={setting}
      aria-pressed={pressed}
      onClick={onClick}
      className="drive-player-settings-row"
    >
      {children}
    </button>
  );
}

export type DriveSettingsPane = 'subtitle' | 'language' | 'resolution';

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

export interface DrivePlayerChromeProps {
  visible: boolean;
  title: string;
  metaYear?: number;
  metaGenre?: string;
  seriesLabel?: string;
  time: number;
  duration: number;
  playing: boolean;
  volume: number;
  muted: boolean;
  fullscreen: boolean;
  notice?: string;
  settingsOpen: boolean;
  settingsPane: DriveSettingsPane | null;
  menus: PlayTvMenusConfig;
  subdlMessage?: string;
  onClosePlayer: () => void;
  onSeek: (seconds: number) => void;
  onSeekRelative: (delta: number) => void;
  onTogglePlay: () => void;
  onVolumeChange: (pct: number) => void;
  onToggleMute: () => void;
  onToggleCaptions: () => void;
  onOpenSettings: (open: boolean) => void;
  onSettingsPane: (pane: DriveSettingsPane | null) => void;
  onToggleFullscreen: () => void;
  onPickSubtitle: (id: string) => void;
  onPickAudio: (id: string) => void;
  onPickQuality: (id: string) => void;
}

function subtitleSummary(menus: PlayTvMenusConfig): string {
  const off = menus.subtitles.find((s) => s.selected && s.label === 'Desativadas');
  if (off) return 'Desativada';
  const cur = menus.subtitles.find((s) => s.selected);
  return cur?.label ?? 'Desativada';
}

function audioSummary(menus: PlayTvMenusConfig): string {
  const cur = menus.audios.find((a) => a.selected);
  return cur?.label ?? '—';
}

function qualitySummary(menus: PlayTvMenusConfig): string {
  const cur = menus.qualities.find((q) => q.selected);
  if (!cur) return 'Automática';
  return cur.label.replace(' · Melhor', '');
}

export function DrivePlayerChrome({
  visible,
  title,
  metaYear,
  metaGenre,
  seriesLabel,
  time,
  duration,
  playing,
  volume,
  muted,
  fullscreen,
  notice,
  settingsOpen,
  settingsPane,
  menus,
  subdlMessage = '',
  onClosePlayer,
  onSeek,
  onSeekRelative,
  onTogglePlay,
  onVolumeChange,
  onToggleMute,
  onToggleCaptions,
  onOpenSettings,
  onSettingsPane,
  onToggleFullscreen,
  onPickSubtitle,
  onPickAudio,
  onPickQuality,
}: DrivePlayerChromeProps) {
  const panelRef = useRef<HTMLElement>(null);
  const gearRef = useRef<HTMLDivElement>(null);
  const restoreRow = useRef<DriveSettingsPane | null>(null);

  const effectiveVolume = muted ? 0 : volume;
  const captionsActive = subtitleSummary(menus) !== 'Desativada';

  const settingRows: {
    key: DriveSettingsPane;
    name: string;
    icon: IconName;
    summary: string;
    show: boolean;
  }[] = [
    {
      key: 'subtitle',
      name: 'Legenda',
      icon: 'captions',
      summary: subtitleSummary(menus),
      show: menus.showSubtitlesSection,
    },
    {
      key: 'language',
      name: 'Idioma',
      icon: 'volume',
      summary: audioSummary(menus),
      show: menus.showAudioSection && menus.audios.length > 0,
    },
    {
      key: 'resolution',
      name: 'Resolução',
      icon: 'screen',
      summary: qualitySummary(menus),
      show: menus.qualities.length > 0,
    },
  ];

  const paneMeta = settingRows.find((r) => r.key === settingsPane);

  useEffect(() => {
    if (settingsPane) {
      panelRef.current?.querySelector<HTMLButtonElement>('[data-back]')?.focus();
    } else if (restoreRow.current) {
      panelRef.current
        ?.querySelector<HTMLButtonElement>(`[data-setting="${restoreRow.current}"]`)
        ?.focus();
      restoreRow.current = null;
    }
  }, [settingsPane]);

  function closeMenu() {
    onOpenSettings(false);
    onSettingsPane(null);
    gearRef.current?.querySelector('button')?.focus();
  }

  function backToSettings() {
    restoreRow.current = settingsPane;
    onSettingsPane(null);
  }

  function subtitleChoices(): { id: string; label: string; selected: boolean }[] {
    const rows = menus.subtitles.map((s) => ({
      id: s.id,
      label: s.label === 'Desativadas' ? 'Desativada' : s.label,
      selected: s.selected,
    }));
    return rows;
  }

  return (
    <div
      className={`drive-player-chrome${visible ? ' is-visible' : ''}`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && settingsOpen) {
          event.stopPropagation();
          if (settingsPane) backToSettings();
          else closeMenu();
        }
      }}
    >
      <header className="drive-player-chrome__header">
        <button
          type="button"
          className="drive-player-chrome__back"
          onClick={onClosePlayer}
          aria-label="Voltar"
        >
          <IconBack />
        </button>
        <div className="drive-player-chrome__titles">
          {seriesLabel ? <p className="drive-player-chrome__series">{seriesLabel}</p> : null}
          <h1 className="drive-player-chrome__title">{title}</h1>
          {(metaYear || metaGenre) && (
            <p className="drive-player-chrome__meta">
              {metaYear ? <span>{metaYear}</span> : null}
              {metaYear && metaGenre ? (
                <span aria-hidden="true" className="drive-player-chrome__meta-dot" />
              ) : null}
              {metaGenre ? <span>{metaGenre}</span> : null}
            </p>
          )}
        </div>
      </header>

      <div className="drive-player-chrome__body">
        {settingsOpen ? (
          <section
            id="drive-player-settings"
            ref={panelRef}
            aria-label={paneMeta?.name ?? 'Configurações'}
            className="drive-player-settings"
          >
            <div className="drive-player-settings__toolbar">
              {settingsPane ? (
                <button
                  type="button"
                  data-back
                  aria-label="Voltar às configurações"
                  onClick={backToSettings}
                  className="drive-player-control drive-player-control--inset"
                >
                  <Icon name="arrow" className="drive-player-icon drive-player-icon--sm" />
                </button>
              ) : null}
              <h2 className="drive-player-settings__heading">
                {paneMeta?.name ?? 'Configurações'}
              </h2>
              <button
                type="button"
                aria-label="Fechar configurações"
                onClick={closeMenu}
                className="drive-player-control drive-player-control--inset"
              >
                <Icon name="close" className="drive-player-icon drive-player-icon--xs" />
              </button>
            </div>

            {settingsPane === 'subtitle' ? (
              <div role="group" aria-label="Legenda" className="drive-player-settings__list">
                {subtitleChoices().map((choice) => (
                  <SettingRow
                    key={choice.id}
                    pressed={choice.selected}
                    onClick={() => {
                      onPickSubtitle(choice.id);
                      backToSettings();
                    }}
                  >
                    <span className="drive-player-settings-row__label">{choice.label}</span>
                    {choice.selected ? (
                      <Icon name="check" className="drive-player-icon drive-player-icon--sm" />
                    ) : null}
                  </SettingRow>
                ))}
                {menus.subdlAvailable ? (
                  <>
                    <button
                      type="button"
                      className="drive-player-settings-subdl"
                      disabled={menus.subdlBusy}
                      onClick={() => menus.onFetchSubdl?.()}
                    >
                      {menus.subdlBusy ? 'Buscando legendas…' : 'Buscar legendas online (SubDL)'}
                    </button>
                    {subdlMessage ? (
                      <p className="drive-player-settings-subdl-msg" role="status">
                        {subdlMessage}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : null}

            {settingsPane === 'language' ? (
              <div role="group" aria-label="Idioma" className="drive-player-settings__list">
                {menus.audios.map((a) => (
                  <SettingRow
                    key={a.id}
                    pressed={a.selected}
                    onClick={() => {
                      onPickAudio(a.id);
                      backToSettings();
                    }}
                  >
                    <span className="drive-player-settings-row__label">{a.label}</span>
                    {a.selected ? (
                      <Icon name="check" className="drive-player-icon drive-player-icon--sm" />
                    ) : null}
                  </SettingRow>
                ))}
              </div>
            ) : null}

            {settingsPane === 'resolution' ? (
              <div role="group" aria-label="Resolução" className="drive-player-settings__list">
                {menus.qualities.map((q) => (
                  <SettingRow
                    key={q.id}
                    pressed={q.selected}
                    onClick={() => {
                      if (!q.selectable) return;
                      onPickQuality(q.id);
                      backToSettings();
                    }}
                  >
                    <span className="drive-player-settings-row__label">{q.label}</span>
                    {q.selected ? (
                      <Icon name="check" className="drive-player-icon drive-player-icon--sm" />
                    ) : null}
                  </SettingRow>
                ))}
              </div>
            ) : null}

            {!settingsPane ? (
              <div className="drive-player-settings__menu">
                {settingRows
                  .filter((row) => row.show)
                  .map((item) => (
                    <SettingRow
                      key={item.key}
                      setting={item.key}
                      onClick={() => onSettingsPane(item.key)}
                    >
                      <span className="drive-player-settings-row__icon">
                        <Icon name={item.icon} className="drive-player-icon drive-player-icon--xs" />
                      </span>
                      <span className="drive-player-settings-row__label">{item.name}</span>
                      <span className="drive-player-settings-row__value">{item.summary}</span>
                      <Icon
                        name="chevron"
                        className="drive-player-icon drive-player-icon--chevron"
                      />
                    </SettingRow>
                  ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {notice ? (
          <p role="status" className="drive-player-notice">
            {notice}
          </p>
        ) : null}
      </div>

      <footer className="drive-player-chrome__footer" aria-label="Controles de reprodução">
        <Slider
          label="Posição da reprodução"
          value={time}
          max={duration}
          onChange={onSeek}
          valueText={`${formatClock(time)} de ${formatClock(duration)}`}
        />

        <div className="drive-player-chrome__controls">
          <div className="drive-player-chrome__controls-left">
            <Control
              label={playing ? 'Pausar' : 'Reproduzir'}
              icon={playing ? 'pause' : 'play'}
              onClick={onTogglePlay}
            />
            <Control
              label="Voltar 10 segundos"
              icon="back10"
              onClick={() => onSeekRelative(-10)}
            />
            <Control
              label="Avançar 10 segundos"
              icon="next10"
              onClick={() => onSeekRelative(10)}
            />
            <Control
              label={effectiveVolume === 0 ? 'Ativar som' : 'Silenciar'}
              icon={effectiveVolume === 0 ? 'mute' : 'volume'}
              onClick={onToggleMute}
            />
            <div className="drive-player-chrome__volume-slider">
              <Slider
                label="Volume"
                value={effectiveVolume}
                max={100}
                onChange={(value) => onVolumeChange(value)}
                valueText={`${Math.round(effectiveVolume)}%`}
              />
            </div>
            <span className="drive-player-chrome__time">
              {formatClock(time)}
              <span className="drive-player-chrome__time-sep">/</span>
              <span className="drive-player-chrome__time-total">{formatClock(duration)}</span>
            </span>
          </div>

          <div className="drive-player-chrome__controls-right">
            <Control
              label="Legendas"
              icon="captions"
              active={captionsActive}
              onClick={onToggleCaptions}
            />
            <div ref={gearRef}>
              <Control
                label="Configurações"
                icon="settings"
                active={settingsOpen}
                expanded={settingsOpen}
                onClick={() => {
                  if (settingsOpen) closeMenu();
                  else onOpenSettings(true);
                }}
              />
            </div>
            <Control
              label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              icon={fullscreen ? 'minimize' : 'fullscreen'}
              onClick={onToggleFullscreen}
            />
          </div>
        </div>
      </footer>
    </div>
  );
}