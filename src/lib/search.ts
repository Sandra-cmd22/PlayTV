import type { AnyTitulo, Genero } from '../types/catalog';

export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function matchesQuery(t: AnyTitulo, query: string): boolean {
  const q = normalizeForSearch(query);
  if (!q) return true;
  const hay = normalizeForSearch(
    [t.titulo, t.tituloOriginal || '', t.generos.join(' '), String(t.ano || '')].join(' '),
  );
  return q.split(/\s+/).every((token) => hay.includes(token));
}

/** Slug estável para filtro de gênero (alinha chips da TV com `matchesGenero`). */
export function generoSlugFromNome(nome: string): string {
  return normalizeForSearch(nome)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function matchesGenero(t: AnyTitulo, generoSlug: string | null): boolean {
  if (!generoSlug || generoSlug === 'todos') return true;
  return (t.generos ?? []).some((g) => generoSlugFromNome(g) === generoSlug);
}

export function sortTitulos(list: AnyTitulo[]): AnyTitulo[] {
  return [...list].sort((a, b) => {
    if (a.favorito !== b.favorito) return a.favorito ? -1 : 1;
    return b.atualizadoEm.localeCompare(a.atualizadoEm);
  });
}

export function countByGenero(titulos: AnyTitulo[], generos: Genero[]): { genero: Genero; total: number }[] {
  return generos
    .map((genero) => ({
      genero,
      total: titulos.filter((t) => matchesGenero(t, genero.slug)).length,
    }))
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total);
}