import { useEffect, useState } from 'react';
import type { PlayTvMenusConfig } from '../player/playTvVideoJsMenus';

interface Props {
  open: boolean;
  onClose: () => void;
  config: PlayTvMenusConfig;
}

function IconAudio() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 9v6h4l5 5V4L8 9H4zm11.5 3a4.5 4.5 0 0 0-1.95-3.7v7.4A4.48 4.48 0 0 0 15.5 12z"
        fill="currentColor"
      />
    </svg>
  );
}

function IconSubtitles() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M7 13h4M7 16h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconDisplay() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 20h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconAdvanced() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm8.66 4a7.94 7.94 0 0 0-.12-1l2.11-1.65-2-3.46-2.49 1a8.06 8.06 0 0 0-1.73-1L16 2h-4l-.43 2.89a8.06 8.06 0 0 0-1.73 1l-2.49-1-2 3.46L5.46 11a7.94 7.94 0 0 0 0 2l-2.11 1.65 2 3.46 2.49-1a8.06 8.06 0 0 0 1.73 1L8 22h4l.43-2.89a8.06 8.06 0 0 0 1.73-1l2.49 1 2-3.46L20.54 13c.08-.33.12-.66.12-1z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PlayTvSettingsPanel({ open, onClose, config }: Props) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setAdvancedOpen(false);
      setQualityOpen(false);
    }
  }, [open]);

  if (!open) return null;

  const offSubtitleId =
    config.subtitles.find((s) => s.label === 'Desativadas')?.id ?? '__off__';
  const subsOn = !config.subtitles.find((s) => s.id === offSubtitleId)?.selected;
  const currentQuality =
    config.qualities.find((q) => q.selected)?.label ?? config.qualities[0]?.label ?? '—';
  const hasSelectableQuality = config.qualities.some((q) => q.selectable);

  return (
  <>
    <button
      type="button"
      className="play-tv-settings-backdrop"
      aria-label="Fechar configurações"
      onClick={onClose}
    />
    <aside
      className="play-tv-settings-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Configurações de reprodução"
      onClick={(e) => e.stopPropagation()}
    >
      {config.showAudioSection && config.audios.length > 0 ? (
        <section className="play-tv-settings-section">
          <header className="play-tv-settings-section__head">
            <IconAudio />
            <span>Áudio</span>
          </header>
          <ul className="play-tv-settings-list">
            {config.audios.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  className={`play-tv-settings-list__btn${a.selected ? ' is-active' : ''}`}
                  disabled={config.audios.length < 2}
                  onClick={() => config.onAudio(a.id)}
                >
                  <span className="play-tv-settings-list__mark" aria-hidden>
                    {a.selected ? '✓' : ''}
                  </span>
                  {a.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {config.showSubtitlesSection ? (
        <section className="play-tv-settings-section">
          <header className="play-tv-settings-section__head play-tv-settings-section__head--row">
            <span className="play-tv-settings-section__title">
              <IconSubtitles />
              Legendas
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={subsOn}
              className={`play-tv-settings-toggle${subsOn ? ' is-on' : ''}`}
              onClick={() => {
                if (subsOn) {
                  config.onSubtitle(offSubtitleId);
                  return;
                }
                const first =
                  config.subtitles.find((s) => s.id !== offSubtitleId) ??
                  config.subtitles[0];
                if (first) config.onSubtitle(first.id);
              }}
            >
              <span className="play-tv-settings-toggle__thumb" />
            </button>
          </header>
          <div className="play-tv-settings-pills">
            {config.subtitles
              .filter((s) => s.label !== 'Desativadas')
              .map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`play-tv-settings-pill${s.selected ? ' is-active' : ''}`}
                  onClick={() => config.onSubtitle(s.id)}
                >
                  {s.label}
                </button>
              ))}
            <button
              type="button"
              className={`play-tv-settings-pill${
                config.subtitles.find((s) => s.label === 'Desativadas')?.selected ? ' is-active' : ''
              }`}
              onClick={() =>
                config.onSubtitle(
                  config.subtitles.find((x) => x.label === 'Desativadas')?.id ?? '__off__',
                )
              }
            >
              Desativar
            </button>
          </div>
        </section>
      ) : null}

      <section className="play-tv-settings-section">
        <button
          type="button"
          className="play-tv-settings-row"
          onClick={() => hasSelectableQuality && setQualityOpen((o) => !o)}
        >
          <span className="play-tv-settings-row__left">
            <IconDisplay />
            Qualidade / Resolução
          </span>
          <span className="play-tv-settings-row__right">
            {currentQuality.replace(' · Melhor', '')} (Automática)
            {hasSelectableQuality ? <span className="play-tv-settings-chevron">›</span> : null}
          </span>
        </button>
        {qualityOpen && hasSelectableQuality ? (
          <div className="play-tv-settings-pills play-tv-settings-pills--indent">
            {config.qualities.map((q) => (
              <button
                key={q.id}
                type="button"
                className={`play-tv-settings-pill${q.selected ? ' is-active' : ''}`}
                onClick={() => config.onQuality(q.id)}
              >
                {q.label}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <section className="play-tv-settings-section play-tv-settings-section--last">
        <button
          type="button"
          className="play-tv-settings-row"
          onClick={() => setAdvancedOpen((o) => !o)}
        >
          <span className="play-tv-settings-row__left">
            <IconAdvanced />
            Configurações avançadas
          </span>
          <span className="play-tv-settings-chevron">{advancedOpen ? '⌄' : '›'}</span>
        </button>
        {advancedOpen ? (
          <div className="play-tv-settings-advanced">
            {config.showSubtitleAppearance ? (
              <>
                <p className="play-tv-settings-advanced__label">Tamanho da legenda</p>
                <div className="play-tv-settings-pills">
                  {config.subtitleSizes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`play-tv-settings-pill${s.selected ? ' is-active' : ''}`}
                      onClick={() => config.onSubtitleSize(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <p className="play-tv-settings-advanced__label">Cor da legenda</p>
                <div className="play-tv-settings-pills">
                  {config.subtitleColors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`play-tv-settings-pill${c.selected ? ' is-active' : ''}`}
                      onClick={() => config.onSubtitleColor(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            {config.subdlAvailable ? (
              <button
                type="button"
                className="play-tv-settings-subdl-btn"
                disabled={config.subdlBusy}
                onClick={() => config.onFetchSubdl?.()}
              >
                {config.subdlBusy ? 'Buscando legendas…' : 'Buscar legendas online (SubDL)'}
              </button>
            ) : null}
          </div>
        ) : null}
      </section>
    </aside>
  </>

  );
}