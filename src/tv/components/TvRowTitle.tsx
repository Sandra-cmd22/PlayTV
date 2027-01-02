import { useState } from 'react';

interface Props {
  title: string;
  titleLogo?: string;
  /** Se a imagem falhar, mantém o nome visível (útil em marcas escuras). */
  titleFallbackAlways?: boolean;
}

export function TvRowTitle({ title, titleLogo, titleFallbackAlways }: Props) {
  const [logoFailed, setLogoFailed] = useState(false);
  const showLogo = Boolean(titleLogo) && !logoFailed;
  const showVisibleTitle = !showLogo || titleFallbackAlways;

  return (
    <div className="tv-row__head">
      {showLogo ? (
        <img
          className="tv-row__title-logo"
          src={titleLogo}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setLogoFailed(true)}
        />
      ) : null}
      {showVisibleTitle ? (
        <h2 className="tv-row__title">{title}</h2>
      ) : (
        <h2 className="tv-row__title tv-row__title--sr">{title}</h2>
      )}
    </div>
  );
}