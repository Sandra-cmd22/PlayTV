import { describe, expect, it } from 'vitest';
import type { AnyTitulo, Filme, Serie, VideoLink } from '../../types/catalog';
import {
  availableWatchProgress,
  finishWatchProgress,
  getWatchProgress,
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
  it('retoma uma posição válida e ignora o início, o fim e durações desconhecidas', () => {
    expect(resumePosition(42, 120)).toBe(42);
    expect(resumePosition(3, 120)).toBeNull();
    expect(resumePosition(118, 120)).toBeNull();
    expect(resumePosition(42, Infinity)).toBeNull();
  });

  it('resolve o episódio exato e ignora embeds ou títulos que saíram do catálogo', () => {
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
