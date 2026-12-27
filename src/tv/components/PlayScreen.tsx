import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { driveProxiedMediaUrl } from '../../lib/googleDriveResolve';
import { isMediaProxyConfigured } from '../../lib/mediaProxy';
import { playbackSourceForUrl } from '../../lib/playLinks';
import type { AnyTitulo, VideoLink } from '../../types/catalog';
import {
  IconBack,
  IconForward,
  IconFullscreen,
  IconPause,
  IconPlay,
  IconQuality,
  IconRewind,
  IconSubtitles,
} from './PlayerIcons';
import '../player.css';

interface Props {
  titulo: AnyTitulo;
  link: VideoLink;
  onClose: () => void;
}

type QualityOption = 'auto';

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const UI_HIDE_MS = 3200;

/** Player estilo streaming: overlay com ícones, vídeo HTML5 / embed. */
export function PlayScreen({ titulo, link, onClose }: Props) {
  const playback = useMemo(() => playbackSourceForUrl(link.url), [link.url]);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<number | null>(null);

  const driveProxySrc =
    playback.kind === 'drive'
      ? driveProxiedMediaUrl(playback.fileId, playback.driveResourceKey)
      : null;

  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() =>
    playback.kind === 'drive' ? 'loading' : 'ready',
  );
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [uiVisible, setUiVisible] = useState(true);
  const [subsOn, setSubsOn] = useState(false);
  const [menu, setMenu] = useState<'subs' | 'quality' | null>(null);
  const [quality, setQuality] = useState<QualityOption>('auto');
  const [textTrackCount, setTextTrackCount] = useState(0);

  const isDrive = playback.kind === 'drive';
  const videoSrc =
    playback.kind === 'native'
      ? playback.src
      : isDrive && driveProxySrc
        ? driveProxySrc
        : null;

  const isHtmlVideo = Boolean(videoSrc);
  const embed =
    !isHtmlVideo && playback.kind === 'gofile'
      ? playback.embedSrc
      : !isHtmlVideo && (playback.kind === 'embed' || playback.kind === 'external')
        ? playback.src
        : '';

  const bumpUi = useCallback(() => {
    setUiVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!menu) setUiVisible(false);
    }, UI_HIDE_MS);
  }, [menu]);

  useEffect(() => {
    bumpUi();
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [bumpUi]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
      if (e.key === ' ' && videoRef.current) {
        e.preventDefault();
        if (videoRef.current.paused) void videoRef.current.play();
        else videoRef.current.pause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!isDrive) return;
    if (!driveProxySrc) {
      setPhase('error');
      setError(
        import.meta.env.PROD && !isMediaProxyConfigured()
          ? 'Proxy de vídeo não configurado (VITE_MEDIA_PROXY_URL).'
          : 'Não foi possível montar o link deste vídeo no Drive.',
      );
      return;
    }
    setError('');
    setPhase('loading');
    const probe = async () => {
      try {
        const head = await fetch(driveProxySrc, { method: 'HEAD', mode: 'cors' });
        const type = head.headers.get('content-type') ?? '';
        if (!head.ok || type.includes('text/html') || type.includes('application/json')) {
          let msg =
            'Este vídeo não está disponível no Google Drive (link morto, removido ou sem partilha “qualquer pessoa com o link”).';
          if (type.includes('application/json')) {
            try {
              const body = (await head.json()) as { error?: string };
              if (body.error === 'drive_not_streamable') {
                msg =
                  'O Google Drive não liberou este arquivo para streaming. Verifique se o ficheiro ainda existe e está partilhado como “Qualquer pessoa com o link”.';
              }
            } catch {
              /* ignore */
            }
          }
          setPhase('error');
          setError(msg);
          return;
        }
        setPhase('ready');
      } catch {
        setPhase('error');
        setError('Não foi possível ligar ao servidor de vídeo. Tente outro filme ou mais tarde.');
      }
    };
    void probe();
  }, [isDrive, driveProxySrc]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = subsOn ? 'showing' : 'hidden';
    }
  }, [subsOn, videoSrc, phase]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
    bumpUi();
  }, [bumpUi]);

  const seek = useCallback(
    (sec: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + sec));
      bumpUi();
    },
    [bumpUi],
  );

  const onSeekInput = (value: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = value;
    setT(value);
    bumpUi();
  };

  const onVideoError = useCallback(() => {
    setPhase('error');
    setError('Erro ao reproduzir. Tente outro link.');
  }, []);

  const toggleFullscreen = () => {
    const root = stageRef.current;
    if (!root) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.requestFullscreen?.();
    bumpUi();
  };

  const hasTextTracks = textTrackCount > 0;

  const showVideo = isHtmlVideo && phase !== 'error';
  const showChrome = isHtmlVideo && phase === 'ready';

  return (
    <div
      className="play-screen"
      role="dialog"
      aria-modal="true"
      aria-label={`Assistir ${titulo.titulo}`}
    >
      <div
        ref={stageRef}
        className="play-screen__stage"
        onMouseMove={bumpUi}
        onTouchStart={bumpUi}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('.play-screen__ui')) return;
          togglePlay();
        }}
      >
        {phase === 'loading' && isDrive ? (
          <p className="play-screen__hint">Carregando vídeo…</p>
        ) : null}
        {phase === 'error' ? (
          <div className="play-screen__hint play-screen__hint--err">
            <p>{error}</p>
          </div>
        ) : null}

        {showVideo ? (
          <video
            ref={videoRef}
            className="play-screen__video"
            src={videoSrc!}
            autoPlay
            playsInline
            controls={false}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={() => setT(videoRef.current?.currentTime ?? 0)}
            onLoadedMetadata={() => {
              setDur(videoRef.current?.duration ?? 0);
              setTextTrackCount(videoRef.current?.textTracks.length ?? 0);
            }}
            onError={onVideoError}
          />
        ) : null}

        {embed && phase !== 'error' ? (
          <iframe
            className="play-screen__embed"
            src={embed}
            title={titulo.titulo}
            allow="autoplay; fullscreen; encrypted-media"
            allowFullScreen
          />
        ) : null}

        <div
          className={`play-screen__ui${uiVisible || menu ? ' is-visible' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="play-screen__shade play-screen__shade--top" aria-hidden />
          <div className="play-screen__shade play-screen__shade--bottom" aria-hidden />

          <header className="play-screen__top">
            <button
              type="button"
              className="play-screen__icon-btn play-screen__icon-btn--ghost"
              onClick={onClose}
              aria-label="Voltar"
            >
              <IconBack />
            </button>
            <h1 className="play-screen__heading">{titulo.titulo}</h1>
          </header>

          {showChrome ? (
            <footer className="play-screen__bottom">
              <div className="play-screen__progress">
                <input
                  type="range"
                  className="play-screen__seek"
                  min={0}
                  max={dur || 1}
                  step={0.25}
                  value={t}
                  onChange={(e) => onSeekInput(Number(e.target.value))}
                  aria-label="Posição"
                />
                <div className="play-screen__times">
                  <span>{fmt(t)}</span>
                  <span>{fmt(dur)}</span>
                </div>
              </div>

              <div className="play-screen__toolbar">
                <button
                  type="button"
                  className="play-screen__icon-btn"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pausar' : 'Reproduzir'}
                >
                  {playing ? <IconPause size={28} /> : <IconPlay size={28} />}
                </button>
                <button
                  type="button"
                  className="play-screen__icon-btn"
                  onClick={() => seek(-10)}
                  aria-label="Voltar 10 segundos"
                >
                  <IconRewind />
                </button>
                <button
                  type="button"
                  className="play-screen__icon-btn"
                  onClick={() => seek(10)}
                  aria-label="Avançar 10 segundos"
                >
                  <IconForward />
                </button>

                <div className="play-screen__toolbar-spacer" />

                <div className="play-screen__menu-wrap">
                  <button
                    type="button"
                    className={`play-screen__icon-btn${subsOn ? ' is-active' : ''}${!hasTextTracks ? ' is-disabled' : ''}`}
                    onClick={() => {
                      if (!hasTextTracks) return;
                      setSubsOn((v) => !v);
                      setMenu(null);
                      bumpUi();
                    }}
                    aria-label="Legendas"
                    aria-pressed={subsOn}
                  >
                    <IconSubtitles />
                  </button>
                </div>

                <div className="play-screen__menu-wrap">
                  <button
                    type="button"
                    className={`play-screen__icon-btn${menu === 'quality' ? ' is-active' : ''}`}
                    onClick={() => setMenu((m) => (m === 'quality' ? null : 'quality'))}
                    aria-label="Qualidade"
                    aria-expanded={menu === 'quality'}
                  >
                    <IconQuality />
                  </button>
                  {menu === 'quality' ? (
                    <div className="play-screen__menu" role="menu">
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={quality === 'auto'}
                        className="play-screen__menu-item is-checked"
                        onClick={() => {
                          setQuality('auto');
                          setMenu(null);
                          bumpUi();
                        }}
                      >
                        Automático
                      </button>
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="play-screen__icon-btn"
                  onClick={toggleFullscreen}
                  aria-label="Tela cheia"
                >
                  <IconFullscreen />
                </button>
              </div>
            </footer>
          ) : null}

        </div>
      </div>
    </div>
  );
}