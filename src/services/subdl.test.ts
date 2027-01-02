import { describe, expect, it } from 'vitest';
import { subdlDownloadPathForProxy } from './subdl';

describe('subdlDownloadPathForProxy', () => {
  it('remove api_key da URL relativa da API', () => {
    const raw =
      '/subtitle/SDezcBwgBH/LW4U79CR6F?api_key=subdl_secret';
    expect(subdlDownloadPathForProxy(raw)).toBe('/subtitle/SDezcBwgBH/LW4U79CR6F');
  });

  it('aceita URL absoluta do dl.subdl.com', () => {
    expect(
      subdlDownloadPathForProxy(
        'https://dl.subdl.com/subtitle/abc/def?api_key=x',
      ),
    ).toBe('/subtitle/abc/def');
  });
});