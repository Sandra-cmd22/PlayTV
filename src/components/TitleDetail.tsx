import { hostingLabel } from '../lib/hosting';
import { backdropForTitulo, posterForTitulo } from '../lib/mediaImages';
import type { AnyTitulo, Filme, Serie } from '../types/catalog';

interface Props {
  titulo: AnyTitulo;
  onClose: () => void;
  onEdit: () => void;
  onToggleFavorito: () => void;
}

export function TitleDetail({ titulo, onClose, onEdit, onToggleFavorito }: Props) {
  const rec = titulo as AnyTitulo & Record<string, unknown>;
  const bg = backdropForTitulo(rec);
  const poster = posterForTitulo(rec);

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="detail-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="detail-panel__hero"
          style={bg ? { backgroundImage: `url(${bg})` } : undefined}
        />

        <div className="detail-panel__body">
          <DetailHeader
            titulo={titulo}
            poster={poster}
            onClose={onClose}
            onEdit={onEdit}
            onToggleFavorito={onToggleFavorito}
          />
          <DetailSinopse titulo={titulo} />
          <DetailLinks titulo={titulo} />
          {titulo.tipo === 'series' && <DetailSeasons serie={titulo as Serie} />}
        </div>
      </div>
    </div>
  );
}

function DetailHeader({
  titulo,
  poster,
  onClose,
  onEdit,
  onToggleFavorito,
}: {
  titulo: AnyTitulo;
  poster: string;
  onClose: () => void;
  onEdit: () => void;
  onToggleFavorito: () => void;
}) {
  return (
    <div className="detail-panel__head">
      {poster ? (
        <img
          src={poster}
          alt=""
          className="detail-panel__poster"
          referrerPolicy="no-referrer"
        />
      ) : null}
      <div className="detail-panel__head-text">
        <h2 id="detail-title">{titulo.titulo}</h2>
        {titulo.tituloOriginal && titulo.tituloOriginal !== titulo.titulo && (
          <p className="muted">{titulo.tituloOriginal}</p>
        )}
        <p className="muted">
          {titulo.tipo === 'series' ? 'Série' : 'Filme'}
          {titulo.ano ? ` · ${titulo.ano}` : ''}
          {titulo.nota ? ` · ★ ${titulo.nota.toFixed(1)}` : ''}
          {titulo.tmdbId ? ` · TMDB ${titulo.tmdbId}` : ''}
        </p>
        {titulo.generos.length > 0 && (
          <div className="chip-row">
            {titulo.generos.map((g) => (
              <span key={g} className="chip chip--static">
                {g}
              </span>
            ))}
          </div>
        )}
        <p className="muted small">Origem: {titulo.origemDados || 'manual'}</p>
        <div className="detail-panel__actions">
          <button type="button" className="btn" onClick={onToggleFavorito}>
            {titulo.favorito ? 'Remover favorito' : 'Favoritar'}
          </button>
          <button type="button" className="btn btn--primary" onClick={onEdit}>
            Editar
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

function DetailSinopse({ titulo }: { titulo: AnyTitulo }) {
  if (!titulo.sinopse) return null;
  return (
    <section className="detail-section">
      <h3>Sinopse</h3>
      <p>{titulo.sinopse}</p>
    </section>
  );
}

function DetailLinks({ titulo }: { titulo: AnyTitulo }) {
  const filme = titulo as Filme;
  if (titulo.tipo !== 'movie' || !filme.links?.length) return null;
  return (
    <section className="detail-section">
      <h3>Links</h3>
      <ul className="link-list">
        {filme.links.map((link) => (
          <li key={link.id}>
            <a href={link.url} target="_blank" rel="noopener noreferrer" className="link-pill">
              {link.label || 'Assistir'} · {hostingLabel(link.hosting)}
            </a>
            {link.driveRef?.fileId && (
              <span className="muted small">Drive fileId: {link.driveRef.fileId}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function DetailSeasons({ serie }: { serie: Serie }) {
  if (!serie.temporadas.length) return null;
  return (
    <section className="detail-section">
      <h3>Temporadas</h3>
      <div className="season-list">
        {serie.temporadas.map((temp) => (
          <div key={temp.numero} className="season-block">
            <h4>
              Temporada {temp.numero}
              {temp.titulo ? ` — ${temp.titulo}` : ''}
            </h4>
            <ul className="ep-list">
              {temp.episodios.map((ep) => (
                <li key={ep.numero}>
                  <span className="ep-label">
                    E{ep.numero}
                    {ep.titulo ? ` · ${ep.titulo}` : ''}
                  </span>
                  {ep.links.map((link) => (
                    <a
                      key={link.id}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link-pill"
                    >
                      {link.label || 'Assistir'} · {hostingLabel(link.hosting)}
                    </a>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}