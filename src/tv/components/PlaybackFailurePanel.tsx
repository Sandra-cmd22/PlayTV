import type { ClassifiedPlaybackFailure, PlaybackMediaHints } from '../../lib/playbackCompatibility';
import { containerDisplayLabel, formatCodecLabel } from '../../lib/playbackCompatibility';
import { formatResolutionLabel } from '../../lib/streamTechIndicator';

interface Props {
  failure: ClassifiedPlaybackFailure;
  hints: PlaybackMediaHints;
  width: number | null;
  height: number | null;
  resumeLabel?: string | null;
  showGoogleFallback: boolean;
  showReturnOriginal: boolean;
  onGoogleFallback: () => void;
  onReturnOriginal: () => void;
  onClose: () => void;
}

export function PlaybackFailurePanel({
  failure,
  hints,
  width,
  height,
  resumeLabel,
  showGoogleFallback,
  showReturnOriginal,
  onGoogleFallback,
  onReturnOriginal,
  onClose,
}: Props) {
  const videoCodec = formatCodecLabel(hints.videoCodec);
  const audioCodec = formatCodecLabel(hints.audioCodec);

  return (
    <div
      className="play-screen__failure"
      role="alertdialog"
      aria-labelledby="play-failure-title"
      aria-describedby="play-failure-desc"
    >
      <h2 id="play-failure-title" className="play-screen__failure-title">
        {failure.title}
      </h2>
      <p id="play-failure-desc" className="play-screen__failure-message">
        {failure.message}
      </p>
      {failure.probableCause ? (
        <p className="play-screen__failure-cause">
          <strong>Motivo provável:</strong> {failure.probableCause}
        </p>
      ) : null}
      <dl className="play-screen__failure-meta">
        <div>
          <dt>Arquivo original</dt>
          <dd>{containerDisplayLabel(hints)}</dd>
        </div>
        <div>
          <dt>Resolução</dt>
          <dd>{formatResolutionLabel(width, height)}</dd>
        </div>
        <div>
          <dt>Vídeo</dt>
          <dd>{videoCodec || 'Não identificado (sem codecs no cabeçalho)'}</dd>
        </div>
        <div>
          <dt>Áudio</dt>
          <dd>{audioCodec || 'Não identificado (sem codecs no cabeçalho)'}</dd>
        </div>
      </dl>
      {resumeLabel ? (
        <p className="play-screen__failure-resume" role="status">
          Posição salva: <strong>{resumeLabel}</strong>
          {showGoogleFallback
            ? ' — o player Google não permite retomar no mesmo instante.'
            : ' — será aplicada ao voltar ao stream original.'}
        </p>
      ) : null}
      <div className="play-screen__failure-actions">
        {showGoogleFallback ? (
          <button
            type="button"
            className="play-screen__back-err play-screen__back-err--primary"
            onClick={onGoogleFallback}
          >
            Reproduzir com Player Google
          </button>
        ) : null}
        {showReturnOriginal ? (
          <button
            type="button"
            className="play-screen__back-err play-screen__back-err--secondary"
            onClick={onReturnOriginal}
          >
            Voltar ao stream original
          </button>
        ) : null}
        <button type="button" className="play-screen__back-err" onClick={onClose}>
          Voltar
        </button>
      </div>
    </div>
  );
}