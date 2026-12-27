import { describe, expect, it } from 'vitest';
import { findIncomingDriveConflicts, isAuthorizedSharedDriveFile } from './validate';
import type { ValidateItem } from './validate';

const DRIVE = (id: string) => `https://drive.google.com/file/d/${id}/view`;

function movie(
  id: string,
  titulo: string,
  fileId: string,
  tmdbId?: number,
): ValidateItem {
  return {
    id,
    titulo,
    tipo: 'movie',
    tmdbId: tmdbId ?? null,
    links: [{ url: DRIVE(fileId), label: 'Assistir' }],
  };
}

describe('findIncomingDriveConflicts', () => {
  it('não reporta conflito quando o fileId é novo', () => {
    const acervo = [movie('a', 'Filme A', 'file-aaa')];
    const incoming = [movie('b', 'Filme B', 'file-bbb')];
    expect(findIncomingDriveConflicts(acervo, incoming)).toEqual([]);
  });

  it('não reporta conflito ao atualizar o mesmo registro (mesmo tituloId)', () => {
    const acervo = [movie('ext-1', 'Meu Filme', 'shared-file')];
    const incoming = [movie('ext-1', 'Meu Filme (edição)', 'shared-file')];
    expect(findIncomingDriveConflicts(acervo, incoming)).toEqual([]);
  });

  it('bloqueia fileId reutilizado em filme diferente', () => {
    const acervo = [movie('local-a', 'Interestelar', 'conflict-id')];
    const incoming = [movie('ext-b', 'Avatar', 'conflict-id')];
    const conflicts = findIncomingDriveConflicts(acervo, incoming);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      fileId: 'conflict-id',
      existingTituloId: 'local-a',
      existingTitulo: 'Interestelar',
      incomingTituloId: 'ext-b',
      incomingTitulo: 'Avatar',
    });
  });

  it('permite duplicata intencional com mesmo tmdbId', () => {
    const acervo = [movie('a', 'The Omen', 'dup-id', 806)];
    const incoming = [movie('b', 'A Profecia', 'dup-id', 806)];
    expect(findIncomingDriveConflicts(acervo, incoming)).toEqual([]);
    expect(
      isAuthorizedSharedDriveFile(
        { fileId: 'dup-id', tituloId: 'a', titulo: 'The Omen', context: 'titulo' },
        { fileId: 'dup-id', tituloId: 'b', titulo: 'A Profecia', context: 'titulo' },
        acervo[0],
        incoming[0],
      ),
    ).toBe(true);
  });
});