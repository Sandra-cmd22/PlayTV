import type { MediaTipo } from '../types/catalog';

function temporadaComEpisodios(raw: Record<string, unknown>): boolean {
  const temps = raw.temporadas ?? raw.seasons;
  if (!Array.isArray(temps) || temps.length === 0) return false;
  return temps.some((temp) => {
    if (!temp || typeof temp !== 'object') return false;
    const rec = temp as Record<string, unknown>;
    const eps = rec.episodios ?? rec.episodes;
    return Array.isArray(eps) && eps.length > 0;
  });
}

/**
 * Classificação alinhada ao Importador-Acervo (`mediaType: movie|tv`, `tipo`, temporadas com episódios).
 * `temporadas: []` em filme NÃO vira série.
 */
export function resolveCatalogMediaTipo(raw: Record<string, unknown>): MediaTipo {
  const declared = String(
    raw.mediaType ?? raw.media_type ?? raw.tipo ?? raw.type ?? '',
  )
    .trim()
    .toLowerCase();

  if (declared === 'movie' || declared === 'film' || declared === 'filme') return 'movie';
  if (declared === 'tv' || declared === 'series' || declared.includes('serie')) return 'series';

  if (temporadaComEpisodios(raw)) return 'series';

  if (raw.episodio != null || raw.episode != null) return 'series';
  if (raw.temporada != null || raw.season != null) return 'series';

  const seasons = Number(raw.number_of_seasons ?? raw.numberOfSeasons);
  if (Number.isFinite(seasons) && seasons > 0) return 'series';

  const fonte = raw.fonteMediaTipo;
  if (fonte === 'movie' || fonte === 'series') return fonte;

  return 'movie';
}

export function acervoMediaTypeOrigem(raw: Record<string, unknown>): string | undefined {
  const v = String(raw.mediaType ?? raw.media_type ?? '').trim().toLowerCase();
  if (!v) return undefined;
  return v;
}