import { describe, expect, it } from 'vitest';
import { upstreamRangeForDrive } from './driveRange';

describe('upstreamRangeForDrive', () => {
  it('HEAD usa só o primeiro byte', () => {
    expect(upstreamRangeForDrive('HEAD', null)).toBe('bytes=0-0');
  });

  it('GET sem Range pede no máximo 8 KiB (limite Drive em arquivos grandes)', () => {
    expect(upstreamRangeForDrive('GET', null)).toBe('bytes=0-8191');
  });

  it('bytes=0- vira chunk de 8 KiB', () => {
    expect(upstreamRangeForDrive('GET', 'bytes=0-')).toBe('bytes=0-8191');
  });

  it('preserva range fechado pequeno', () => {
    expect(upstreamRangeForDrive('GET', 'bytes=100-999')).toBe('bytes=100-999');
  });

  it('corta range fechado grande para 8 KiB', () => {
    expect(upstreamRangeForDrive('GET', 'bytes=0-1048575')).toBe('bytes=0-8191');
  });
});