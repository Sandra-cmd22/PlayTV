import { useState } from 'react';
import { createVideoLink } from '../lib/hosting';
import { upsertEpisodio, upsertTemporada } from '../services/importExport';
import { searchTmdb, tmdbConfigured } from '../services/tmdb';
import type { AnyTitulo, Filme, Serie, TmdbSearchResult } from '../types/catalog';

interface Props {
  titulo: AnyTitulo;
  onCancel: () => void;
  onSave: (t: AnyTitulo) => void;
  onEnrichTmdb: (t: AnyTitulo, tmdbId?: number) => Promise<AnyTitulo>;
}

export function TitleEditor({ titulo, onCancel, onSave, onEnrichTmdb }: Props) {
  const [draft, setDraft] = useState<AnyTitulo>(structuredClone(titulo));
  const [busy, setBusy] = useState(false);
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbHits, setTmdbHits] = useState<TmdbSearchResult[]>([]);
  const [msg, setMsg] = useState('');

  const isFilme = draft.tipo === 'movie';
  const filme = draft as Filme;
  const serie = draft as Serie;

  const update = (patch: Partial<AnyTitulo>) => {
    setDraft((prev) => ({ ...prev, ...patch }) as AnyTitulo);
  };

  const onGenerosChange = (value: string) => {
    update({
      generos: value
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  const addMovieLink = () => {
    const url = window.prompt('URL do vídeo (Google Drive, Gofile, etc.)');
    if (!url?.trim()) return;
    const label = window.prompt('Rótulo do link (opcional)') || 'Assistir';
    update({ links: [...filme.links, createVideoLink(url, label)] });
  };

  const runTmdbSearch = async () => {
    if (!tmdbConfigured()) {
      setMsg('Configure VITE_TMDB_API_KEY no .env');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      const tipo = draft.tipo === 'series' ? 'series' : 'movie';
      const hits = await searchTmdb(tmdbQuery, tipo);
      setTmdbHits(hits);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Erro na busca TMDB');
    } finally {
      setBusy(false);
    }
  };

  const applyTmdb = async (id: number) => {
    setBusy(true);
    setMsg('');
    try {
      const enriched = await onEnrichTmdb(draft, id);
      setDraft(enriched);
      setMsg('Metadados TMDB aplicados.');
      setTmdbHits([]);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Erro ao enriquecer');
    } finally {
      setBusy(false);
    }
  };

  const addEpLink = (tempNum: number, epNum: number) => {
    const url = window.prompt(`URL do episódio T${tempNum}E${epNum}`);
    if (!url?.trim()) return;
    const label = window.prompt('Rótulo (opcional)') || `T${tempNum}E${epNum}`;
    const next = structuredClone(serie) as Serie;
    const temp = upsertTemporada(next, tempNum);
    const ep = upsertEpisodio(temp, epNum);
    ep.links.push(createVideoLink(url, label));
    setDraft(next);
  };

  const addTemporada = () => {
    const n = Number(window.prompt('Número da nova temporada', '1'));
    if (!n) return;
    const next = structuredClone(serie) as Serie;
    const temp = upsertTemporada(next, n);
    upsertEpisodio(temp, 1);
    setDraft(next);
  };

  return (
    <div className="modal-overlay" role="presentation" onClick={onCancel}>
      <div
        className="editor-panel"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="editor-panel__head">
          <h2>{isFilme ? 'Editar filme' : 'Editar série'}</h2>
          <button type="button" className="btn" onClick={onCancel}>
            Cancelar
          </button>
        </header>

        <div className="editor-grid">
          <label className="field">
            <span>Título</span>
            <input value={draft.titulo} onChange={(e) => update({ titulo: e.target.value })} />
          </label>
          <label className="field">
            <span>Título original</span>
            <input
              value={draft.tituloOriginal || ''}
              onChange={(e) => update({ tituloOriginal: e.target.value })}
            />
          </label>
          <label className="field field--full">
            <span>Sinopse</span>
            <textarea
              rows={4}
              value={draft.sinopse || ''}
              onChange={(e) => update({ sinopse: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Ano</span>
            <input
              type="number"
              value={draft.ano ?? ''}
              onChange={(e) =>
                update({ ano: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </label>
          <label className="field">
            <span>TMDB ID</span>
            <input
              type="number"
              value={draft.tmdbId ?? ''}
              onChange={(e) =>
                update({ tmdbId: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </label>
          <label className="field field--full">
            <span>Gêneros (vírgula)</span>
            <input
              value={draft.generos.join(', ')}
              onChange={(e) => onGenerosChange(e.target.value)}
            />
          </label>
          <label className="field field--full">
            <span>URL da capa</span>
            <input value={draft.capa || ''} onChange={(e) => update({ capa: e.target.value })} />
          </label>
          <label className="field field--full">
            <span>URL do fundo</span>
            <input
              value={draft.imagemFundo || ''}
              onChange={(e) => update({ imagemFundo: e.target.value })}
            />
          </label>
        </div>

        <section className="editor-section">
          <h3>TMDB</h3>
          <div className="tmdb-row">
            <input
              value={tmdbQuery}
              onChange={(e) => setTmdbQuery(e.target.value)}
              placeholder="Buscar no TMDB por título…"
            />
            <button type="button" className="btn" disabled={busy} onClick={runTmdbSearch}>
              Buscar
            </button>
          </div>
          {tmdbHits.length > 0 && (
            <ul className="tmdb-hits">
              {tmdbHits.slice(0, 8).map((hit) => (
                <li key={hit.id}>
                  <button type="button" className="btn" onClick={() => applyTmdb(hit.id)}>
                    {hit.title || hit.name} ({hit.id})
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {isFilme ? (
          <section className="editor-section">
            <h3>Links de vídeo</h3>
            <ul className="link-list">
              {filme.links.map((l) => (
                <li key={l.id}>
                  <code>{l.label || 'Link'}</code> — {l.hosting}
                </li>
              ))}
            </ul>
            <button type="button" className="btn" onClick={addMovieLink}>
              Adicionar link
            </button>
          </section>
        ) : (
          <section className="editor-section">
            <h3>Temporadas e episódios</h3>
            {serie.temporadas.map((temp) => (
              <div key={temp.numero} className="season-block">
                <h4>Temporada {temp.numero}</h4>
                <ul className="ep-list">
                  {temp.episodios.map((ep) => (
                    <li key={ep.numero}>
                      <span>
                        Episódio {ep.numero} · {ep.links.length} link(s)
                      </span>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => addEpLink(temp.numero, ep.numero)}
                      >
                        Adicionar link
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          const num =
                            Number(window.prompt('Novo número de episódio', String(ep.numero + 1))) ||
                            ep.numero + 1;
                          const next = structuredClone(serie) as Serie;
                          const t = upsertTemporada(next, temp.numero);
                          upsertEpisodio(t, num);
                          setDraft(next);
                        }}
                      >
                        Novo ep.
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <button type="button" className="btn" onClick={addTemporada}>
              Adicionar temporada
            </button>
          </section>
        )}

        {msg && <p className="form-msg">{msg}</p>}

        <footer className="editor-panel__foot">
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy}
            onClick={() => onSave(draft)}
          >
            Salvar
          </button>
        </footer>
      </div>
    </div>
  );
}