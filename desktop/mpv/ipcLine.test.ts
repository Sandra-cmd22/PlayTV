import { describe, expect, it } from 'vitest';
import { formatMpvCommand, parseMpvIpcLine } from './ipcLine.js';

describe('mpv ipcLine', () => {
  it('parseMpvIpcLine ignora linhas vazias', () => {
    expect(parseMpvIpcLine('')).toBeNull();
    expect(parseMpvIpcLine('   ')).toBeNull();
  });

  it('parseMpvIpcLine lê JSON de evento', () => {
    const msg = parseMpvIpcLine('{"event":"property-change","name":"time-pos","data":12.5}');
    expect(msg).toMatchObject({ event: 'property-change', name: 'time-pos' });
  });

  it('formatMpvCommand serializa comando mpv', () => {
    expect(formatMpvCommand(['set_property', 'pause', true])).toBe(
      '{"command":["set_property","pause",true]}\n',
    );
  });
});