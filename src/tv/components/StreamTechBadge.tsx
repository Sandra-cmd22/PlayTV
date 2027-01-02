import {
  streamTechDetailLine,
  streamTechTitle,
  type StreamTechDisplay,
} from '../../lib/streamTechIndicator';

interface Props {
  info: StreamTechDisplay;
}

/** Indicador discreto de origem/qualidade técnica (não altera o stream). */
export function StreamTechBadge({ info }: Props) {
  return (
    <div
      className="play-screen__stream-tech"
      role="status"
      aria-label={`${streamTechTitle(info.mode)}. ${streamTechDetailLine(info)}`}
    >
      <span className="play-screen__stream-tech-title">{streamTechTitle(info.mode)}</span>
      <span className="play-screen__stream-tech-detail">{streamTechDetailLine(info)}</span>
    </div>
  );
}