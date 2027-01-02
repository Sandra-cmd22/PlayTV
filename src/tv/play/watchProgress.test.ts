import { describe, expect, it } from 'vitest';
import type { AnyTitulo, Filme, Serie, VideoLink } from '../../types/catalog';
import {
  availableWatchProgress,
  finishWatchProgress,
  getWatchProgress,
  recordWatchOpening,
  resumePosition,
  saveWatchProgress,
  type WatchProgress,
} from './watchProgress';

const video: VideoLink = { id: 'direct', url: 'https://example.com/video.mp4', hosting: 'other' };
const embed: VideoLink = { id: 'embed', url: 'https://example.com/embed', hosting: 'other' };
const movie: Filme = {
  id: 'movie', tipo: 'movie', titulo: 'Filme', favorito: false, generos: [],
  links: [video], criadoEm: '', atualizadoEm: '',
};
const ep = { temporada: 2, episodio: 3 };
const series: Serie = {
  ...movie, id: 'series', tipo: 'series', links: [],
  temporadas: [{ numero: 2, episodios: [{ numero: 3, links: [embed, video] }] }],
};
const saved: WatchProgress = {
  titleId: movie.id, linkId: video.id, episode: null, seconds: 42, duration: 120,
};

describe('Continuar assistindo', () => {
  it('retoma saídas rápidas e ignora o instante inicial, o fim e durações desconhecidas', () => {
    expect(resumePosition(42, 120)).toBe(42);
    expect(resumePosition(3, 120)).toBe(3);
    expect(resumePosition(0, 120)).toBeNull();
    expect(resumePosition(118, 120)).toBeNull();
    expect(resumePosition(42, Infinity)).toBeNull();
  });

  it('resolve o episódio exato, prefere uma fonte com retomada e ignora títulos fora do catálogo', () => {
    const catalog = new Map<string, AnyTitulo>([[series.id, series], [movie.id, movie]]);
    const entries = availableWatchProgress([
      { ...saved, titleId: series.id, episode: ep, linkId: embed.id },
      { ...saved, titleId: series.id, episode: { ...ep, episodio: 4 } },
      { ...saved, titleId: 'unavailable' },
      saved,
    ], catalog);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ episode: ep, link: video, seconds: 42 });
    expect(entries[1]).toMatchObject({ item: movie, link: { url: video.url } });
  });

  it('mostra a última abertura sem esperar por progresso e preserva a posição do mesmo episódio', () => {
    saveWatchProgress({ ...saved, titleId: series.id, episode: ep, seconds: 3 });
    recordWatchOpening(movie.id, video.id, null);
    expect(getWatchProgress()[0]).toEqual({ ...saved, seconds: 0, duration: 0 });
    recordWatchOpening(series.id, video.id, ep);
    expect(getWatchProgress()[0]).toMatchObject({ titleId: series.id, seconds: 3 });
    const otherEpisode = { ...ep, episodio: 4 };
    recordWatchOpening(series.id, video.id, otherEpisode);
    expect(getWatchProgress()[0]).toMatchObject({ episode: otherEpisode, seconds: 0, duration: 0 });
    finishWatchProgress(series.id, otherEpisode);
    finishWatchProgress(movie.id, null);
  });

  it('reabre o player externo selecionado sem inventar um tempo assistido', () => {
    const catalog = new Map<string, AnyTitulo>([[series.id, series]]);
    recordWatchOpening(series.id, embed.id, ep);
    const entries = availableWatchProgress(getWatchProgress(), catalog);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ link: embed, episode: ep, seconds: 0, duration: 0 });
    finishWatchProgress(series.id, ep);
  });

  it('mostra só o progresso mais recente por título e remove o episódio ao terminar', () => {
    saveWatchProgress(saved);
    saveWatchProgress({ ...saved, titleId: series.id, episode: ep });
    saveWatchProgress({ ...saved, titleId: series.id, episode: ep, seconds: 64 });
    expect(getWatchProgress().map(({ titleId, seconds }) => [titleId, seconds])).toEqual([
      [series.id, 64], [movie.id, 42],
    ]);
    finishWatchProgress(series.id, { ...ep, episodio: 4 });
    expect(getWatchProgress()).toHaveLength(2);
    finishWatchProgress(series.id, ep);
    expect(getWatchProgress()).toEqual([saved]);
    finishWatchProgress(movie.id, null);
  });
});
