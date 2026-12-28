import { backdropForTitulo, posterForTitulo } from '../../lib/mediaImages';
import { isFilmeParaUi, isSerieParaUi } from '../../lib/mediaKind';
import { tituloTemReproducao } from '../../lib/playLinks';
import { generoSlugFromNome, matchesGenero, sortTitulos } from '../../lib/search';
import type { AnyTitulo, CatalogoCompleto, Genero } from '../../types/catalog';

export interface TvRow {
  id: string;
  title: string;
  items: AnyTitulo[];
}

export type HomeFeedFilter = 'all' | 'movies' | 'series';

function generoAnimeNaHome(genero: Genero): boolean {
  const slug = genero.slug.toLowerCase();
  const nome = genero.nome.toLowerCase();
  return slug.includes('anime') || nome.includes('anime');
}

export function matchesHomeFeedFilter(
  t: AnyTitulo,
  catalog: CatalogoCompleto,
  filter: HomeFeedFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'movies') return isFilmeParaUi(t, catalog);
  if (filter === 'series') return isSerieParaUi(t, catalog);
  return true;
}

export function buildTvRows(
  catalog: CatalogoCompleto,
  todos: AnyTitulo[],
  favoritos: AnyTitulo[],
  section: 'home' | 'movies' | 'series' | 'favorites' | 'browse',
  generoSlug: string | null,
  recentementeAdicionados: AnyTitulo[] = [],
  homeFilter: HomeFeedFilter = 'all',
): TvRow[] {
  const disponiveis = todos.filter(tituloTemReproducao);
  const filmes = sortTitulos(disponiveis.filter((t) => isFilmeParaUi(t, catalog)));
  const series = sortTitulos(disponiveis.filter((t) => isSerieParaUi(t, catalog)));
  const filtered = (list: AnyTitulo[]) =>
    generoSlug ? list.filter((t) => matchesGenero(t, generoSlug)) : list;

  if (section === 'favorites') {
    const items = filtered(favoritos);
    return items.length ? [{ id: 'fav', title: 'Minha lista', items }] : [];
  }

  if (section === 'movies') {
    const items = filtered(filmes);
    return items.length ? [{ id: 'all-movies', title: 'Filmes', items }] : [];
  }

  if (section === 'series') {
    const items = filtered(series);
    return items.length ? [{ id: 'all-series', title: 'Séries', items }] : [];
  }

  if (section === 'browse') {
    const items = filtered(sortTitulos(disponiveis));
    return items.length ? [{ id: 'browse-all', title: 'Catálogo', items }] : [];
  }

  const homePick = (list: AnyTitulo[]) =>
    filtered(list).filter((t) => matchesHomeFeedFilter(t, catalog, homeFilter));

  const temImagem = (t: AnyTitulo) =>
    Boolean(
      posterForTitulo(t as AnyTitulo & Record<string, unknown>) ||
        backdropForTitulo(t as AnyTitulo & Record<string, unknown>),
    );

  const rows: TvRow[] = [];
  const jaNaHome = new Set<string>();

  const reservar = (items: AnyTitulo[]) => {
    items.forEach((t) => jaNaHome.add(t.id));
    return items;
  };

  const semRepetir = (list: AnyTitulo[]) => list.filter((t) => !jaNaHome.has(t.id));

  const recent = homePick(recentementeAdicionados);
  if (recent.length) {
    rows.push({
      id: 'recent-external',
      title: 'Adicionados recentemente',
      items: reservar(recent),
    });
  }

  const lancamentos2026 = semRepetir(
    homePick(disponiveis.filter((t) => Number(t.ano) === 2026)),
  ).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  if (lancamentos2026.length) {
    rows.push({
      id: 'releases-2026',
      title: 'Lançamentos de 2026',
      items: reservar(lancamentos2026.slice(0, 24)),
    });
  }

  const popularPool = semRepetir(homePick(disponiveis))
    .filter(temImagem)
    .sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0));
  if (popularPool.length) {
    rows.push({
      id: 'popular',
      title: 'Popular',
      items: reservar(popularPool.slice(0, 24)),
    });
  }

  const showMoviesRow = homeFilter === 'all' || homeFilter === 'movies';
  const showSeriesRow = homeFilter === 'all' || homeFilter === 'series';

  if (showMoviesRow && filmes.length) {
    const items = reservar(semRepetir(homePick(filmes)).slice(0, 24));
    if (items.length) {
      rows.push({
        id: 'movies',
        title: 'Filmes',
        items,
      });
    }
  }

  if (showSeriesRow && series.length) {
    const items = reservar(semRepetir(homePick(series)).slice(0, 24));
    if (items.length) {
      rows.push({
        id: 'series',
        title: 'Séries',
        items,
      });
    }
  }

  const genresWithContent = catalog.generos
    .map((g) => ({
      genero: g,
      items: semRepetir(homePick(disponiveis))
        .filter((t) => matchesGenero(t, g.slug))
        .slice(0, 18),
    }))
    .filter((x) => x.items.length >= 4 && !generoAnimeNaHome(x.genero))
    .slice(0, homeFilter === 'all' ? 3 : 4);

  genresWithContent.forEach(({ genero, items }) => {
    rows.push({
      id: `genre-${genero.slug}`,
      title: genero.nome,
      items,
    });
  });

  return rows;
}

export function heroCandidates(todos: AnyTitulo[], _catalog?: CatalogoCompleto | null): AnyTitulo[] {
  const comLink = sortTitulos(todos).filter(tituloTemReproducao);
  const withBackdrop = comLink.filter(
    (t) =>
      backdropForTitulo(t as AnyTitulo & Record<string, unknown>) ||
      posterForTitulo(t as AnyTitulo & Record<string, unknown>),
  );
  return withBackdrop.length ? withBackdrop : comLink;
}

export function formatRuntime(min?: number): string {
  if (!min || min <= 0) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
  return `${m} min`;
}

export function genreLabel(generos: Genero[], slug: string | null): string {
  if (!slug) return 'Todos';
  const hit = generos.find((g) => g.slug === slug);
  if (hit) return hit.nome;
  return slug.replace(/-/g, ' ');
}

/** Gêneros presentes nos títulos da seção (não só a lista fixa do catálogo). */
export function generosParaSecao(
  catalog: CatalogoCompleto,
  todos: AnyTitulo[],
  section: 'movies' | 'series',
): Genero[] {
  const disponiveis = todos.filter(tituloTemReproducao);
  const list =
    section === 'movies'
      ? disponiveis.filter((t) => isFilmeParaUi(t, catalog))
      : disponiveis.filter((t) => isSerieParaUi(t, catalog));

  const counts = new Map<string, { nome: string; total: number }>();
  for (const titulo of list) {
    for (const raw of titulo.generos ?? []) {
      const nome = raw.trim();
      if (!nome) continue;
      const slug = generoSlugFromNome(nome);
      if (!slug) continue;
      const prev = counts.get(slug);
      if (prev) prev.total += 1;
      else counts.set(slug, { nome, total: 1 });
    }
  }

  const catalogBySlug = new Map(catalog.generos.map((g) => [g.slug, g]));

  return Array.from(counts.entries())
    .filter(([, info]) => info.total > 0)
    .sort((a, b) => b[1].total - a[1].total || a[1].nome.localeCompare(b[1].nome, 'pt-BR'))
    .map(([slug, info]) => {
      const fromCatalog = catalogBySlug.get(slug);
      if (fromCatalog) return fromCatalog;
      return { id: `genre-sec-${slug}`, nome: info.nome, slug };
    });
}