import { describe, expect, it } from 'vitest';
import { resolveMpvSubtitlePayload } from './mpvSubtitlePayload';

describe('resolveMpvSubtitlePayload', () => {
  it('retorna off quando legenda desligada', async () => {
    const payload = await resolveMpvSubtitlePayload('__off__', '__off__', []);
    expect(payload).toEqual({ mode: 'off' });
  });

  it('retorna url para VTT http', async () => {
    const payload = await resolveMpvSubtitlePayload(
      'pt',
      '__off__',
      [{ id: 'pt', label: 'PT', lang: 'pt', vttUrl: 'https://cdn.example/a.vtt' }],
    );
    expect(payload).toEqual({ mode: 'url', url: 'https://cdn.example/a.vtt' });
  });
});