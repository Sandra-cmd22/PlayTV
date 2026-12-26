import { useState } from 'react';
import { reloadCatalogFromFiles } from '../services/catalogStorage';
import { tmdbConfigured } from '../services/tmdb';
import type { EnrichProgress } from '../services/tmdbEnrich';

interface Props {
  onImportJson: (text: string, mode: 'merge' | 'replace', enrichAfter: boolean) => Promise<void>;
  onImportCsv: (text: string, mode: 'merge' | 'replace', enrichAfter: boolean) => Promise<void>;
  onExport: () => void;
  onResetSeed: () => void;
  onEnrichCatalog?: () => Promise<void>;
  enrichProgress?: EnrichProgress | null;
  enrichBusy?: boolean;
  onReloadFiles?: () => void;
  incompletos: number;
}

const CSV_HELP = `tipo,id,titulo,titulo_original,sinopse,ano,generos,tmdb_id,capa,poster_url,imagem_fundo,backdrop_url,temporada,episodio,link_url,link_label,favorito
movie,filme1,Exemplo,,,2020,Ação;Drama,123,/abc.jpg,,,,,https://drive.google.com/...,Assistir,false
movie,filme2,Com capa URL,,,,,550,https://image.tmdb.org/t/p/w500/...,,,,,,Assistir,false
series,serie1,Minha Série,,,,Drama,456,,/poster.jpg,,,1,1,https://drive.google.com/...,T1E1,false`;

export function ImportExportPanel({
  onImportJson,
  onImportCsv,
  onExport,
  onResetSeed,
  onEnrichCatalog,
  enrichProgress,
  enrichBusy,
  onReloadFiles,
  incompletos,
}: Props) {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [enrichAfterImport, setEnrichAfterImport] = useState(true);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const readFile = async (file: File, kind: 'json' | 'csv') => {
    setBusy(true);
    setMsg('Lendo arquivo…');
    const text = await file.text();
    try {
      if (kind === 'json') await onImportJson(text, mode, enrichAfterImport);
      else await onImportCsv(text, mode, enrichAfterImport);
      const suffix = enrichAfterImport && tmdbConfigured() ? ' (capas TMDB quando necessário)' : '';
      setMsg(`Importado: ${file.name}${suffix}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Falha na importação');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    if (!window.confirm('Isso apaga o catálogo local e recarrega o seed. Continuar?')) return;
    onResetSeed();
    setMsg('Seed recarregado.');
  };

  const progressLabel =
    enrichProgress && enrichProgress.total > 0
      ? `TMDB: ${enrichProgress.done}/${enrichProgress.total}${
          enrichProgress.current ? ` — ${enrichProgress.current}` : ''
        }`
      : enrichBusy
        ? 'Consultando TMDB…'
        : '';

  return (
    <section className="panel-card">
      <h2>Gerenciar catálogo</h2>
      <p className="muted">
        Dados salvos no navegador (<code>localStorage</code>). Capas usam o campo <code>capa</code>;
        na importação aceitamos aliases (<code>posterUrl</code>, <code>poster_path</code>, etc.).
      </p>
      {!tmdbConfigured() && (
        <p className="warn-banner">
          TMDB: crie <code>.env</code> com <code>VITE_TMDB_API_KEY=sua_chave</code> e reinicie{' '}
          <code>npm run dev</code>.
        </p>
      )}
      {incompletos > 0 && (
        <p className="muted">
          Registros incompletos: <strong>{incompletos}</strong>
        </p>
      )}

      <label className="field">
        <span>Modo de importação</span>
        <select value={mode} onChange={(e) => setMode(e.target.value as 'merge' | 'replace')}>
          <option value="merge">Mesclar (mesmo id atualiza sem duplicar)</option>
          <option value="replace">Substituir catálogo inteiro</option>
        </select>
      </label>

      <label className="field field--row">
        <input
          type="checkbox"
          checked={enrichAfterImport}
          onChange={(e) => setEnrichAfterImport(e.target.checked)}
          disabled={!tmdbConfigured()}
        />
        <span>Após importar, buscar capas/fundo no TMDB quando houver tmdbId e faltar imagem</span>
      </label>

      <div className="btn-row">
        <label className={`btn btn--file${busy ? ' btn--disabled' : ''}`}>
          Importar JSON
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            disabled={busy || enrichBusy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await readFile(f, 'json');
              e.target.value = '';
            }}
          />
        </label>
        <label className={`btn btn--file${busy ? ' btn--disabled' : ''}`}>
          Importar CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={busy || enrichBusy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await readFile(f, 'csv');
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" className="btn btn--primary" onClick={onExport} disabled={busy || enrichBusy}>
          Exportar JSON
        </button>
        {onEnrichCatalog && tmdbConfigured() && (
          <button
            type="button"
            className="btn"
            disabled={busy || enrichBusy}
            onClick={async () => {
              setMsg('Enriquecendo catálogo…');
              try {
                await onEnrichCatalog();
                setMsg('Capas atualizadas pelo TMDB.');
              } catch (e) {
                setMsg(e instanceof Error ? e.message : 'Falha no enriquecimento');
              }
            }}
          >
            Enriquecer capas TMDB
          </button>
        )}
        <button type="button" className="btn" onClick={reset} disabled={busy || enrichBusy}>
          Recarregar seed
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || enrichBusy}
          onClick={async () => {
            if (onReloadFiles) onReloadFiles();
            else {
              await reloadCatalogFromFiles();
              window.location.reload();
            }
            setMsg('Catálogo recarregado dos arquivos JSON.');
          }}
        >
          Sincronizar public/data
        </button>
      </div>

      {(progressLabel || enrichProgress?.errors.length) && (
        <div className="enrich-progress" role="status">
          {progressLabel && <p className="muted">{progressLabel}</p>}
          {enrichProgress && enrichProgress.total > 0 && (
            <progress
              max={enrichProgress.total}
              value={enrichProgress.done}
              style={{ width: '100%' }}
            />
          )}
          {enrichProgress?.errors?.length ? (
            <details>
              <summary>Erros TMDB ({enrichProgress.errors.length})</summary>
              <ul className="enrich-errors">
                {enrichProgress.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}

      <details className="csv-help">
        <summary>Formato CSV</summary>
        <pre>{CSV_HELP}</pre>
      </details>

      {msg && <p className="form-msg">{msg}</p>}
    </section>
  );
}