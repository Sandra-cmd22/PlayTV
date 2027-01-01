import { useState } from 'react';

interface Props {
  title: string;
  titleLogo?: string;
}

export function TvRowTitle({ title, titleLogo }: Props) {
  const [logoFailed, setLogoFailed] = useState(false);
  const showLogo = Boolean(titleLogo) && !logoFailed;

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
      ) : (
        <h2 className="tv-row__title">{title}</h2>
      )}
      {showLogo ? <h2 className="tv-row__title tv-row__title--sr">{title}</h2> : null}
    </div>
  );
}