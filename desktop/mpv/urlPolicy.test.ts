import { describe, expect, it } from 'vitest';
import { validateMpvMediaUrl, validateMpvSubtitleUrl } from './urlPolicy.js';

describe('validateMpvMediaUrl', () => {
  it('aceita HTTPS do Worker', () => {
    const url = validateMpvMediaUrl(
      'https://playtv-media.example.workers.dev/api/drive-media?id=abc',
    );
    expect(url.protocol).toBe('https:');
  });

  it('rejeita file e javascript', () => {
    expect(() => validateMpvMediaUrl('file:///etc/passwd')).toThrow(/scheme/);
    expect(() => validateMpvMediaUrl('javascript:alert(1)')).toThrow();
  });

  it('aceita HTTP local em dev', () => {
    const url = validateMpvMediaUrl('http://localhost:5173/api/drive-media?id=x', {
      allowLocalHttp: true,
    });
    expect(url.hostname).toBe('localhost');
  });
});

describe('validateMpvSubtitleUrl', () => {
  it('rejeita blob e orienta canal de conteúdo', () => {
    expect(() => validateMpvSubtitleUrl('blob:http://localhost/123')).toThrow(/blob/);
  });
});