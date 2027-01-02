import { isSerieParaUi } from '../../lib/mediaKind';
import { topicTagsForTitle } from '../../lib/tmdbHomeTopics';
import type { AnyTitulo, CatalogoCompleto } from '../../types/catalog';
import { generoSlugFromNome, matchesGenero } from '../../lib/search';
import { homeTopicLogo } from './homeTopicLogos';
import type { HomeFeedFilter, TvRow } from './rows';
import { matchesHomeFeedFilter } from './rows';
import type { Genero } from '../../types/catalog';

export type HomeTopicSort = 'recent-pop' | 'orig-pop' | 'rating' | 'pop';

export interface HomeCuratedTopic {
  id: string;
  title: string;
  /** Tag principal; linhas also match `origTag` quando definida. */
  tag: string;
  origTag?: string;
  sort: HomeTopicSort;
  minItems?: number;
  limit?: number;
}

export const HOME_BRAND_TOPICS = [
  { id: 'netflix', title: 'Netflix', tag: 'netflix', origTag: 'netflix-orig', sort: 'orig-pop' },
  { id: 'max-hbo', title: 'HBO Max', tag: 'max-hbo', origTag: 'max-orig', sort: 'orig-pop' },
  { id: 'prime-video', title: 'Prime Video', tag: 'prime-video', origTag: 'prime-orig', sort: 'orig-pop' },
  { id: 'paramount', title: 'Paramount+', tag: 'paramount', origTag: 'paramount-orig', sort: 'orig-pop' },
  { id: 'pixar', title: 'Pixar', tag: 'pixar', sort: 'recent-pop' },
  { id: 'marvel', title: 'Marvel', tag: 'marvel', sort: 'recent-pop' },
  { id: 'dc', title: 'DC', tag: 'dc', sort: 'recent-pop' },
  { id: 'apple-tv', title: 'Apple TV', tag: 'apple-tv', origTag: 'apple-orig', sort: 'orig-pop' },
  { id: 'star-wars', title: 'Star Wars', tag: 'star-wars', sort: 'recent-pop' },
  { id: 'nat-geo', title: 'National Geographic', tag: 'nat-geo', sort: 'recent-pop' },
  { id: 'disney', title: 'Disney', tag: 'disney', sort: 'recent-pop' },
  { id: 'a24', title: 'A24', tag: 'a24', sort: 'rating' },
] as const satisfies readonly HomeCuratedTopic[];

export type HomeBrandId = (typeof HOME_BRAND_TOPICS)[number]['id'];

export const HOME_CURATED_TOPICS: HomeCuratedTopic[] = [
  { id: 'aclamados', title: 'Aclamados pela crítica', tag: 'aclamados', sort: 'rating' },
];

function mediaTipoUi(t: AnyTitulo, catalog: CatalogoCompleto): 'movie' | 'series' {
  if (isSerieParaUi(t, catalog)) return 'series';
  return 'movie';
}

function titleHasTag(t: AnyTitulo, catalog: CatalogoCompleto, tag: string, origTag?: string): boolean {
  const tipo = mediaTipoUi(t, catalog) === 'series' ? 'series' : 'movie';
  const tags = topicTagsForTitle(t, tipo);
  return tags.includes(tag) || (origTag !== undefined && tags.includes(origTag));
}

function sortTopicItems(items: AnyTitulo[], sort: HomeTopicSort, origTag?: string, catalog?: CatalogoCompleto): AnyTitulo[] {
  const tipoCache = new Map<string, string[]>();
  const tagsOf = (t: AnyTitulo) => {
    if (!tipoCache.has(t.id)) {
      const tipo = isSerieParaUi(t, catalog) ? 'series' : 'movie';
      tipoCache.set(t.id, topicTagsForTitle(t, tipo));
    }
    return tipoCache.get(t.id)!;
  };

  const cmp = (a: AnyTitulo, b: AnyTitulo): number => {
    const yearA = Number(a.ano) || 0;
    const yearB = Number(b.ano) || 0;
    const notaA = a.nota ?? 0;
    const notaB = b.nota ?? 0;
    const popA = notaA;
    const popB = notaB;

    if (sort === 'rating') {
      if (notaB !== notaA) return notaB - notaA;
      return yearB - yearA;
    }
    if (sort === 'pop') {
      if (popB !== popA) return popB - popA;
      return yearB - yearA;
    }
    if (sort === 'orig-pop' && origTag) {
      const oa = tagsOf(a).includes(origTag) ? 1 : 0;
      const ob = tagsOf(b).includes(origTag) ? 1 : 0;
      if (ob !== oa) return ob - oa;
      if (notaB !== notaA) return notaB - notaA;
      return yearB - yearA;
    }
    if (yearB !== yearA) return yearB - yearA;
    if (notaB !== notaA) return notaB - notaA;
    return b.atualizadoEm.localeCompare(a.atualizadoEm);
  };

  return [...items].sort(cmp);
}

export type HomeBrandCollection = { id: HomeBrandId; row: TvRow };

export function buildHomeBrandCollections(
  catalog: CatalogoCompleto,
  pool: AnyTitulo[],
): HomeBrandCollection[] {
  const types = new Map([
    ...catalog.filmes.map(({ id }) => [id, 'movie'] as const),
    ...catalog.series.map(({ id }) => [id, 'series'] as const),
  ]);
  const titlesWithTags = [...new Map(pool.map((t) => [t.id, t])).values()].map((title) => ({
    title,
    tags: topicTagsForTitle(title, types.get(title.id) ?? mediaTipoUi(title, catalog)),
  }));
  return HOME_BRAND_TOPICS.flatMap((brand) => {
    const origTag = 'origTag' in brand ? brand.origTag : undefined;
    const items = titlesWithTags
      .filter(({ tags }) => tags.includes(brand.tag) || (origTag && tags.includes(origTag)))
      .map(({ title }) => title);
    return items.length
      ? [{ id: brand.id, row: { id: `brand-${brand.id}`, title: brand.title, items: sortTopicItems(items, brand.sort, origTag, catalog) } }]
      : [];
  });
}

export function buildHomeCuratedRows(
  catalog: CatalogoCompleto,
  pool: AnyTitulo[],
  homeFilter: HomeFeedFilter,
  reservar: (items: AnyTitulo[]) => AnyTitulo[],
  semRepetir: (list: AnyTitulo[]) => AnyTitulo[],
): TvRow[] {
  const rows: TvRow[] = [];
  const filteredPool = pool.filter((t) => matchesHomeFeedFilter(t, catalog, homeFilter));

  for (const topic of HOME_CURATED_TOPICS) {
    const min = topic.minItems ?? 4;
    const limit = topic.limit ?? 18;
    const matched = semRepetir(
      filteredPool.filter((t) => titleHasTag(t, catalog, topic.tag, topic.origTag)),
    );
    if (matched.length < min) continue;
    const items = reservar(sortTopicItems(matched, topic.sort, topic.origTag).slice(0, limit));
    if (items.length < min) continue;
    const titleLogo = homeTopicLogo(topic.id);
    rows.push({
      id: `topic-${topic.id}`,
      title: topic.title,
      items,
      ...(titleLogo ? { titleLogo } : {}),
    });
  }

  return rows;
}

function generoAnimeNaHome(genero: Genero): boolean {
  const slug = genero.slug.toLowerCase();
  const nome = genero.nome.toLowerCase();
  return slug.includes('anime') || nome.includes('anime');
}

/** Fileiras de gênero no fim da home (a partir dos títulos com vídeo). */
export function buildHomeGenreRows(
  catalog: CatalogoCompleto,
  pool: AnyTitulo[],
  homeFilter: HomeFeedFilter,
  semRepetir: (list: AnyTitulo[]) => AnyTitulo[],
  reservar: (items: AnyTitulo[]) => AnyTitulo[],
  maxRows = 10,
): TvRow[] {
  const filteredPool = pool.filter((t) => matchesHomeFeedFilter(t, catalog, homeFilter));
  const counts = new Map<string, { nome: string; total: number }>();

  for (const titulo of filteredPool) {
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
  const generos = Array.from(counts.entries())
    .filter(([, info]) => info.total >= 4)
    .sort((a, b) => b[1].total - a[1].total || a[1].nome.localeCompare(b[1].nome, 'pt-BR'))
    .map(([slug, info]) => {
      const fromCatalog = catalogBySlug.get(slug);
      if (fromCatalog) return fromCatalog;
      return { id: `genre-home-${slug}`, nome: info.nome, slug };
    })
    .filter((g) => !generoAnimeNaHome(g))
    .slice(0, maxRows);

  const rows: TvRow[] = [];
  for (const genero of generos) {
    const items = semRepetir(
      filteredPool.filter((t) => matchesGenero(t, genero.slug)),
    ).slice(0, 18);
    if (items.length < 4) continue;
    rows.push({
      id: `genre-${genero.slug}`,
      title: genero.nome,
      items: reservar(items),
    });
  }
  return rows;
}
