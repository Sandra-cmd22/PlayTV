import { describe, expect, it } from 'vitest';
import { createVideoLink } from '../lib/hosting';
import type { CatalogoCompleto, Filme } from '../types/catalog';
import { ExternalCatalogDriveConflictError, applyExternalCatalogMerge } from './mergeExternalCatalog';
import type { SyncRegistry } from './syncRegistry';
import { emptyRegistry } from './syncRegistry';

const TS = '2024-01-01T00:00:00.000Z';

function filme(
  id: string,
  titulo: string,
  fileId: string,
  extra?: Partial<Filme>,
): Filme {
  return {
    id,
    tipo: 'movie',
    titulo,
    generos: [],
    links: [createVideoLink(`https://drive.google.com/file/d/${fileId}/view`, 'Assistir')],
    favorito: false,
    criadoEm: TS,
    atualizadoEm: TS,
    ...extra,
  };
}

function catalog(filmes: Filme[]): CatalogoCompleto {
  return {
    meta: { version: 1, atualizadoEm: TS },
    generos: [],
    filmes,
    series: [],
  };
}

function externalJson(filmes: Record<string, unknown>[]): string {
  return JSON.stringify(filmes);
}

describe('applyExternalCatalogMerge — proteção Drive', () => {
  it('conclui merge sem conflitos', () => {
    const base = catalog([filme('local-1', 'Filme Base', 'only-base')]);
    const json = externalJson([
      {
        id: 'novo-ext',
        titulo: 'Novo Filme',
        tipo: 'movie',
        links: [{ url: 'https://drive.google.com/file/d/novo-file/view' }],
      },
    ]);
    let saved: SyncRegistry | null = null;
    const result = applyExternalCatalogMerge(base, json, {
      loadRegistry: () => emptyRegistry(),
      saveRegistry: (r) => {
        saved = r;
      },
    });
    expect(result.catalog.filmes).toHaveLength(2);
    expect(saved).not.toBeNull();
  });

  it('interrompe com lista detalhada quando há conflito entre filmes', () => {
    const base = catalog([filme('local-a', 'Título A', 'clash-file')]);
    const json = externalJson([
      {
        id: 'ext-b',
        titulo: 'Título B',
        tipo: 'movie',
        links: [{ url: 'https://drive.google.com/file/d/clash-file/view' }],
      },
    ]);
    let saveCalls = 0;
    let err: ExternalCatalogDriveConflictError | undefined;
    try {
      applyExternalCatalogMerge(base, json, {
        loadRegistry: () => emptyRegistry(),
        saveRegistry: () => {
          saveCalls += 1;
        },
      });
    } catch (e) {
      err = e as ExternalCatalogDriveConflictError;
    }
    expect(err).toBeInstanceOf(ExternalCatalogDriveConflictError);
    expect(err!.conflicts[0]).toMatchObject({
      fileId: 'clash-file',
      existingTitulo: 'Título A',
      incomingTitulo: 'Título B',
      existingTituloId: 'local-a',
      incomingTituloId: 'ext-b',
    });
    expect(saveCalls).toBe(0);
  });

  it('aceita mesma fonteExternaId (atualização) reutilizando fileId', () => {
    const base = catalog([
      filme('local-stable', 'Obra', 'reuse-id', { fonteExternaId: 'fonte-99' }),
    ]);
    const json = externalJson([
      {
        id: 'fonte-99',
        titulo: 'Obra — revisão',
        tipo: 'movie',
        links: [{ url: 'https://drive.google.com/file/d/reuse-id/view' }],
      },
    ]);
    const before = structuredClone(base);
    const { catalog: merged } = applyExternalCatalogMerge(base, json, {
      loadRegistry: () => emptyRegistry(),
      saveRegistry: () => {},
    });
    expect(merged.filmes).toHaveLength(1);
    expect(merged.filmes[0].id).toBe('local-stable');
    expect(before.filmes[0].links[0].url).toBe(merged.filmes[0].links[0].url);
  });

  it('não altera catálogo base após falha', () => {
    const base = catalog([filme('a', 'Filme A', 'x')]);
    const snap = structuredClone(base);
    const json = externalJson([
      {
        id: 'b',
        titulo: 'Filme B',
        tipo: 'movie',
        links: [{ url: 'https://drive.google.com/file/d/x/view' }],
      },
    ]);
    try {
      applyExternalCatalogMerge(base, json, {
        loadRegistry: () => emptyRegistry(),
        saveRegistry: () => {},
      });
    } catch {
      /* esperado */
    }
    expect(base).toEqual(snap);
  });
});