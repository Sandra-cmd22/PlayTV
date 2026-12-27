/** Contexto ao assistir um episódio de série (cabeçalho do player). */
export interface PlayEpisodeInfo {
  temporada: number;
  episodio: number;
  tituloEpisodio?: string;
}