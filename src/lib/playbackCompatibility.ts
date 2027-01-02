import type { DriveStreamTechProbe } from './playbackProbe';

/** Espelha `MediaError` do HTML — evita dependência em ambientes sem DOM. */
export const HTML_MEDIA_ERR_ABORTED = 1;
export const HTML_MEDIA_ERR_NETWORK = 2;
export const HTML_MEDIA_ERR_DECODE = 3;
export const HTML_MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

export type PlaybackFailureCategory =
  | 'network'
  | 'drive_access'
  | 'format_unsupported'
  | 'decode'
  | 'aborted'
  | 'unknown';

export interface PlaybackMediaHints {
  fileName?: string;
  contentType?: string;
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
}

export interface PlaybackCompatibilityAssessment {
  hints: PlaybackMediaHints;
  /** `canPlayType` retornou provavelmente reproduzível para o MIME base do container. */
  containerLikelyPlayable: boolean | null;
  videoDecoding: 'supported' | 'unsupported' | 'unknown';
  audioDecoding: 'supported' | 'unsupported' | 'unknown';
  /** Aviso preventivo (MKV, formatos antigos) — não é prova de falha. */
  preventiveWarning?: string;
}

export interface ClassifiedPlaybackFailure {
  category: PlaybackFailureCategory;
  title: string;
  message: string;
  probableCause?: string;
  suggestGoogleFallback: boolean;
}

const CONTAINER_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  matroska: 'video/x-matroska',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
};

/** Extrai valores do parâmetro `codecs=` do Content-Type. */
export function parseCodecsFromContentType(contentType: string | undefined): {
  videoCodec?: string;
  audioCodec?: string;
} {
  if (!contentType) return {};
  const match = contentType.match(/codecs=(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i);
  const raw = (match?.[1] ?? match?.[2] ?? match?.[3])?.trim();
  if (!raw) return {};
  const parts = raw.split(/,\s*/).filter(Boolean);
  let videoCodec: string | undefined;
  let audioCodec: string | undefined;
  for (const p of parts) {
    const low = p.toLowerCase();
    if (!videoCodec && (low.startsWith('avc') || low.startsWith('hvc') || low.startsWith('hev1') || low.startsWith('vp9') || low.startsWith('av01'))) {
      videoCodec = p;
    } else if (!audioCodec && (low.startsWith('mp4a') || low.startsWith('ac-3') || low.startsWith('ec-3') || low.startsWith('opus') || low.startsWith('vorbis') || low.startsWith('dts'))) {
      audioCodec = p;
    }
  }
  if (!videoCodec && parts[0] && !parts[0].toLowerCase().startsWith('mp4a')) videoCodec = parts[0];
  if (!audioCodec && parts.length > 1) audioCodec = parts[parts.length - 1];
  return { videoCodec, audioCodec };
}

export function mediaHintsFromStreamProbe(probe: DriveStreamTechProbe): PlaybackMediaHints {
  const fromCt = parseCodecsFromContentType(probe.contentType);
  const ext = probe.container || probe.fileName?.split('.').pop()?.toLowerCase();
  return {
    fileName: probe.fileName,
    contentType: probe.contentType,
    container: ext,
    videoCodec: fromCt.videoCodec,
    audioCodec: fromCt.audioCodec,
  };
}

function preventiveWarningForHints(hints: PlaybackMediaHints): string | undefined {
  const name = hints.fileName?.toLowerCase() ?? '';
  const ext = hints.container?.toLowerCase() ?? name.split('.').pop() ?? '';
  if (ext === 'mkv' || hints.contentType?.includes('matroska')) {
    return 'Container MKV: muitos navegadores reproduzem só vídeo ou falham no áudio (ex.: AC3/DTS).';
  }
  if (ext === 'avi' || ext === 'wmv') {
    return 'Formato antigo (AVI/WMV): áudio ou vídeo podem não ser suportados neste navegador.';
  }
  const audio = hints.audioCodec?.toLowerCase() ?? '';
  if (audio.includes('ac-3') || audio.includes('ec-3') || audio.includes('dts')) {
    return 'O áudio do arquivo parece ser Dolby/DTS — vários navegadores só reproduzem AAC.';
  }
  return undefined;
}

function canPlayTypeIndicatesSupport(mime: string): boolean | null {
  if (typeof document === 'undefined') return null;
  const v = document.createElement('video');
  const answer = v.canPlayType(mime);
  if (answer === 'probably') return true;
  if (answer === 'maybe') return true;
  if (answer === '') return false;
  return null;
}

function containerMime(hints: PlaybackMediaHints): string | null {
  const ext = hints.container?.toLowerCase();
  if (ext && CONTAINER_MIME[ext]) return CONTAINER_MIME[ext]!;
  const ct = hints.contentType?.split(';')[0]?.trim();
  if (ct?.startsWith('video/')) return ct;
  return null;
}

function buildFullMime(base: string, codec: string | undefined): string {
  if (!codec) return base;
  return `${base}; codecs="${codec}"`;
}

/** Parte síncrona (canPlayType + heurísticas de nome/MIME). */
export function assessPlaybackCompatibilitySync(
  hints: PlaybackMediaHints,
): PlaybackCompatibilityAssessment {
  const baseMime = containerMime(hints);
  const containerLikelyPlayable = baseMime ? canPlayTypeIndicatesSupport(baseMime) : null;

  let videoDecoding: PlaybackCompatibilityAssessment['videoDecoding'] = 'unknown';
  let audioDecoding: PlaybackCompatibilityAssessment['audioDecoding'] = 'unknown';

  if (baseMime && hints.videoCodec) {
    const supported = canPlayTypeIndicatesSupport(buildFullMime(baseMime, hints.videoCodec));
    if (supported === true) videoDecoding = 'supported';
    if (supported === false) videoDecoding = 'unsupported';
  }
  if (baseMime && hints.audioCodec) {
    const audioMime = hints.audioCodec.toLowerCase().startsWith('mp4a')
      ? buildFullMime('audio/mp4', hints.audioCodec)
      : buildFullMime(baseMime, hints.audioCodec);
    const supported = canPlayTypeIndicatesSupport(audioMime);
    if (supported === true) audioDecoding = 'supported';
    if (supported === false) audioDecoding = 'unsupported';
  }

  return {
    hints,
    containerLikelyPlayable,
    videoDecoding,
    audioDecoding,
    preventiveWarning: preventiveWarningForHints(hints),
  };
}

async function decodingInfoSupported(contentType: string, kind: 'video' | 'audio'): Promise<'supported' | 'unsupported' | 'unknown'> {
  const mc = globalThis.navigator?.mediaCapabilities?.decodingInfo;
  if (!mc) return 'unknown';
  try {
    const config =
      kind === 'video'
        ? {
            type: 'file' as const,
            video: {
              contentType,
              width: 1920,
              height: 1080,
              bitrate: 6_000_000,
              framerate: 24,
            },
          }
        : {
            type: 'file' as const,
            audio: {
              contentType,
              channels: '2',
              bitrate: 256_000,
              samplerate: 48_000,
            },
          };
    const result = await mc(config);
    return result.supported ? 'supported' : 'unsupported';
  } catch {
    return 'unknown';
  }
}

/** Refina com MediaCapabilities quando disponível (sem baixar o vídeo). */
export async function enrichPlaybackCompatibilityAssessment(
  assessment: PlaybackCompatibilityAssessment,
): Promise<PlaybackCompatibilityAssessment> {
  const { hints } = assessment;
  const baseMime = containerMime(hints);
  if (!baseMime) return assessment;

  let videoDecoding = assessment.videoDecoding;
  let audioDecoding = assessment.audioDecoding;

  if (hints.videoCodec && videoDecoding === 'unknown') {
    videoDecoding = await decodingInfoSupported(buildFullMime(baseMime, hints.videoCodec), 'video');
  }
  if (hints.audioCodec && audioDecoding === 'unknown') {
    const audioCt = hints.audioCodec.toLowerCase().startsWith('mp4a')
      ? buildFullMime('audio/mp4', hints.audioCodec)
      : buildFullMime(baseMime, hints.audioCodec);
    audioDecoding = await decodingInfoSupported(audioCt, 'audio');
  }

  if (hints.container === 'mkv' && videoDecoding === 'unknown') {
    videoDecoding = await decodingInfoSupported('video/x-matroska', 'video');
  }

  return { ...assessment, videoDecoding, audioDecoding };
}

export function assessmentFromDriveProbe(probe: DriveStreamTechProbe): PlaybackCompatibilityAssessment {
  return assessPlaybackCompatibilitySync(mediaHintsFromStreamProbe(probe));
}

function hasStrongCodecEvidence(assessment: PlaybackCompatibilityAssessment | null): boolean {
  if (!assessment) return false;
  return (
    assessment.videoDecoding === 'unsupported' ||
    assessment.audioDecoding === 'unsupported' ||
    assessment.containerLikelyPlayable === false
  );
}

export function classifyPlaybackFailure(params: {
  mediaErrorCode?: number;
  assessment?: PlaybackCompatibilityAssessment | null;
}): ClassifiedPlaybackFailure {
  const { mediaErrorCode, assessment } = params;
  const code = mediaErrorCode;

  if (code === HTML_MEDIA_ERR_ABORTED) {
    return {
      category: 'aborted',
      title: 'Reprodução interrompida',
      message: 'O carregamento foi cancelado.',
      suggestGoogleFallback: false,
    };
  }

  if (code === HTML_MEDIA_ERR_NETWORK) {
    return {
      category: 'network',
      title: 'Falha de rede',
      message:
        'Não foi possível continuar o streaming (rede instável ou conexão cortada). Tente de novo em alguns segundos.',
      probableCause: 'Erro de rede no elemento de vídeo — não é necessariamente codec.',
      suggestGoogleFallback: false,
    };
  }

  const strongEvidence = hasStrongCodecEvidence(assessment ?? null);
  const audioUnsupported = assessment?.audioDecoding === 'unsupported';
  const videoUnsupported = assessment?.videoDecoding === 'unsupported';
  const containerBlocked = assessment?.containerLikelyPlayable === false;

  if (code === HTML_MEDIA_ERR_SRC_NOT_SUPPORTED) {
    const mkvLike =
      assessment?.hints.container === 'mkv' ||
      assessment?.hints.contentType?.includes('matroska');
    if (strongEvidence || containerBlocked || mkvLike) {
      return {
        category: 'format_unsupported',
        title: 'Formato não suportado neste navegador',
        message:
          'O arquivo original não pode ser decodificado aqui. O stream continua sendo o arquivo do Drive — sem redução de qualidade.',
        probableCause: buildProbableCause(assessment),
        suggestGoogleFallback: true,
      };
    }
    return {
      category: 'unknown',
      title: 'Fonte não reproduzível',
      message:
        'O navegador recusou esta fonte de vídeo. Pode ser formato, link ou resposta inválida do servidor — não assumimos codec sem mais dados.',
      suggestGoogleFallback: true,
    };
  }

  if (code === HTML_MEDIA_ERR_DECODE) {
    if (audioUnsupported || videoUnsupported || strongEvidence) {
      return {
        category: 'format_unsupported',
        title: 'Codec provavelmente incompatível',
        message:
          'Falha ao decodificar o stream original. Com base no tipo do arquivo, a causa mais provável é áudio ou vídeo não suportado (ex.: AC3/DTS em MKV/MP4).',
        probableCause: buildProbableCause(assessment),
        suggestGoogleFallback: true,
      };
    }
    return {
      category: 'decode',
      title: 'Erro ao decodificar',
      message:
        'O navegador não conseguiu decodificar este trecho. Pode ser arquivo corrompido, download incompleto ou codec não suportado — não há prova suficiente para afirmar qual é o caso.',
      suggestGoogleFallback: true,
    };
  }

  return {
    category: 'unknown',
    title: 'Erro de reprodução',
    message: 'Não foi possível reproduzir este vídeo. Tente outra faixa no menu Áudio ou o player Google.',
    suggestGoogleFallback: true,
  };
}

function buildProbableCause(assessment: PlaybackCompatibilityAssessment | null | undefined): string | undefined {
  if (!assessment) return undefined;
  const parts: string[] = [];
  if (assessment.audioDecoding === 'unsupported') {
    parts.push(`áudio (${assessment.hints.audioCodec || 'codec não identificado'}) não suportado`);
  }
  if (assessment.videoDecoding === 'unsupported') {
    parts.push(`vídeo (${assessment.hints.videoCodec || 'codec não identificado'}) não suportado`);
  }
  if (assessment.containerLikelyPlayable === false && assessment.hints.container) {
    parts.push(`container .${assessment.hints.container.toUpperCase()} não suportado`);
  }
  if (!parts.length && assessment.preventiveWarning) {
    return assessment.preventiveWarning;
  }
  return parts.length ? parts.join('; ') : assessment.preventiveWarning;
}

export function formatCodecLabel(codec: string | undefined): string | null {
  if (!codec) return null;
  const low = codec.toLowerCase();
  if (low.startsWith('avc1') || low.startsWith('avc3')) return `H.264 (${codec})`;
  if (low.startsWith('hvc1') || low.startsWith('hev1')) return `H.265 (${codec})`;
  if (low.startsWith('vp9')) return `VP9 (${codec})`;
  if (low.startsWith('av01')) return `AV1 (${codec})`;
  if (low.startsWith('mp4a')) return `AAC (${codec})`;
  if (low.includes('ac-3')) return `AC-3 (${codec})`;
  if (low.includes('ec-3')) return `E-AC-3 (${codec})`;
  if (low.includes('dts')) return `DTS (${codec})`;
  return codec;
}

export function containerDisplayLabel(hints: PlaybackMediaHints): string {
  const ext = hints.container?.toUpperCase();
  if (ext) return ext;
  if (hints.contentType?.includes('matroska')) return 'MKV';
  if (hints.contentType?.includes('mp4')) return 'MP4';
  return 'Não informado';
}