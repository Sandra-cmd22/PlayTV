import { GenreFilter } from '../components/GenreFilter';
import { ImportExportPanel } from '../components/ImportExportPanel';
import { NavRail } from '../components/NavRail';
import { SearchBar } from '../components/SearchBar';
import { TitleDetail } from '../components/TitleDetail';
import { TitleEditor } from '../components/TitleEditor';
import { TitleGrid } from '../components/TitleGrid';
import { useCatalog } from '../hooks/useCatalog';
import { reloadCatalogFromFiles } from '../services/catalogStorage';
import { countByGenero } from '../lib/search';
import { tmdbConfigured } from '../services/tmdb';
import '../admin/admin.css';

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat-card">
      <span className="stat-card__label">{label}</span>
      <strong className="stat-card__value">{value}</strong>
    </div>
  );
}

export default function AdminApp() {
  const c = useCatalog();

  if (c.loading || !c.catalog) {
    return (
      <div className="boot-screen">
        <div className="spinner" aria-hidden />
        <p>{c.enrichBusy ? 'Buscando capas no TMDB…' : 'Carregando catálogo Play-TV…'}</p>
        {c.enrichProgress && c.enrichProgress.total > 0 && (
          <p className="muted small">
            {c.enrichProgress.done}/{c.enrichProgress.total}
            {c.enrichProgress.current ? ` · ${c.enrichProgress.current}` : ''}
          </p>
        )}
      </div>
    );
  }

  const generoStats = countByGenero(c.todosTitulos, c.catalog.generos);

  let gridItems = c.todosTitulos;
  let title = 'Início';

  if (c.view === 'filmes') {
    gridItems = c.filmesFiltrados;
    title = 'Filmes';
  } else if (c.view === 'series') {
    gridItems = c.seriesFiltradas;
    title = 'Séries';
  } else if (c.view === 'favoritos') {
    gridItems = c.favoritos;
    title = 'Favoritos';
  } else if (c.view === 'inicio') {
    gridItems = c.todosTitulos.slice(0, 24);
    title = 'Painel — Início';
  }

  const showFilters =
    c.view === 'filmes' || c.view === 'series' || c.view === 'favoritos';

  const showGrid =
    c.view === 'inicio' ||
    c.view === 'filmes' ||
    c.view === 'series' ||
    c.view === 'favoritos';

  return (
    <div className="app-shell">
      <NavRail
        view={c.view}
        onChange={c.setView}
        counts={{
          filmes: c.catalog.filmes.length,
          series: c.catalog.series.length,
          favoritos: c.favoritos.length,
          incompletos: c.incompletos.length,
        }}
      />

      <main className="main-panel">
        <header className="main-header">
          <div>
            <h1>{title}</h1>
            <p className="muted">
              Painel de gerenciamento · {c.catalog.filmes.length} filmes ·{' '}
              {c.catalog.series.length} séries
              {c.catalog.meta.contagemFilmes != null ? (
                <>
                  {' '}
                  · validação: {c.catalog.meta.contagemFilmes} filmes +{' '}
                  {c.catalog.meta.contagemSeries} séries = {c.catalog.meta.titulosCatalogo}{' '}
                  títulos
                </>
              ) : null}{' '}
              · {tmdbConfigured() ? 'TMDB ativo' : 'TMDB pendente (.env)'}
            </p>
            <p className="muted small">
              <a href="/" className="admin-link">
                ← Voltar ao app de TV
              </a>
            </p>
          </div>
          {showFilters && <SearchBar value={c.query} onChange={c.setQuery} />}
        </header>

        {c.view === 'inicio' && (
          <section className="stats-row">
            <StatCard label="Filmes" value={c.catalog.filmes.length} />
            <StatCard label="Séries" value={c.catalog.series.length} />
            <StatCard label="Favoritos" value={c.favoritos.length} />
            <StatCard label="Incompletos" value={c.incompletos.length} />
          </section>
        )}

        {showFilters && (
          <>
            <GenreFilter
              generos={c.catalog.generos}
              value={c.generoSlug}
              onChange={c.setGeneroSlug}
            />
            <label className="toggle-incomplete">
              <input
                type="checkbox"
                checked={c.somenteIncompletos}
                onChange={(e) => c.setSomenteIncompletos(e.target.checked)}
              />
              Mostrar só incompletos
            </label>
          </>
        )}

        {c.view === 'generos' && (
          <section className="genre-stats">
            {generoStats.map(({ genero, total }) => (
              <button
                key={genero.id}
                type="button"
                className="genre-stat-card"
                onClick={() => {
                  c.setGeneroSlug(genero.slug);
                  c.setView('filmes');
                }}
              >
                <span>{genero.nome}</span>
                <strong>{total}</strong>
              </button>
            ))}
            {!generoStats.length && (
              <p className="empty-state">
                Cadastre títulos com gêneros para ver estatísticas.
              </p>
            )}
          </section>
        )}

        {c.view === 'gerenciar' && (
          <>
            <div className="btn-row">
              <button type="button" className="btn btn--primary" onClick={c.novoFilme}>
                Novo filme
              </button>
              <button type="button" className="btn" onClick={c.novaSerie}>
                Nova série
              </button>
            </div>
            <ImportExportPanel
              onImportJson={c.importJson}
              onImportCsv={c.importCsv}
              onExport={c.exportAll}
              onResetSeed={c.resetFromSeed}
              onEnrichCatalog={async () => {
                await c.enrichCatalog();
              }}
              enrichProgress={c.enrichProgress}
              enrichBusy={c.enrichBusy}
              onReloadFiles={async () => {
                await reloadCatalogFromFiles();
                await c.resetFromSeed();
                window.location.reload();
              }}
              incompletos={c.incompletos.length}
            />
          </>
        )}

        {showGrid && (
          <TitleGrid
            items={gridItems}
            onSelect={c.setSelectedId}
            emptyMessage="Nenhum título nesta seção. Use Gerenciar para cadastrar ou importar."
          />
        )}
      </main>

      {c.selected && !c.editing && (
        <TitleDetail
          titulo={c.selected}
          onClose={() => c.setSelectedId(null)}
          onEdit={() => c.setEditing(c.selected)}
          onToggleFavorito={() => c.toggleFavorito(c.selected!.id)}
        />
      )}

      {c.editing && (
        <TitleEditor
          titulo={c.editing}
          onCancel={() => c.setEditing(null)}
          onSave={c.saveTitulo}
          onEnrichTmdb={c.enrichFromTmdb}
        />
      )}
    </div>
  );
}