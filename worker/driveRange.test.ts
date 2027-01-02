import { describe, expect, it } from 'vitest';
import { upstreamRangeForDrive } from './driveRange';

describe('upstreamRangeForDrive', () => {
  it('HEAD usa só o primeiro byte', () => {
    expect(upstreamRangeForDrive('HEAD', null)).toBe('bytes=0-0');
  });

  it('GET sem Range pede o primeiro MiB', () => {
    expect(upstreamRangeForDrive('GET', null)).toBe('bytes=0-1048575');
  });

  it('bytes=0- vira chunk limitado', () => {
    expect(upstreamRangeForDrive('GET', 'bytes=0-')).toBe('bytes=0-8388607');
  });

  it('preserva range fechado', () => {
    expect(upstreamRangeForDrive('GET', 'bytes=100-999')).toBe('bytes=100-999');
  });
});