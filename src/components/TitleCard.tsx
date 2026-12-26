import { useState } from 'react';
import { posterForTitulo } from '../lib/mediaImages';
import type { AnyTitulo } from '../types/catalog';

interface Props {
  titulo: AnyTitulo;
  onOpen: () => void;
}

export function TitleCard({ titulo, onOpen }: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const capa = posterForTitulo(titulo as AnyTitulo & Record<string, unknown>);
  const showPoster = Boolean(capa) && !imgFailed;

  return (
    <button type="button" className="title-card" onClick={onOpen}>
      <div className="title-card__visual">
        {showPoster ? (
          <img
            src={capa}
            alt=""
            className="title-card__img"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="title-card__placeholder" aria-hidden>
            {titulo.titulo.slice(0, 2).toUpperCase()}
          </div>
        )}
        {titulo.favorito && (
          <span className="title-card__fav" aria-label="Favorito">
            ★
          </span>
        )}
      </div>
      <div className="title-card__meta">
        <p className="title-card__title">{titulo.titulo}</p>
        <p className="title-card__sub">
          {titulo.tipo === 'series' ? 'Série' : 'Filme'}
          {titulo.ano ? ` · ${titulo.ano}` : ''}
          {titulo.incompleto ? ' · incompleto' : ''}
        </p>
      </div>
    </button>
  );
}