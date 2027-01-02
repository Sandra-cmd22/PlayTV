import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { driveProxiedMediaUrl } from '../../lib/googleDriveResolve';
import {
  probeDriveMediaProxyReady,
  probeDrivePlaybackFromUrl,
} from '../../lib/playbackProbe';
import { isMediaProxyConfigured } from '../../lib/mediaProxy';
import { playbackSourceForUrl } from '../../lib/playLinks';
import {
  audioMenuLabelsForPlayback,
  isGenericAudioLabel,
  samePlaybackLink,
  videoPlaybackLinks,
} from '../../lib/audioVariant';
import {
  loadSubdlTracksForPlayback,
  loadVttCuesFromTrackUrl,
  resolveSubtitleTracks,
  subtitleMenuLabel,
  type ResolvedSubtitleTrack,
  type VttCue,
} from '../../lib/subtitles';
import { PlayTrackMenu, PlayTrackRow } from './PlayTrackMenu';
import type { AnyTitulo, Serie, VideoLink } from '../../types/catalog';
import {
  episodeMatches,
  findEpisodeIndex,
  formatEpisodeListLabel,
  listPlayableEpisodes,
  nextPlayableEpisode,
} from '../play/episodeNav';
import type { PlayEpisodeInfo } from '../play/types';
import {
  IconAudio,
  IconBack,
  IconEpisodes,
  IconPause,
  IconPlay,
  IconSubtitles,
} from './PlayerIcons';
import '../player.css';

interface Props {
  titulo: AnyTitulo;
  link: VideoLink;
  episode?: PlayEpisodeInfo | null;
  episodioLinks?: VideoLink[];
  onClose: () => void;
  onPlayEpisode?: (
    link: VideoLink,
    episode: PlayEpisodeInfo,
    episodioLinks: VideoLink[],
  ) => void;
  onSwitchLink?: (link: VideoLink) => void;
}

type MenuPanel = null | 'subs' | 'audio' | 'episodes';

/** Tempo estilo Emby: 00:01 ou 01:02:03 */
function fmtClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const UI_HIDE_MS = 4200;
const OFF_SUBS = '__off__';

export function PlayScreen({
  titulo,
  link,
  episode = null,
  episodioLinks = [],
  onClose,
  onPlayEpisode,
  onSwitchLink,
}: Props) {
  const playback = useMemo(() => playbackSourceForUrl(link.url), [link.url]);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<number | null>(null);
  const subtitleBlobUrls = useRef<string[]>([]);

  const driveProxySrc =
    playback.kind === 'drive' ? driveProxiedMediaUrl(playback.fileId, playback.driveResourceKey) : null;

  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(() =>
    playback.kind === 'drive' ? 'loading' : 'ready',
  );
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [uiVisible, setUiVisible] = useState(true);
  const [menu, setMenu] = useState<MenuPanel>(null);
  const [subtitleTracks, setSubtitleTracks] = useState<ResolvedSubtitleTrack[]>([]);
  const [activeSubtitleId, setActiveSubtitleId] = useState<string>(OFF_SUBS);
  const [subdlBusy, setSubdlBusy] = useState(false);
  const [subdlError, setSubdlError] = useState('');
  const [playbackWarning, setPlaybackWarning] = useState('');
  const [driveEmbedFallback, setDriveEmbedFallback] = useState(false);
  const [embedCues, setEmbedCues] = useState<VttCue[]>([]);
  const [embedSubOn, setEmbedSubOn] = useState(false);
  const [embedSubRunning, setEmbedSubRunning] = useState(false);
  const [embedSubText, setEmbedSubText] = useState('');
  const [embedSubOffset, setEmbedSubOffset] = useState(0);
  const embedSubAnchorMs = useRef(0);
  const endedHandled = useRef(false);

  const drivePreviewSrc =
    playback.kind === 'drive' ? playback.previewSrc : null;

  const serie = titulo.tipo === 'series' ? (titulo as Serie) : null;
  const playableEpisodes = useMemo(
    () => (serie ? listPlayableEpisodes(serie) : []),
    [serie],
  );
  const nextEpisode = useMemo(
    () => (serie && episode ? nextPlayableEpisode(serie, episode) : null),
    [serie, episode],
  );

  const audioLinks = useMemo(() => {
    const fromEp = videoPlaybackLinks(episodioLinks);
    if (fromEp.length) return fromEp;
    return videoPlaybackLinks(titulo.links || []);
  }, [episodioLinks, titulo.links]);

  const audioMenuLabels = useMemo(
    () => audioMenuLabelsForPlayback(audioLinks),
    [audioLinks],
  );

  const isSeries = titulo.tipo === 'series' && episode;
  const showName = titulo.titulo;
  const episodeTitle =
    isSeries && episode!.tituloEpisodio && !isGenericAudioLabel(episode!.tituloEpisodio)
      ? episode!.tituloEpisodio
      : '';
  const mainLine = isSeries
    ? `S${episode!.temporada}:E${episode!.episodio}${episodeTitle ? ` - ${episodeTitle}` : ''}`
    : titulo.titulo;

  const remaining = Math.max(0, (dur || 0) - t);

  const isDrive = playback.kind === 'drive';
  const useDrivePlayerEmbed = driveEmbedFallback && Boolean(drivePreviewSrc);
  const videoSrc =
    useDrivePlayerEmbed
      ? null
      : playback.kind === 'native'
        ? playback.src
        : isDrive && driveProxySrc
          ? driveProxySrc
          : null;

  const isHtmlVideo = Boolean(videoSrc);
  const embed = useDrivePlayerEmbed
    ? drivePreviewSrc!
    : !isHtmlVideo && playback.kind === 'gofile'
      ? playback.embedSrc
      : !isHtmlVideo && (playback.kind === 'embed' || playback.kind === 'external')
        ? playback.src
        : '';

  const isDriveEmbed = Boolean(
    embed && (playback.kind === 'embed' || useDrivePlayerEmbed),
  );

  const bumpUi = useCallback(() => {
    if (isDriveEmbed) return;
    setUiVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!menu) setUiVisible(false);
    }, UI_HIDE_MS);
  }, [menu, isDriveEmbed]);

  const playTarget = useCallback(
    (temporada: number, epNum: number) => {
      const target = playableEpisodes.find(
        (t) => t.temporada === temporada && t.episodio.numero === epNum,
      );
      if (!target || !onPlayEpisode) return;
      if (episode && episodeMatches(episode, target.info)) {
        setMenu(null);
        bumpUi();
        return;
      }
      endedHandled.current = false;
      onPlayEpisode(target.link, target.info, target.episodio.links);
      setMenu(null);
      bumpUi();
    },
    [playableEpisodes, onPlayEpisode, episode, bumpUi],
  );

  useEffect(() => {
    endedHandled.current = false;
    setT(0);
    setDur(0);
  }, [link.id, episode?.temporada, episode?.episodio]);

  useEffect(() => {
    setError('');
    setDriveEmbedFallback(false);
    setPlaybackWarning('');
    setEmbedCues([]);
    setEmbedSubOn(false);
    setEmbedSubRunning(false);
    setEmbedSubText('');
    setEmbedSubOffset(0);
    setPhase(playback.kind === 'drive' && !isDriveEmbed ? 'loading' : 'ready');
  }, [link.url, playback.kind, isDriveEmbed]);

  useEffect(() => {
    if (!isDriveEmbed || !subtitleTracks.length) {
      setEmbedCues([]);
      setEmbedSubOn(false);
      return;
    }
    const pick =
      subtitleTracks.find((tr) => tr.lang === 'pt' || /portugu/i.test(tr.label)) ??
      subtitleTracks[0];
    let cancelled = false;
    void loadVttCuesFromTrackUrl(pick.vttUrl).then((cues) => {
      if (cancelled || !cues.length) return;
      setEmbedCues(cues);
      setEmbedSubOn(true);
      setActiveSubtitleId(pick.id);
    });
    return () => {
      cancelled = true;
    };
  }, [isDriveEmbed, subtitleTracks]);

  useEffect(() => {
    if (!embedSubRunning || !embedSubOn || !embedCues.length) {
      if (!embedSubRunning) setEmbedSubText('');
      return undefined;
    }
    const tick = () => {
      const elapsed = (Date.now() - embedSubAnchorMs.current) / 1000 + embedSubOffset;
      const cue = embedCues.find((c) => elapsed >= c.start && elapsed <= c.end);
      setEmbedSubText(cue?.text ?? '');
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [embedSubRunning, embedSubOn, embedSubOffset, embedCues]);

  useEffect(() => {
    if (isDriveEmbed) {
      setUiVisible(false);
      setMenu(null);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      return undefined;
    }
    bumpUi();
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [bumpUi, isDriveEmbed, link.url]);

  useEffect(() => {
    let cancelled = false;
    void resolveSubtitleTracks(titulo, link, episodioLinks, episode).then((tracks) => {
      if (cancelled) return;
      for (const u of subtitleBlobUrls.current) {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      }
      subtitleBlobUrls.current = tracks.map((tr) => tr.vttUrl);
      setSubtitleTracks(tracks);
      setActiveSubtitleId(OFF_SUBS);
    });
    return () => {
      cancelled = true;
      for (const u of subtitleBlobUrls.current) {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      }
      subtitleBlobUrls.current = [];
    };
  }, [titulo, link, episodioLinks, episode]);

  useEffect(() => {
    setPlaybackWarning('');
    if (playback.kind !== 'drive') return;
    let cancelled = false;
    void probeDrivePlaybackFromUrl(link.url).then((probe) => {
      if (cancelled || !probe.warning) return;
      setPlaybackWarning(probe.warning);
    });
    return () => {
      cancelled = true;
    };
  }, [link.url, playback.kind]);

  const refreshSubdlSubtitles = useCallback(async () => {
    if (!titulo.tmdbId) {
      setSubdlError('Sem TMDB neste título.');
      return;
    }
    setSubdlBusy(true);
    setSubdlError('');
    try {
      const { tracks: extra, error } = await loadSubdlTracksForPlayback(titulo, episode);
      let added = 0;
      setSubtitleTracks((prev) => {
        const ids = new Set(prev.map((t) => t.id));
        const merged = [...prev];
        for (const tr of extra) {
          if (!ids.has(tr.id)) {
            merged.push(tr);
            added += 1;
          }
        }
        return merged;
      });
      if (error) setSubdlError(error);
      else if (!extra.length) {
        setSubdlError('Nenhuma legenda encontrada no SubDL.');
      } else if (added === 0) {
        setSubdlError(`${extra.length} faixa(s) do SubDL — já estão no menu.`);
      } else {
        setSubdlError(`${added} legenda(s) adicionada(s).`);
      }
    } catch {
      setSubdlError('Falha ao buscar legendas no SubDL.');
    } finally {
      setSubdlBusy(false);
    }
  }, [titulo, episode]);

  const tryNextPlaybackLink = useCallback(() => {
    const idx = audioLinks.findIndex((l) => samePlaybackLink(l, link));
    if (idx < 0 || idx + 1 >= audioLinks.length) return false;
    const next = audioLinks[idx + 1];
    endedHandled.current = false;
    if (episode && onPlayEpisode) {
      onPlayEpisode(next, episode, episodioLinks);
    } else {
      onSwitchLink?.(next);
    }
    return true;
  }, [audioLinks, link, episode, episodioLinks, onPlayEpisode, onSwitchLink]);

  useEffect(() => {
    if (!isDrive || useDrivePlayerEmbed) return;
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
      const head = await probeDriveMediaProxyReady(driveProxySrc);
      if (head.ok) {
        setPhase('ready');
        return;
      }
      if (tryNextPlaybackLink()) return;
      setPhase('error');
      if (head.timedOut) {
        setError(
          'O vídeo demorou muito para responder. Com internet lenta isso é normal — tente de novo ou aguarde alguns segundos.',
        );
        return;
      }
      if (head.status === 403) {
        setError(
          'Google Drive recusou o acesso (403). Confirme que o arquivo está como “Qualquer pessoa com o link”.',
        );
        return;
      }
      setError(
        'Este vídeo não está disponível no Google Drive (verifique partilha pública ou link).',
      );
    };
    void probe();
  }, [isDrive, driveProxySrc, tryNextPlaybackLink, useDrivePlayerEmbed]);

  const applySubtitleSelection = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      const track = subtitleTracks[i];
      const mode =
        track && track.id === activeSubtitleId && activeSubtitleId !== OFF_SUBS
          ? 'showing'
          : 'hidden';
      v.textTracks[i].mode = mode;
    }
  }, [activeSubtitleId, subtitleTracks]);

  useEffect(() => {
    applySubtitleSelection();
  }, [applySubtitleSelection, videoSrc, phase, subtitleTracks]);

  const ensureAudible = useCallback((v: HTMLVideoElement) => {
    v.volume = 1;
    if (v.muted) v.muted = false;
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.muted && !v.paused) {
      ensureAudible(v);
      bumpUi();
      return;
    }
    if (v.paused) {
      ensureAudible(v);
      void v.play();
    } else v.pause();
    bumpUi();
  }, [bumpUi, ensureAudible]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menu) {
          setMenu(null);
          bumpUi();
          return;
        }
        onClose();
      }
      if (e.key === ' ' && videoRef.current && !menu) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, menu, bumpUi, togglePlay]);

  const onSeekInput = (value: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = value;
    setT(value);
    bumpUi();
  };

  const onVideoError = useCallback(() => {
    const v = videoRef.current;
    const code = v?.error?.code;
    const codecBlocked =
      code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ||
      code === MediaError.MEDIA_ERR_DECODE;
    if (
      playback.kind === 'drive' &&
      drivePreviewSrc &&
      !driveEmbedFallback &&
      codecBlocked
    ) {
      setDriveEmbedFallback(true);
      setPhase('ready');
      setError('');
      setPlaybackWarning(
        'O áudio deste MP4 (AC3/DTS) não roda no navegador. Abrimos o player do Google Drive — ative as legendas lá se precisar.',
      );
      return;
    }
    if (tryNextPlaybackLink()) return;
    setPhase('error');
    if (codecBlocked) {
      setError(
        'Formato ou áudio não suportado neste navegador. Use um MP4 com H.264 e AAC, ou assista pelo Google Drive.',
      );
      return;
    }
    setError('Erro ao reproduzir. No menu Áudio, tente outra opção.');
  }, [
    tryNextPlaybackLink,
    playback.kind,
    drivePreviewSrc,
    driveEmbedFallback,
  ]);

  const subsActive = activeSubtitleId !== OFF_SUBS;
  const showVideo = isHtmlVideo && phase === 'ready';
  const showChrome = isHtmlVideo && phase === 'ready';

  const toggleMenu = (panel: MenuPanel) => {
    setMenu((m) => (m === panel ? null : panel));
    bumpUi();
  };

  const onVideoEnded = useCallback(() => {
    if (endedHandled.current || !nextEpisode || !onPlayEpisode) return;
    endedHandled.current = true;
    onPlayEpisode(nextEpisode.link, nextEpisode.info, nextEpisode.episodio.links);
  }, [nextEpisode, onPlayEpisode]);

  const currentEpIndex = episode ? findEpisodeIndex(playableEpisodes, episode) : -1;

  const startEmbedSubtitleSync = useCallback(() => {
    embedSubAnchorMs.current = Date.now();
    setEmbedSubRunning(true);
  }, []);

  const resyncEmbedSubtitleNow = useCallback(() => {
    embedSubAnchorMs.current = Date.now();
    setEmbedSubOffset(0);
    setEmbedSubRunning(true);
  }, []);

  const nudgeEmbedSubtitle = useCallback((deltaSec: number) => {
    setEmbedSubOffset((o) => o + deltaSec);
  }, []);

  const switchAudioLink = useCallback(
    (target: VideoLink) => {
      if (samePlaybackLink(target, link)) {
        setMenu(null);
        bumpUi();
        return;
      }
      endedHandled.current = false;
      if (episode && onPlayEpisode) {
        onPlayEpisode(target, episode, episodioLinks);
      } else {
        onSwitchLink?.(target);
      }
      setMenu(null);
      bumpUi();
    },
    [link, episode, onPlayEpisode, onSwitchLink, episodioLinks, bumpUi],
  );

  return (
    <div
      className="play-screen"
      role="dialog"
      aria-modal="true"
      aria-label={`Assistir ${titulo.titulo}`}
    >
      <div
        ref={stageRef}
        className={`play-screen__stage${isDriveEmbed ? ' play-screen__stage--embed' : ''}${isDriveEmbed && embedSubOn && embedCues.length ? ' play-screen__stage--embed-subs' : ''}`}
        onMouseMove={bumpUi}
        onTouchStart={bumpUi}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('.play-screen__ui')) return;
          if (isDriveEmbed) return;
          togglePlay();
        }}
      >
        {playbackWarning ? (
          <p
            className={`play-screen__hint play-screen__hint--warn${isDriveEmbed ? ' play-screen__hint--warn-embed' : ''}`}
            role="status"
          >
            {playbackWarning}
          </p>
        ) : null}
        {isDrive &&
        !useDrivePlayerEmbed &&
        (phase === 'loading' || (phase === 'ready' && !dur && !error)) ? (
          <p className="play-screen__hint">Carregando vídeo…</p>
        ) : null}
        {phase === 'error' ? (
          <div className="play-screen__hint play-screen__hint--err">
            <p>{error}</p>
            <button type="button" className="play-screen__back-err" onClick={onClose}>
              Voltar
            </button>
          </div>
        ) : null}

        {showVideo ? (
          <video
            ref={videoRef}
            className="play-screen__video"
            src={videoSrc!}
            preload="metadata"
            autoPlay
            playsInline
            controls={false}
            onPlay={() => {
              const v = videoRef.current;
              if (v) ensureAudible(v);
              setPlaying(true);
            }}
            onPause={() => setPlaying(false)}
            onTimeUpdate={() => setT(videoRef.current?.currentTime ?? 0)}
            onLoadedMetadata={() => {
              const v = videoRef.current;
              if (!v) return;
              setDur(v.duration ?? 0);
              applySubtitleSelection();
            }}
            onCanPlay={() => {
              const v = videoRef.current;
              if (!v || playing) return;
              v.volume = 1;
              void v.play()
                .then(() => ensureAudible(v))
                .catch(() => {
                  v.muted = true;
                  return v.play();
                });
            }}
            onEnded={onVideoEnded}
            onError={onVideoError}
          >
            {subtitleTracks.map((tr) => (
              <track
                key={tr.id}
                kind="subtitles"
                src={tr.vttUrl}
                label={tr.label}
                srcLang={tr.lang}
              />
            ))}
          </video>
        ) : null}

        {embed && phase !== 'error' ? (
          <iframe
            className="play-screen__embed"
            src={embed}
            title={titulo.titulo}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : null}

        {isDriveEmbed && embedSubOn && embedCues.length ? (
          <div className="play-screen__embed-subs" aria-live="polite">
            <div className="play-screen__embed-subs-controls">
              {!embedSubRunning ? (
                <button type="button" className="play-screen__embed-subs-btn" onClick={startEmbedSubtitleSync}>
                  Iniciar legenda
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="play-screen__embed-subs-btn"
                    onClick={() => nudgeEmbedSubtitle(-5)}
                  >
                    −5s
                  </button>
                  <button
                    type="button"
                    className="play-screen__embed-subs-btn"
                    onClick={resyncEmbedSubtitleNow}
                  >
                    Sincronizar
                  </button>
                  <button
                    type="button"
                    className="play-screen__embed-subs-btn"
                    onClick={() => nudgeEmbedSubtitle(5)}
                  >
                    +5s
                  </button>
                </>
              )}
              <button
                type="button"
                className="play-screen__embed-subs-btn play-screen__embed-subs-btn--ghost"
                onClick={() => {
                  setEmbedSubOn(false);
                  setEmbedSubRunning(false);
                }}
              >
                Ocultar
              </button>
            </div>
            <p className="play-screen__embed-subs-line">{embedSubText || (embedSubRunning ? '…' : 'Dê play no vídeo e toque em Iniciar legenda')}</p>
          </div>
        ) : null}

        <div
          className={`play-screen__ui${isDriveEmbed ? ' play-screen__ui--embed' : ''}${!isDriveEmbed && (uiVisible || menu) ? ' is-visible' : ''}${isDriveEmbed && menu ? ' is-visible is-menu-open' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="play-screen__shade play-screen__shade--bottom" aria-hidden />

          <header
            className={`play-screen__top play-screen__top--minimal${isDriveEmbed ? ' play-screen__top--embed' : ''}`}
          >
            <button
              type="button"
              className="play-screen__icon-btn play-screen__icon-btn--ghost"
              onClick={onClose}
              aria-label="Voltar"
            >
              <IconBack />
            </button>
            {isDriveEmbed && embedCues.length && !embedSubOn ? (
              <button
                type="button"
                className="play-screen__embed-subs-reopen"
                onClick={() => setEmbedSubOn(true)}
              >
                Legendas PT
              </button>
            ) : null}
          </header>

          {menu === 'subs' ? (
            <PlayTrackMenu
              title="Legendas"
              hint={
                subtitleTracks.length > 1
                  ? 'Exemplo de apresentação quando existem várias legendas no episódio.'
                  : undefined
              }
            >
              <PlayTrackRow
                label="Desligadas"
                selected={activeSubtitleId === OFF_SUBS}
                onSelect={() => {
                  setActiveSubtitleId(OFF_SUBS);
                  bumpUi();
                }}
              />
              {subtitleTracks.map((tr) => (
                <PlayTrackRow
                  key={tr.id}
                  label={subtitleMenuLabel(tr.label, tr.lang)}
                  selected={activeSubtitleId === tr.id}
                  onSelect={() => {
                    setActiveSubtitleId(tr.id);
                    bumpUi();
                  }}
                />
              ))}
              {!subtitleTracks.length ? (
                <p className="play-screen__track-menu-empty">Nenhuma legenda neste episódio.</p>
              ) : null}
              <PlayTrackRow
                label={subdlBusy ? 'Buscando legendas…' : 'Buscar português BR (SubDL)'}
                selected={false}
                onSelect={() => {
                  void refreshSubdlSubtitles();
                  bumpUi();
                }}
              />
              {subdlError ? (
                <p className="play-screen__track-menu-empty">{subdlError}</p>
              ) : null}
            </PlayTrackMenu>
          ) : null}

          {menu === 'audio' ? (
            <PlayTrackMenu
              title="Áudio"
              hint={
                audioLinks.length > 1
                  ? 'Exemplo de apresentação quando existem duas versões do episódio.'
                  : undefined
              }
            >
              {audioLinks.map((al, i) => (
                <PlayTrackRow
                  key={al.id || al.url}
                  label={audioMenuLabels[i] ?? `Opção ${i + 1}`}
                  selected={samePlaybackLink(al, link)}
                  onSelect={() => switchAudioLink(al)}
                />
              ))}
            </PlayTrackMenu>
          ) : null}

          {menu === 'episodes' && serie ? (
            <div
              className="play-screen__panel play-screen__panel--episodes"
              role="dialog"
              aria-label="Episódios"
            >
              <p className="play-screen__panel-heading">Episódios</p>
              <div className="play-screen__episode-scroll">
                {playableEpisodes.map((target, i) => {
                  const active = i === currentEpIndex;
                  return (
                    <button
                      key={`${target.temporada}-${target.episodio.numero}`}
                      type="button"
                      className={`play-screen__settings-item${active ? ' is-active' : ''}`}
                      onClick={() => playTarget(target.temporada, target.episodio.numero)}
                    >
                      {active ? '✓ ' : ''}
                      {formatEpisodeListLabel(target)}
                    </button>
                  );
                })}
              </div>
              {nextEpisode ? (
                <button
                  type="button"
                  className="play-screen__next-ep"
                  onClick={() =>
                    playTarget(nextEpisode.temporada, nextEpisode.episodio.numero)
                  }
                >
                  Próximo: {formatEpisodeListLabel(nextEpisode)}
                </button>
              ) : null}
            </div>
          ) : null}

          {showChrome ? (
            <footer className="play-screen__bottom play-screen__bottom--emby">
              <div className="play-screen__meta-row">
                <div className="play-screen__meta-text">
                  {isSeries ? <p className="play-screen__show-small">{showName}</p> : null}
                  <p className="play-screen__main-line">{mainLine}</p>
                </div>
                <div className="play-screen__meta-actions">
                  {serie && playableEpisodes.length > 0 ? (
                    <button
                      type="button"
                      className={`play-screen__icon-btn play-screen__icon-btn--meta${menu === 'episodes' ? ' is-active' : ''}`}
                      onClick={() => toggleMenu('episodes')}
                      aria-label="Episódios"
                      aria-expanded={menu === 'episodes'}
                    >
                      <IconEpisodes size={26} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={`play-screen__icon-btn play-screen__icon-btn--meta${subsActive ? ' is-active' : ''}`}
                    onClick={() => toggleMenu('subs')}
                    aria-label="Legendas"
                    aria-expanded={menu === 'subs'}
                  >
                    <IconSubtitles size={26} />
                  </button>
                  <button
                    type="button"
                    className={`play-screen__icon-btn play-screen__icon-btn--meta${menu === 'audio' ? ' is-active' : ''}`}
                    onClick={() => toggleMenu('audio')}
                    aria-label="Áudio"
                    aria-expanded={menu === 'audio'}
                  >
                    <IconAudio size={26} />
                  </button>
                </div>
              </div>

              <input
                type="range"
                className="play-screen__seek play-screen__seek--emby"
                min={0}
                max={dur || 1}
                step={0.25}
                value={t}
                onChange={(e) => onSeekInput(Number(e.target.value))}
                aria-label="Posição"
              />

              <div className="play-screen__time-row">
                <span className="play-screen__time-elapsed">{fmtClock(t)}</span>
                <button
                  type="button"
                  className="play-screen__icon-btn play-screen__icon-btn--playpause"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pausar' : 'Reproduzir'}
                >
                  {playing ? <IconPause size={22} /> : <IconPlay size={22} />}
                </button>
                <span className="play-screen__time-remaining">-{fmtClock(remaining)}</span>
              </div>
            </footer>
          ) : null}
        </div>
      </div>
    </div>
  );
}