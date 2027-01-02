import { describe, expect, it } from 'vitest';
import type { Filme, Serie } from '../types/catalog';
import { classifyTmdbPayload, topicTagsForTitle } from './tmdbHomeTopics';

describe('coleções por metadados do TMDB', () => {
  it('identifica assinaturas no Brasil sem misturar aluguel, loja ou canais adicionais', () => {
    const { tags } = classifyTmdbPayload({
      'watch/providers': {
        results: { BR: { flatrate: [
          { provider_id: 119, provider_name: 'Amazon Prime Video' },
          { provider_name: 'Paramount Plus Amazon Channel' },
          { provider_name: 'Apple TV Store' },
          { provider_name: 'Amazon Video' },
        ] } },
      },
    });
    expect(tags).toEqual(['prime-video']);
    expect(classifyTmdbPayload({
      'watch/providers': { results: { BR: { flatrate: [{ provider_name: 'Amazon Video' }] } } },
    }).tags).toEqual([]);
  });

  it('classifica filmes por estúdio e séries por rede, sem misturar DC e Marvel', () => {
    expect(classifyTmdbPayload({ production_companies: [{ id: 420 }] }).tags).toEqual(['marvel']);
    expect(classifyTmdbPayload({ production_companies: [{ id: 9993 }] }).tags).toEqual(['dc']);
    expect(classifyTmdbPayload({
      networks: [{ id: 4330 }, { id: 2552 }, { id: 49 }, { id: 1024 }],
    }).tags).toEqual(expect.arrayContaining([
      'paramount-orig', 'apple-orig', 'max-orig', 'prime-orig',
    ]));
    expect(classifyTmdbPayload({ production_companies: [{ name: 'Paramount Pictures' }] }).tags).not.toContain('paramount');
  });

  it('prefere metadados confirmados a coincidências no nome', () => {
    const title: Filme = {
      id: 'film', tipo: 'movie', tmdbId: 123, titulo: 'Vision', generos: [],
      favorito: false, links: [], criadoEm: '', atualizadoEm: '',
    };
    expect(topicTagsForTitle(title, 'movie', {})).toContain('marvel');
    expect(topicTagsForTitle(title, 'movie', {
      'movie:123': { t: Date.now(), tags: ['prime-video'] },
    })).toEqual(['prime-video']);
  });

  it('mantém O Corpo na Netflix quando o TMDB ainda não informou a plataforma', () => {
    const title: Serie = {
      id: 'o-corpo', tipo: 'series', tmdbId: 291507, titulo: 'O Corpo', tituloOriginal: 'The Body',
      generos: [], temporadas: [], favorito: false, links: [], criadoEm: '', atualizadoEm: '',
    };
    expect(topicTagsForTitle(title, 'series', {})).toEqual(['netflix', 'netflix-orig']);
    expect(topicTagsForTitle(title, 'series', {
      'series:291507': { t: Date.now(), tags: [] },
    })).toEqual(['netflix', 'netflix-orig']);
    expect(topicTagsForTitle({ ...title, tmdbId: 1 }, 'series', {})).not.toContain('netflix');
  });
});
