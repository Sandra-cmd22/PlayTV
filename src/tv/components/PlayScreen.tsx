import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type Player from 'video.js/dist/types/player';
import { driveProxiedMediaUrl } from '../../lib/googleDriveResolve';
import {
  type ClassifiedPlaybackFailure,
  assessmentFromDriveProbe,
  classifyPlaybackFailure,
  enrichPlaybackCompatibilityAssessment,
  formatCodecLabel,
  type PlaybackCompatibilityAssessment,
  type PlaybackMediaHints,
} from '../../lib/playbackCompatibility';
import {
  driveStreamFormatLabel,
  probeDriveMediaProxyReady,
  probeDriveStreamTechFromProxyUrl,
  videoMimeTypeFromProbe,
} from '../../lib/playbackProbe';
import { isSubdlReachable } from '../../services/subdl';
import {
  emptyStreamTechDisplay,
  type StreamTechDisplay,
} from '../../lib/streamTechIndicator';
import { applyPlayTvSubtitlesToVideo } from '../player/applyPlayTvSubtitles';
import type { PlayTvMenusConfig } from '../player/playTvVideoJsMenus';
import {
  buildPlaybackQualityMenuOptions,
  detectedQualityLabel,
} from '../player/playbackQualityOptions';
import {
  PLAYTV_SUBTITLE_COLORS,
  PLAYTV_SUBTITLE_SIZES,
  playTvSubtitleWrapClassName,
  readSubtitleColor,
  readSubtitleSize,
  saveSubtitleColor,
  saveSubtitleSize,
  type PlayTvSubtitleColor,
  type PlayTvSubtitleSize,
} from '../player/playTvSubtitleStyle';
import { isMediaProxyConfigured } from '../../lib/mediaProxy';
import {
  isGoogleDrivePreviewPlaybackUrl,
  playbackSourceForUrl,
} from '../../lib/playLinks';
import {
  audioMenuLabelsForPlayback,
  isGenericAudioLabel,
  samePlaybackLink,
  videoPlaybackLinks,
} from '../../lib/audioVariant';
import {
  fetchSubtitleTextForLegendaUrl,
  legendaUrlFromTitulo,
  loadSubdlTracksForPlayback,
  parseVttCues,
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
import { finishWatchProgress, isResumableProgress, recordWatchOpening, resumePosition, saveWatchProgress, type WatchProgress } from '../play/watchProgress';
import {
  IconAudio,
  IconBack,
  IconEpisodes,
  IconPause,
  IconPlay,
  IconSubtitles,
} from './PlayerIcons';
import { PlaybackFailurePanel } from './PlaybackFailurePanel';
import {
  DrivePlayerChrome,
  type DriveSettingsPane,
} from './player/DrivePlayerChrome';
import { detectPlayTvPlatform } from '../../platform/detect';
import { getPlayTvDesktopMpvApi, type MpvBridgeEvent } from '../../platform/playTvDesktopApi';
import { attachPlayTvPlayerFromVideoJs, resolvePlayerBackend } from '../../player/PlayerFactory';
import { resolveMpvSubtitlePayload } from '../../player/desktop/mpvSubtitlePayload';
import type { PlayTvPlayer } from '../../player/contract';
import { VideoJsDriveVideo } from './VideoJsDriveVideo';
import '../player.css';

interface Props {
  titulo: AnyTitulo;
  link: VideoLink;
  episode?: PlayEpisodeInfo | null;
  episodioLinks?: VideoLink[];
  startSeconds?: number;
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
  startSeconds,
  onClose,
  onPlayEpisode,
  onSwitchLink,
}: Props) {
  const playback = useMemo(() => playbackSourceForUrl(link.url), [link.url]);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const vjsPlayerRef = useRef<Player | null>(null);
  const playTvPlayerRef = useRef<PlayTvPlayer | null>(null);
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
  const [streamTech, setStreamTech] = useState<StreamTechDisplay>(() =>
    emptyStreamTechDisplay('original'),
  );
  const [driveSourceMime, setDriveSourceMime] = useState('video/mp4');
  const [subtitleSize, setSubtitleSize] = useState<PlayTvSubtitleSize>(() => readSubtitleSize());
  const [subtitleColor, setSubtitleColor] = useState<PlayTvSubtitleColor>(() => readSubtitleColor());
  const [vjsSettingsOpen, setVjsSettingsOpen] = useState(false);
  const [vjsSettingsPane, setVjsSettingsPane] = useState<DriveSettingsPane | null>(null);
  const [vjsVolume, setVjsVolume] = useState(100);
  const [vjsMuted, setVjsMuted] = useState(false);
  const [driveFullscreen, setDriveFullscreen] = useState(false);
  const [driveChromeNotice, setDriveChromeNotice] = useState('');
  const lastSubtitleBeforeOff = useRef<string | null>(null);
  const [driveEmbedFallback, setDriveEmbedFallback] = useState(false);
  const [playbackFailure, setPlaybackFailure] = useState<ClassifiedPlaybackFailure | null>(null);
  const [mediaHints, setMediaHints] = useState<PlaybackMediaHints>({});
  const [resumeHintSeconds, setResumeHintSeconds] = useState<number | null>(null);
  const [bottomCues, setBottomCues] = useState<VttCue[]>([]);
  const [bottomSubOn, setBottomSubOn] = useState(false);
  const [bottomSubRunning, setBottomSubRunning] = useState(false);
  const [bottomSubText, setBottomSubText] = useState('');
  const [bottomSubOffset, setBottomSubOffset] = useState(0);
  const bottomSubAnchorMs = useRef(0);
  const endedHandled = useRef(false);
  const playbackAssessmentRef = useRef<PlaybackCompatibilityAssessment | null>(null);
  const autoErrorLinkSwitchDoneRef = useRef(false);
  const pendingResumeSecondsRef = useRef<number | null>(null);
  const initialSeek = useRef(startSeconds);
  const progressSample = useRef<WatchProgress | null>(null);
  const lastSavedAt = useRef(0);
  const completed = useRef(false);

  const flushProgress = useCallback(() => {
    if (completed.current || !progressSample.current) return;
    saveWatchProgress(progressSample.current);
    progressSample.current = null;
    lastSavedAt.current = Date.now();
  }, []);

  const noteProgress = useCallback((seconds: number, duration: number) => {
    if (completed.current && seconds < 1) {
      completed.current = false;
      endedHandled.current = false;
    }
    if (completed.current || !isResumableProgress(seconds, duration)) return;
    progressSample.current = { titleId: titulo.id, linkId: link.id, episode, seconds, duration };
    if (Date.now() - lastSavedAt.current >= 5000) flushProgress();
  }, [titulo.id, link.id, episode, flushProgress]);

  useEffect(() => {
    recordWatchOpening(titulo.id, link.id, episode);
  }, [titulo.id, link.id, episode]);

  useEffect(() => {
    window.addEventListener('pagehide', flushProgress);
    return () => {
      window.removeEventListener('pagehide', flushProgress);
      flushProgress();
    };
  }, [flushProgress]);

  const embedLegendaUrl = useMemo(() => legendaUrlFromTitulo(titulo), [titulo]);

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
    const raw = fromEp.length ? fromEp : videoPlaybackLinks(titulo.links || []);
    const onDesktopMpv = Boolean(getPlayTvDesktopMpvApi());
    if (!onDesktopMpv) return raw;
    return raw.filter((l) => !isGoogleDrivePreviewPlaybackUrl(l.url));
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

  const showVjsControlBar = useCallback(() => {
    const player = vjsPlayerRef.current;
    if (!player || player.isDisposed()) return;
    player.userActive(true);
  }, []);

  const bumpUi = useCallback(() => {
    if (isDriveEmbed) return;
    setUiVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!menu && !vjsSettingsOpen) setUiVisible(false);
    }, UI_HIDE_MS);
  }, [menu, isDriveEmbed, vjsSettingsOpen]);

  const onStageActivity = useCallback(() => {
    if (isDriveEmbed) return;
    bumpUi();
    showVjsControlBar();
  }, [isDriveEmbed, bumpUi, showVjsControlBar]);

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
    setPlaybackFailure(null);
    setDriveEmbedFallback(false);
    setVjsSettingsOpen(false);
    setVjsSettingsPane(null);
    setPlaybackWarning('');
    setResumeHintSeconds(null);
    autoErrorLinkSwitchDoneRef.current = false;
    pendingResumeSecondsRef.current = null;
    playbackAssessmentRef.current = null;
    setStreamTech(
      emptyStreamTechDisplay(
        playback.kind === 'embed' ? 'google' : 'original',
      ),
    );
    setBottomCues([]);
    setBottomSubOn(false);
    setBottomSubRunning(false);
    setBottomSubText('');
    setBottomSubOffset(0);
    setPhase(playback.kind === 'drive' && !isDriveEmbed ? 'loading' : 'ready');
  }, [link.url, playback.kind, isDriveEmbed]);

  useEffect(() => {
    if (!isDriveEmbed || !embedLegendaUrl) {
      setBottomCues([]);
      setBottomSubOn(false);
      return;
    }
    let cancelled = false;
    void fetchSubtitleTextForLegendaUrl(embedLegendaUrl).then((raw) => {
      if (cancelled || !raw?.trim()) return;
      const cues = parseVttCues(raw);
      if (!cues.length) return;
      setBottomCues(cues);
      setBottomSubOn(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isDriveEmbed, embedLegendaUrl, link.url]);

  useEffect(() => {
    if (!bottomSubRunning || !bottomSubOn || !bottomCues.length) {
      if (!bottomSubRunning) setBottomSubText('');
      return undefined;
    }
    const tick = () => {
      const elapsed = (Date.now() - bottomSubAnchorMs.current) / 1000 + bottomSubOffset;
      const cue = bottomCues.find((c) => elapsed >= c.start && elapsed <= c.end);
      setBottomSubText(cue?.text ?? '');
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [bottomSubRunning, bottomSubOn, bottomSubOffset, bottomCues]);

  useEffect(() => {
    if (isDriveEmbed) {
      setUiVisible(false);
      setMenu(null);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      return undefined;
    }
    setMenu(null);
    bumpUi();
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [bumpUi, isDriveEmbed, link.url]);

  useEffect(() => {
    if (isDriveEmbed) {
      setSubtitleTracks([]);
      setActiveSubtitleId(OFF_SUBS);
      return undefined;
    }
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
  }, [titulo, link, episodioLinks, episode, isDriveEmbed]);

  useEffect(() => {
    if (isDriveEmbed || useDrivePlayerEmbed) {
      setStreamTech(emptyStreamTechDisplay('google'));
      return undefined;
    }
    if (!isDrive || !driveProxySrc) return undefined;

    let cancelled = false;
    setStreamTech((prev) => ({
      ...emptyStreamTechDisplay('original'),
      width: prev.width,
      height: prev.height,
    }));

    void (async () => {
      const probe = await probeDriveStreamTechFromProxyUrl(driveProxySrc);
      if (cancelled) return;
      let assessment = assessmentFromDriveProbe(probe);
      assessment = await enrichPlaybackCompatibilityAssessment(assessment);
      if (cancelled) return;
      playbackAssessmentRef.current = assessment;
      setMediaHints(assessment.hints);
      setDriveSourceMime(videoMimeTypeFromProbe(probe));
      if (assessment.preventiveWarning) {
        setPlaybackWarning(assessment.preventiveWarning);
      }
      setStreamTech((prev) => ({
        ...prev,
        mode: 'original',
        formatLabel: driveStreamFormatLabel(probe),
        totalBytes: probe.totalBytes,
        videoCodecLabel: formatCodecLabel(assessment.hints.videoCodec),
        audioCodecLabel: formatCodecLabel(assessment.hints.audioCodec),
      }));
    })();

    return () => {
      cancelled = true;
    };
  }, [isDrive, driveProxySrc, isDriveEmbed, useDrivePlayerEmbed, link.url]);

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

  useEffect(() => {
    if (!isDrive || useDrivePlayerEmbed) return;
    if (!driveProxySrc) {
      setPhase('error');
      const msg =
        import.meta.env.PROD && !isMediaProxyConfigured()
          ? 'Proxy de vídeo não configurado (VITE_MEDIA_PROXY_URL).'
          : 'Não foi possível montar o link deste vídeo no Drive.';
      setPlaybackFailure({
        category: 'drive_access',
        title: 'Stream indisponível',
        message: msg,
        suggestGoogleFallback: false,
      });
      setError(msg);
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
      setPhase('error');
      if (head.timedOut) {
        const failure: ClassifiedPlaybackFailure = {
          category: 'network',
          title: 'Tempo esgotado',
          message:
            'O vídeo demorou muito para responder. Com internet lenta isso é normal — tente de novo ou aguarde alguns segundos.',
          probableCause: 'A proxy não respondeu a tempo — não indica codec incompatível.',
          suggestGoogleFallback: false,
        };
        setPlaybackFailure(failure);
        setError(failure.message);
        return;
      }
      if (head.status === 403) {
        const failure: ClassifiedPlaybackFailure = {
          category: 'drive_access',
          title: 'Acesso negado no Drive',
          message:
            'Google Drive recusou o acesso (403). Confirme que o arquivo está como “Qualquer pessoa com o link”.',
          suggestGoogleFallback: false,
        };
        setPlaybackFailure(failure);
        setError(failure.message);
        return;
      }
      if (
        head.driveError === 'drive_quota_exceeded' ||
        head.status === 429
      ) {
        const failure: ClassifiedPlaybackFailure = {
          category: 'drive_access',
          title: 'Limite de download no Google Drive',
          message:
            'O Google Drive bloqueou downloads deste arquivo (cota excedida — comum em MP4 grandes com muitos acessos). O player interno não consegue streamar até a cota liberar. Tente de novo em algumas horas, faça uma cópia do arquivo no Drive (novo fileId) ou assista pelo preview no navegador.',
          suggestGoogleFallback: false,
        };
        setPlaybackFailure(failure);
        setError(failure.message);
        return;
      }
      if (head.status === 502 && head.contentType.includes('json')) {
        const failure: ClassifiedPlaybackFailure = {
          category: 'drive_access',
          title: 'Falha no proxy de streaming',
          message:
            head.driveError === 'drive_virus_scan_html'
              ? 'O Drive exige confirmação de download neste arquivo grande; o proxy não obteve vídeo. Confirme que o Worker está atualizado (deploy) e tente de novo.'
              : 'O proxy não conseguiu ler o arquivo no Drive (resposta inválida). Aguarde alguns segundos e tente de novo.',
          suggestGoogleFallback: false,
        };
        setPlaybackFailure(failure);
        setError(failure.message);
        return;
      }
      const failure: ClassifiedPlaybackFailure = {
        category: 'drive_access',
        title: 'Vídeo indisponível',
        message:
          'Este vídeo não está disponível no Google Drive (verifique partilha pública ou link).',
        suggestGoogleFallback: false,
      };
      setPlaybackFailure(failure);
      setError(failure.message);
    };
    void probe();
  }, [isDrive, driveProxySrc, useDrivePlayerEmbed]);

  const applySubtitleSelection = useCallback(() => {
    applyPlayTvSubtitlesToVideo(
      videoRef.current,
      subtitleTracks,
      activeSubtitleId,
      OFF_SUBS,
    );
  }, [activeSubtitleId, subtitleTracks]);

  useEffect(() => {
    applySubtitleSelection();
  }, [applySubtitleSelection, videoSrc, phase, subtitleTracks]);

  const ensureAudible = useCallback((v: HTMLVideoElement) => {
    v.volume = 1;
    if (v.muted) v.muted = false;
  }, []);

  const togglePlay = useCallback(() => {
    const adapter = playTvPlayerRef.current;
    if (adapter?.isActive()) {
      void adapter.togglePlay();
      bumpUi();
      return;
    }
    const player = vjsPlayerRef.current;
    if (player && !player.isDisposed()) {
      if (player.paused()) {
        player.muted(false);
        player.volume((player.volume() ?? 1) > 0 ? player.volume()! : 1);
        void player.play();
      } else {
        player.pause();
      }
      bumpUi();
      return;
    }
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
        if (vjsSettingsOpen) {
          if (vjsSettingsPane) {
            setVjsSettingsPane(null);
          } else {
            setVjsSettingsOpen(false);
          }
          bumpUi();
          return;
        }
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
  }, [onClose, menu, bumpUi, togglePlay, vjsSettingsOpen, vjsSettingsPane]);

  const onSeekInput = (value: number) => {
    const adapter = playTvPlayerRef.current;
    if (adapter?.isActive()) {
      adapter.seek(value);
      setT(value);
      bumpUi();
      return;
    }
    const player = vjsPlayerRef.current;
    if (player && !player.isDisposed()) {
      player.currentTime(value);
      setT(value);
      bumpUi();
      return;
    }
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = value;
    setT(value);
    bumpUi();
  };

  const onSeekRelative = useCallback(
    (delta: number) => {
      const adapter = playTvPlayerRef.current;
      if (adapter?.isActive()) {
        const cur = adapter.getCurrentTime();
        const maxDur = adapter.getDuration() || dur;
        onSeekInput(Math.min(maxDur || 0, Math.max(0, cur + delta)));
        return;
      }
      const player = vjsPlayerRef.current;
      const cur =
        player && !player.isDisposed()
          ? (player.currentTime() ?? t)
          : (videoRef.current?.currentTime ?? t);
      const maxDur =
        player && !player.isDisposed()
          ? (player.duration() ?? dur)
          : (videoRef.current?.duration ?? dur);
      onSeekInput(Math.min(maxDur || 0, Math.max(0, cur + delta)));
    },
    [t, dur],
  );

  useEffect(() => {
    if (activeSubtitleId !== OFF_SUBS) {
      lastSubtitleBeforeOff.current = activeSubtitleId;
    }
  }, [activeSubtitleId]);

  const setDriveVolume = useCallback((pct: number) => {
    const adapter = playTvPlayerRef.current;
    const level = Math.min(100, Math.max(0, pct)) / 100;
    if (adapter?.isActive()) {
      adapter.setVolume(level);
      setVjsVolume(Math.round(level * 100));
      setVjsMuted(level === 0);
      bumpUi();
      return;
    }
    const player = vjsPlayerRef.current;
    const v = videoRef.current;
    if (player && !player.isDisposed()) {
      player.volume(level);
      player.muted(level === 0);
    } else if (v) {
      v.volume = level;
      v.muted = level === 0;
    }
    setVjsVolume(Math.round(level * 100));
    setVjsMuted(level === 0);
    bumpUi();
  }, [bumpUi]);

  const toggleDriveMute = useCallback(() => {
    const adapter = playTvPlayerRef.current;
    if (adapter?.isActive()) {
      if (adapter.isMuted() || adapter.getVolume() === 0) {
        if (adapter.getVolume() === 0) adapter.setVolume(0.72);
        adapter.setMuted(false);
      } else {
        adapter.setMuted(true);
      }
      setVjsVolume(Math.round(adapter.getVolume() * 100));
      setVjsMuted(adapter.isMuted());
      bumpUi();
      return;
    }
    const player = vjsPlayerRef.current;
    if (player && !player.isDisposed()) {
      if (player.muted() || (player.volume() ?? 0) === 0) {
        if ((player.volume() ?? 0) === 0) player.volume(0.72);
        player.muted(false);
      } else {
        player.muted(true);
      }
      setVjsVolume(Math.round((player.volume() ?? 1) * 100));
      setVjsMuted(Boolean(player.muted()));
      bumpUi();
      return;
    }
    const v = videoRef.current;
    if (!v) return;
    if (v.muted || v.volume === 0) {
      if (v.volume === 0) v.volume = 0.72;
      v.muted = false;
    } else {
      v.muted = true;
    }
    setVjsVolume(Math.round(v.volume * 100));
    setVjsMuted(v.muted);
    bumpUi();
  }, [bumpUi]);

  const toggleDriveCaptions = useCallback(() => {
    const mpvApi = getPlayTvDesktopMpvApi();
    const mpvDriveCaptions = Boolean(
      mpvApi && playback.kind === 'drive' && phase === 'ready' && isHtmlVideo,
    );
    if (mpvDriveCaptions && mpvApi) {
      void (async () => {
        if (activeSubtitleId === OFF_SUBS) {
          const restore =
            lastSubtitleBeforeOff.current ??
            subtitleTracks.find((tr) => tr.id !== OFF_SUBS)?.id;
          if (restore) {
            setActiveSubtitleId(restore);
            const payload = await resolveMpvSubtitlePayload(restore, OFF_SUBS, subtitleTracks);
            await mpvApi.applySubtitle(payload);
          }
        } else {
          setActiveSubtitleId(OFF_SUBS);
          await mpvApi.applySubtitle({ mode: 'off' });
        }
      })();
      bumpUi();
      return;
    }
    if (activeSubtitleId === OFF_SUBS) {
      const restore =
        lastSubtitleBeforeOff.current ??
        subtitleTracks.find((tr) => tr.id !== OFF_SUBS)?.id;
      if (restore) {
        setActiveSubtitleId(restore);
        applyPlayTvSubtitlesToVideo(videoRef.current, subtitleTracks, restore, OFF_SUBS);
      }
    } else {
      setActiveSubtitleId(OFF_SUBS);
      applyPlayTvSubtitlesToVideo(videoRef.current, subtitleTracks, OFF_SUBS, OFF_SUBS);
    }
    bumpUi();
  }, [activeSubtitleId, subtitleTracks, bumpUi, playback.kind, phase, isHtmlVideo]);

  const toggleDriveFullscreen = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
      } else if (stage.requestFullscreen) {
        await stage.requestFullscreen();
      } else {
        throw new Error('unavailable');
      }
      setDriveChromeNotice('');
    } catch {
      setDriveChromeNotice('Tela cheia indisponível neste navegador.');
    }
    bumpUi();
  }, [bumpUi]);

  const captureResumeTime = useCallback(() => {
    const adapter = playTvPlayerRef.current;
    if (adapter?.isActive()) {
      const pos = adapter.getCurrentTime();
      if (Number.isFinite(pos) && pos > 0.5) {
        pendingResumeSecondsRef.current = pos;
        setResumeHintSeconds(pos);
        return;
      }
    }
    const player = vjsPlayerRef.current;
    if (player && !player.isDisposed()) {
      const t = player.currentTime();
      if (typeof t === 'number' && Number.isFinite(t) && t > 0.5) {
        pendingResumeSecondsRef.current = t;
        setResumeHintSeconds(t);
        return;
      }
    }
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    if (Number.isFinite(t) && t > 0.5) {
      pendingResumeSecondsRef.current = t;
      setResumeHintSeconds(t);
    }
  }, []);

  const onVideoError = useCallback(
    (detail?: { mediaErrorCode?: number }) => {
      const code = detail?.mediaErrorCode ?? videoRef.current?.error?.code;
      const classified = classifyPlaybackFailure({
        mediaErrorCode: code,
        assessment: playbackAssessmentRef.current,
      });
      if (classified.category === 'aborted') return;

      captureResumeTime();

      setPlaybackFailure(classified);
      setPhase('error');
      setError(classified.message);
    },
    [captureResumeTime],
  );

  const switchToDriveEmbedFallback = useCallback(() => {
    if (!drivePreviewSrc) return;
    captureResumeTime();
    setDriveEmbedFallback(true);
    setPhase('ready');
    setError('');
    setPlaybackFailure(null);
    setStreamTech(emptyStreamTechDisplay('google'));
    setPlaybackWarning(
      'Player Google Drive (preview transcodificado). Para 1080p original use o link “Assistir” no menu Áudio ou “Voltar ao stream original”.',
    );
  }, [drivePreviewSrc, captureResumeTime]);

  const switchToOriginalStream = useCallback(() => {
    const resume = pendingResumeSecondsRef.current;
    setDriveEmbedFallback(false);
    setPlaybackFailure(null);
    setError('');
    setPlaybackWarning(playbackAssessmentRef.current?.preventiveWarning ?? '');
    setPhase('loading');
    if (resume != null && resume > 0.5) {
      setResumeHintSeconds(resume);
    }
  }, []);

  const onDriveStreamInfo = useCallback((info: { width: number; height: number; duration: number }) => {
    if (info.duration && Number.isFinite(info.duration)) setDur(info.duration);
    setStreamTech((prev) => ({
      ...prev,
      mode: 'original',
      width: info.width > 0 ? info.width : null,
      height: info.height > 0 ? info.height : null,
    }));
  }, []);

  const subsActive = activeSubtitleId !== OFF_SUBS;
  const showVideo = isHtmlVideo && phase === 'ready';
  const desktopMpvApi = useMemo(() => getPlayTvDesktopMpvApi(), []);
  const useMpvDrive = Boolean(
    desktopMpvApi && showVideo && playback.kind === 'drive',
  );
  const useVideoJsDrive = showVideo && playback.kind === 'drive' && !useMpvDrive;
  const useDriveChrome = useVideoJsDrive || useMpvDrive;
  const showChrome = showVideo && playback.kind !== 'drive';

  const drivePlayerBackend = useMemo(() => {
    if (useMpvDrive) return 'desktop-mpv' as const;
    return resolvePlayerBackend({
      platform: detectPlayTvPlatform().platform,
      useVideoJsDrive,
      useNativeHtmlVideo: showVideo && !useVideoJsDrive && isHtmlVideo,
    });
  }, [useMpvDrive, useVideoJsDrive, showVideo, isHtmlVideo]);

  const [vjsPlayerGen, setVjsPlayerGen] = useState(0);

  useEffect(() => {
    if (phase !== 'ready' || !useVideoJsDrive) return;
    const t = pendingResumeSecondsRef.current ?? initialSeek.current;
    if (t == null || t < 0.5) return;
    const player = vjsPlayerRef.current;
    const apply = () => {
      if (!player || player.isDisposed()) return;
      const duration = player.duration() ?? 0;
      const position = pendingResumeSecondsRef.current != null && t < duration
        ? t
        : resumePosition(t, duration);
      if (position !== null) player.currentTime(position);
      pendingResumeSecondsRef.current = null;
      initialSeek.current = undefined;
    };
    if (player && !player.isDisposed()) {
      if (player.readyState() >= 1) apply();
      else player.one('loadedmetadata', apply);
      return () => {
        if (!player.isDisposed()) player.off('loadedmetadata', apply);
      };
    }
  }, [phase, useVideoJsDrive, videoSrc, vjsPlayerGen]);

  const handleVjsPlayerReady = useCallback((player: Player | null) => {
    vjsPlayerRef.current = player;
    const attached = attachPlayTvPlayerFromVideoJs(player, playTvPlayerRef.current);
    playTvPlayerRef.current = attached?.player ?? null;
    if (player) setVjsPlayerGen((g) => g + 1);
  }, []);

  const onVideoErrorRef = useRef(onVideoError);
  onVideoErrorRef.current = onVideoError;

  useEffect(() => {
    if (!useDriveChrome) return;
    const stage = stageRef.current;
    const syncFs = () => setDriveFullscreen(document.fullscreenElement === stage);
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, [useDriveChrome]);

  useEffect(() => {
    const player = vjsPlayerRef.current;
    if (!player || player.isDisposed() || !useVideoJsDrive) return;

    const syncTime = () => {
      const ct = player.currentTime();
      if (typeof ct === 'number' && Number.isFinite(ct)) {
        setT(ct);
        noteProgress(ct, player.duration() ?? 0);
      }
    };
    const syncDur = () => {
      const d = player.duration();
      if (typeof d === 'number' && Number.isFinite(d)) setDur(d);
    };
    const onPlayEv = () => setPlaying(true);
    const onPauseEv = () => { setPlaying(false); flushProgress(); };
    const syncVol = () => {
      setVjsVolume(Math.round((player.volume() ?? 1) * 100));
      setVjsMuted(Boolean(player.muted()));
    };

    player.on('timeupdate', syncTime);
    player.on('durationchange', syncDur);
    player.on('loadedmetadata', syncDur);
    player.on('play', onPlayEv);
    player.on('pause', onPauseEv);
    player.on('volumechange', syncVol);
    syncVol();
    syncDur();

    return () => {
      if (player.isDisposed()) return;
      player.off('timeupdate', syncTime);
      player.off('durationchange', syncDur);
      player.off('loadedmetadata', syncDur);
      player.off('play', onPlayEv);
      player.off('pause', onPauseEv);
      player.off('volumechange', syncVol);
    };
  }, [useVideoJsDrive, videoSrc, phase, vjsPlayerGen, noteProgress, flushProgress]);

  const toggleMenu = (panel: MenuPanel) => {
    setMenu((m) => (m === panel ? null : panel));
    bumpUi();
  };

  const onVideoEnded = useCallback(() => {
    if (endedHandled.current) return;
    endedHandled.current = true;
    completed.current = true;
    progressSample.current = null;
    finishWatchProgress(titulo.id, episode);
    if (nextEpisode && onPlayEpisode) onPlayEpisode(nextEpisode.link, nextEpisode.info, nextEpisode.episodio.links);
  }, [titulo.id, episode, nextEpisode, onPlayEpisode]);

  const onVideoEndedRef = useRef(onVideoEnded);
  onVideoEndedRef.current = onVideoEnded;

  useEffect(() => {
    if (!useMpvDrive || !desktopMpvApi || !videoSrc || phase !== 'ready') return;

    let cancelled = false;
    let unsub: (() => void) | undefined;
    let deskAdapter: PlayTvPlayer | null = null;

    const start =
      pendingResumeSecondsRef.current ??
      (initialSeek.current != null && initialSeek.current > 0.5 ? initialSeek.current : undefined);

    void (async () => {
      const { createDesktopMpvPlayer } = await import('../../player/desktop/createMpvAdapter');
      if (cancelled) return;
      deskAdapter = createDesktopMpvPlayer(desktopMpvApi);
      playTvPlayerRef.current = deskAdapter;

      unsub = desktopMpvApi.onEvent((ev) => {
        if (deskAdapter && 'ingestEvent' in deskAdapter) {
          (deskAdapter as PlayTvPlayer & { ingestEvent: (e: MpvBridgeEvent) => void }).ingestEvent(ev);
        }
        if (ev.type === 'time') {
          setT(ev.seconds);
          noteProgress(ev.seconds, deskAdapter?.getDuration() ?? 0);
        } else if (ev.type === 'duration') {
          setDur(ev.seconds);
        } else if (ev.type === 'pause') {
          setPlaying(!ev.paused);
          if (ev.paused) flushProgress();
        } else if (ev.type === 'volume') {
          setVjsVolume(Math.round(ev.volume * 100));
          setVjsMuted(ev.muted);
        } else if (ev.type === 'ended') {
          onVideoEndedRef.current();
        } else if (ev.type === 'presentation-recovery') {
          setDriveChromeNotice(
            ev.strategy === 'hwdec-no-reload'
              ? 'Player nativo: ativando decodificação por software (vídeo não aparecia com HW).'
              : 'Player nativo: áudio reativado.',
          );
          bumpUi();
        } else if (ev.type === 'error' || ev.type === 'load-error') {
          onVideoErrorRef.current();
        }
      });

      try {
        await desktopMpvApi.loadMedia({ url: videoSrc, startSeconds: start });
        if (cancelled) return;
        pendingResumeSecondsRef.current = null;
        initialSeek.current = undefined;
        setPlaying(true);
      } catch {
        if (!cancelled) onVideoErrorRef.current();
      }
    })();

    return () => {
      cancelled = true;
      unsub?.();
      deskAdapter?.detach();
      if (deskAdapter && playTvPlayerRef.current === deskAdapter) {
        playTvPlayerRef.current = null;
      }
    };
  }, [
    useMpvDrive,
    desktopMpvApi,
    videoSrc,
    phase,
    driveSourceMime,
    noteProgress,
    flushProgress,
  ]);

  useEffect(() => {
    if (!useMpvDrive || !desktopMpvApi) return;
    void (async () => {
      try {
        const payload = await resolveMpvSubtitlePayload(
          activeSubtitleId,
          OFF_SUBS,
          subtitleTracks,
        );
        await desktopMpvApi.applySubtitle(payload);
      } catch {
        /* legendas opcionais; PWA inalterada */
      }
    })();
  }, [useMpvDrive, desktopMpvApi, activeSubtitleId, subtitleTracks]);

  const currentEpIndex = episode ? findEpisodeIndex(playableEpisodes, episode) : -1;

  const startBottomSubs = useCallback(() => {
    bottomSubAnchorMs.current = Date.now();
    setBottomSubRunning(true);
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

  const detectedQuality = useMemo(
    () => detectedQualityLabel(streamTech.height, streamTech.width),
    [streamTech.height, streamTech.width],
  );

  const resolutionMenuOptions = useMemo(
    () => buildPlaybackQualityMenuOptions(audioLinks, link, detectedQuality),
    [audioLinks, link, detectedQuality],
  );

  const audioTrackMenuOptions = useMemo(
    () =>
      audioLinks.map((al, i) => ({
        id: al.id || al.url,
        label: audioMenuLabels[i] ?? `Opção ${i + 1}`,
        selected: samePlaybackLink(al, link),
      })),
    [audioLinks, link, audioMenuLabels],
  );

  const subtitleWrapClass = useMemo(
    () => playTvSubtitleWrapClassName(subtitleSize, subtitleColor),
    [subtitleSize, subtitleColor],
  );

  const subdlOnline = isSubdlReachable() && Boolean(titulo.tmdbId);

  const playTvMenus = useMemo((): PlayTvMenusConfig => {
    const hasSubs = subtitleTracks.length > 0;
    const showSubs = hasSubs || subdlOnline;
    return {
      qualities: resolutionMenuOptions,
      audios: audioTrackMenuOptions,
      showAudioSection: audioLinks.length > 0,
      showSubtitlesSection: showSubs,
      showSubtitleAppearance: hasSubs,
      subdlAvailable: subdlOnline,
      subdlBusy: subdlBusy,
      subtitles: [
        {
          id: OFF_SUBS,
          label: 'Desativadas',
          selected: activeSubtitleId === OFF_SUBS,
        },
        ...subtitleTracks.map((tr) => ({
          id: tr.id,
          label: subtitleMenuLabel(tr.label, tr.lang),
          selected: activeSubtitleId === tr.id,
        })),
      ],
      subtitleSizes: PLAYTV_SUBTITLE_SIZES.map((s) => ({
        id: s.id,
        label: s.label,
        selected: subtitleSize === s.id,
      })),
      subtitleColors: PLAYTV_SUBTITLE_COLORS.map((c) => ({
        id: c.id,
        label: c.label,
        selected: subtitleColor === c.id,
      })),
      onQuality: (id) => {
        const target = audioLinks.find((al) => (al.id || al.url) === id);
        if (target) switchAudioLink(target);
      },
      onAudio: (id) => {
        const target = audioLinks.find((al) => (al.id || al.url) === id);
        if (target) switchAudioLink(target);
      },
      onSubtitle: (id) => {
        setActiveSubtitleId(id);
        applyPlayTvSubtitlesToVideo(
          videoRef.current,
          subtitleTracks,
          id,
          OFF_SUBS,
        );
        bumpUi();
      },
      onSubtitleSize: (size) => {
        setSubtitleSize(size);
        saveSubtitleSize(size);
      },
      onSubtitleColor: (color) => {
        setSubtitleColor(color);
        saveSubtitleColor(color);
      },
      onFetchSubdl: () => {
        void refreshSubdlSubtitles();
      },
    };
  }, [
    resolutionMenuOptions,
    audioTrackMenuOptions,
    audioLinks.length,
    subtitleTracks,
    activeSubtitleId,
    subtitleSize,
    subtitleColor,
    audioLinks,
    switchAudioLink,
    bumpUi,
    subdlOnline,
    subdlBusy,
    refreshSubdlSubtitles,
  ]);

  return (
    <div
      className={`play-screen${useMpvDrive ? ' play-screen--mpv-drive' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Assistir ${titulo.titulo}`}
    >
      <div
        ref={stageRef}
        className={`play-screen__stage${isDriveEmbed ? ' play-screen__stage--embed' : ''}${useVideoJsDrive ? ' play-screen__stage--vjs' : ''}${useMpvDrive ? ' play-screen__stage--mpv' : ''}${isDriveEmbed && bottomSubOn ? ' play-screen__stage--embed-captions' : ''}`}
        {...(drivePlayerBackend && (useVideoJsDrive || useMpvDrive)
          ? { 'data-playtv-player-backend': drivePlayerBackend }
          : {})}
        onMouseMove={onStageActivity}
        onTouchStart={onStageActivity}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('.play-screen__ui')) return;
          if (isDriveEmbed) return;
          if (useDriveChrome) {
            onStageActivity();
            return;
          }
          togglePlay();
        }}
      >
        {playbackWarning ? (
          <p
            className={`play-screen__hint play-screen__hint--warn${isDriveEmbed ? ' play-screen__hint--warn-embed' : ''}${useVideoJsDrive ? ' play-screen__hint--warn-vjs' : ''}`}
            role="status"
          >
            {playbackWarning}
            {useDrivePlayerEmbed ? (
              <button
                type="button"
                className="play-screen__warn-inline-btn"
                onClick={switchToOriginalStream}
              >
                Voltar ao stream original
              </button>
            ) : null}
          </p>
        ) : null}
        {useDrivePlayerEmbed && (resumeHintSeconds ?? startSeconds ?? 0) > 0.5 ? (
          <p className="play-screen__hint play-screen__hint--warn play-screen__hint--warn-embed" role="status">
            Você estava em {fmtClock(resumeHintSeconds ?? startSeconds ?? 0)} — o player Google não retoma automaticamente nessa posição.
          </p>
        ) : null}
        {isDrive && !useDrivePlayerEmbed && phase === 'loading' ? (
          <p className="play-screen__hint">Carregando vídeo…</p>
        ) : null}
        {phase === 'error' ? (
          playbackFailure ? (
            <PlaybackFailurePanel
              failure={playbackFailure}
              hints={mediaHints}
              width={streamTech.width}
              height={streamTech.height}
              resumeLabel={
                resumeHintSeconds != null && resumeHintSeconds > 0.5
                  ? fmtClock(resumeHintSeconds)
                  : null
              }
              showGoogleFallback={
                playback.kind === 'drive' &&
                Boolean(drivePreviewSrc) &&
                !driveEmbedFallback &&
                playbackFailure.suggestGoogleFallback
              }
              showReturnOriginal={false}
              onGoogleFallback={switchToDriveEmbedFallback}
              onReturnOriginal={switchToOriginalStream}
              onClose={onClose}
            />
          ) : (
            <div className="play-screen__hint play-screen__hint--err">
              <p>{error}</p>
              <button type="button" className="play-screen__back-err" onClick={onClose}>
                Voltar
              </button>
            </div>
          )
        ) : null}

        {useVideoJsDrive ? (
          <VideoJsDriveVideo
            key={`${videoSrc}|${driveSourceMime}`}
            src={videoSrc!}
            sourceType={driveSourceMime}
            subtitleTracks={subtitleTracks}
            activeSubtitleId={activeSubtitleId}
            subtitleOffId={OFF_SUBS}
            videoRef={videoRef}
            wrapClassName={subtitleWrapClass}
            onPlayerReady={handleVjsPlayerReady}
            onError={onVideoError}
            onEnded={onVideoEnded}
            onStreamInfo={onDriveStreamInfo}
          />
        ) : null}

        {useDriveChrome ? (
          <DrivePlayerChrome
            visible={uiVisible || vjsSettingsOpen}
            title={isSeries ? showName : titulo.titulo}
            seriesLabel={isSeries ? mainLine : undefined}
            metaYear={titulo.ano}
            metaGenre={titulo.generos?.[0]}
            time={t}
            duration={dur || 0}
            playing={playing}
            volume={vjsVolume}
            muted={vjsMuted}
            fullscreen={driveFullscreen}
            notice={driveChromeNotice}
            settingsOpen={vjsSettingsOpen}
            settingsPane={vjsSettingsPane}
            menus={playTvMenus}
            subdlMessage={subdlError}
            onClosePlayer={onClose}
            onSeek={onSeekInput}
            onSeekRelative={onSeekRelative}
            onTogglePlay={togglePlay}
            onVolumeChange={setDriveVolume}
            onToggleMute={toggleDriveMute}
            onToggleCaptions={toggleDriveCaptions}
            onOpenSettings={(open) => {
              setVjsSettingsOpen(open);
              if (!open) setVjsSettingsPane(null);
              bumpUi();
            }}
            onSettingsPane={setVjsSettingsPane}
            onToggleFullscreen={() => {
              void toggleDriveFullscreen();
            }}
            onPickSubtitle={(id) => playTvMenus.onSubtitle(id)}
            onPickAudio={(id) => playTvMenus.onAudio(id)}
            onPickQuality={(id) => playTvMenus.onQuality(id)}
          />
        ) : null}

        {showVideo && !useVideoJsDrive && !useMpvDrive ? (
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
            onPause={() => { setPlaying(false); flushProgress(); }}
            onTimeUpdate={(event) => {
              const { currentTime, duration } = event.currentTarget;
              setT(currentTime);
              noteProgress(currentTime, duration);
            }}
            onLoadedMetadata={() => {
              const v = videoRef.current;
              if (!v) return;
              setDur(v.duration ?? 0);
              if (initialSeek.current !== undefined) {
                const position = resumePosition(initialSeek.current, v.duration);
                if (position !== null) v.currentTime = position;
                initialSeek.current = undefined;
              }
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
            onError={() => onVideoError()}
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

        {isDriveEmbed && bottomSubOn && bottomCues.length ? (
          <>
            <div className="play-screen__caption-toolbar">
              {!bottomSubRunning ? (
                <button type="button" className="play-screen__caption-btn" onClick={startBottomSubs}>
                  Legenda PT
                </button>
              ) : (
                <button
                  type="button"
                  className="play-screen__caption-btn play-screen__caption-btn--ghost"
                  onClick={() => setBottomSubOffset((o) => o - 0.5)}
                >
                  −0,5s
                </button>
              )}
              {bottomSubRunning ? (
                <button
                  type="button"
                  className="play-screen__caption-btn play-screen__caption-btn--ghost"
                  onClick={() => setBottomSubOffset((o) => o + 0.5)}
                >
                  +0,5s
                </button>
              ) : null}
            </div>
            {bottomSubText ? (
              <div className="play-screen__caption-bottom" aria-live="polite">
                <p className="play-screen__caption-bottom__text">{bottomSubText}</p>
              </div>
            ) : null}
          </>
        ) : null}

        {!useVideoJsDrive ? (
        <div
          className={`play-screen__ui${isDriveEmbed ? ' play-screen__ui--embed' : ''}${!isDriveEmbed && (uiVisible || menu) ? ' is-visible' : ''}${isDriveEmbed && menu ? ' is-visible is-menu-open' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="play-screen__shade play-screen__shade--bottom" aria-hidden />

          <header className="play-screen__top play-screen__top--minimal">
            <button
              type="button"
              className="play-screen__icon-btn play-screen__icon-btn--ghost"
              onClick={onClose}
              aria-label="Voltar"
            >
              <IconBack />
            </button>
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
        ) : null}
      </div>
    </div>
  );
}
