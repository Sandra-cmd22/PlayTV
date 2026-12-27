import type { ValidateItem } from './validate.js';

export interface CatalogTituloLike {
  id: string;
  titulo?: string;
  tituloOriginal?: string;
  tipo?: string;
  tmdbId?: number | null;
  links?: { url?: string; label?: string; idioma?: string; badges?: string[] }[];
  temporadas?: ValidateItem['temporadas'];
}

export interface CatalogoLike {
  filmes: CatalogTituloLike[];
  series: CatalogTituloLike[];
}

export function tituloToValidateItem(t: CatalogTituloLike): ValidateItem {
  return {
    id: String(t.id),
    titulo: t.titulo,
    tituloOriginal: t.tituloOriginal,
    tipo: t.tipo,
    tmdbId: t.tmdbId ?? null,
    links: (t.links || []).map((l) => ({
      url: l.url,
      label: l.label,
      idioma: l.idioma,
      badges: l.badges,
    })),
    temporadas: t.tipo === 'series' ? t.temporadas : undefined,
  };
}

export function catalogoToValidateItems(catalog: CatalogoLike): ValidateItem[] {
  return [...catalog.filmes, ...catalog.series].map(tituloToValidateItem);
}