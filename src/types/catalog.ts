export type MediaTipo = 'movie' | 'series';

export type HostingType = 'google_drive' | 'gofile' | 'other';

/** Preparado para futura sincronização com acervo no Google Drive. */
export interface DriveAssetRef {
  fileId?: string;
  folderId?: string;
  nomeArquivo?: string;
}

/** pt-BR | en | unknown — só preencher quando confirmado ou marcar unknown explicitamente. */
export type VideoLinkIdioma = 'pt-BR' | 'en' | 'unknown';

export interface CatalogPendencia {
  codigo: string;
  mensagem: string;
  desde?: string;
}

export interface VideoLink {
  id: string;
  url: string;
  label?: string;
  hosting: HostingType;
  badges?: string[];
  driveRef?: DriveAssetRef;
  /** URL de legenda (.srt / .vtt) no Drive ou outro host. */
  subtitleUrl?: string;
  /** Idioma do áudio neste ficheiro (catálogo mantido). */
  idioma?: VideoLinkIdioma;
}

export interface CatalogMeta {
  version: number;
  atualizadoEm: string;
  origem?: string;
  /** Validação após import/sync/repartição filme×série */
  contagemFilmes?: number;
  contagemSeries?: number;
  titulosCatalogo?: number;
}

export interface TituloBase {
  id: string;
  tipo: MediaTipo;
  titulo: string;
  tituloOriginal?: string;
  sinopse?: string;
  capa?: string;
  imagemFundo?: string;
  ano?: number;
  generos: string[];
  duracaoMin?: number;
  nota?: number;
  tmdbId?: number;
  /** Tipo na fonte (acervo/TMDB): separa Filmes vs Séries na TV. */
  fonteMediaTipo?: MediaTipo;
  /** Valor bruto `mediaType` do Importador-Acervo (`movie` / `tv`). */
  mediaTypeOrigem?: string;
  /** ID estável na fonte externa (ex.: documento Firestore do acervo). */
  fonteExternaId?: string;
  links: VideoLink[];
  favorito: boolean;
  origemDados?: string;
  incompleto?: boolean;
  /** Revisão humana (conflito Drive, TMDB, áudio, etc.). */
  pendencias?: CatalogPendencia[];
  criadoEm: string;
  atualizadoEm: string;
}

export interface Filme extends TituloBase {
  tipo: 'movie';
}

export interface Episodio {
  numero: number;
  titulo?: string;
  sinopse?: string;
  duracaoMin?: number;
  capa?: string;
  links: VideoLink[];
}

export interface Temporada {
  numero: number;
  titulo?: string;
  completa?: boolean;
  linkCompleto?: VideoLink | null;
  episodios: Episodio[];
}

export interface Serie extends TituloBase {
  tipo: 'series';
  temporadas: Temporada[];
}

export interface Genero {
  id: string;
  nome: string;
  slug: string;
}

export interface CatalogoCompleto {
  meta: CatalogMeta;
  generos: Genero[];
  filmes: Filme[];
  series: Serie[];
}

export type AnyTitulo = Filme | Serie;

export interface TmdbSearchResult {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
  media_type?: string;
}

export type AppView =
  | 'inicio'
  | 'filmes'
  | 'series'
  | 'favoritos'
  | 'generos'
  | 'gerenciar';