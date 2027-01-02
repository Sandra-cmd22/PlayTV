import { describe, expect, it } from 'vitest';
import { validateMpvMediaUrl } from './urlPolicy.js';

/** Testes de política ligados ao rebind/reload (wid é validado manualmente no Mac). */
describe('mpv window / load policy', () => {
  it('permite mesma URL HTTPS após troca de link (validação estável)', () => {
    const a = validateMpvMediaUrl('https://proxy.example/api/drive-media?id=1');
    const b = validateMpvMediaUrl('https://proxy.example/api/drive-media?id=2');
    expect(a.origin).toBe(b.origin);
  });
});