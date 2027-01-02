import { describe, expect, it } from 'vitest';
import { detectPlayTvPlatform } from './detect';

describe('detectPlayTvPlatform', () => {
  it('retorna web no ambiente Vitest/jsdom', () => {
    const info = detectPlayTvPlatform();
    expect(info.platform).toBe('web');
    expect(info.isElectron).toBe(false);
    expect(info.isCapacitorAndroid).toBe(false);
  });
});