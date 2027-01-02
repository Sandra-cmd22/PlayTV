import { describe, expect, it } from 'vitest';
import {
  emptyStreamTechDisplay,
  formatLabelFromContentType,
  formatMediaSizeLabel,
  formatResolutionLabel,
  formatVideoQualityLabel,
  streamTechDetailLine,
  totalBytesFromResponseHeaders,
} from './streamTechIndicator';

describe('totalBytesFromResponseHeaders', () => {
  it('usa o total após a barra em Content-Range (206)', () => {
    expect(
      totalBytesFromResponseHeaders('bytes 0-0/3225810652', '1'),
    ).toBe(3225810652);
  });

  it('ignora Content-Length quando há Content-Range', () => {
    expect(
      totalBytesFromResponseHeaders('bytes 0-1048575/5000000', '1048576'),
    ).toBe(5000000);
  });

  it('usa Content-Length sem range', () => {
    expect(totalBytesFromResponseHeaders(null, '1234567')).toBe(1234567);
  });
});

describe('formatLabelFromContentType', () => {
  it('prioriza extensão do arquivo', () => {
    expect(formatLabelFromContentType('video/mp4', 'filme.mkv')).toBe('MKV');
  });

  it('mapeia video/mp4', () => {
    expect(formatLabelFromContentType('video/mp4', undefined)).toBe('MP4');
  });
});

describe('streamTechDetailLine', () => {
  it('preenche Não informado para campos ausentes', () => {
    const line = streamTechDetailLine(emptyStreamTechDisplay('original'));
    expect(line).toBe('Não informado · Não informado · Não informado');
  });

  it('formata resolução e tamanho', () => {
    const line = streamTechDetailLine({
      mode: 'original',
      width: 1920,
      height: 1080,
      formatLabel: 'MP4',
      totalBytes: 3225810652,
      videoCodecLabel: null,
      audioCodecLabel: null,
    });
    expect(line).toContain('1920×1080');
    expect(line).toContain('MP4');
    expect(line).toContain('GB');
  });
});

describe('formatMediaSizeLabel', () => {
  it('retorna Não informado para null', () => {
    expect(formatMediaSizeLabel(null)).toBe('Não informado');
  });
});

describe('formatResolutionLabel', () => {
  it('retorna Não informado sem dimensões', () => {
    expect(formatResolutionLabel(0, 1080)).toBe('Não informado');
  });
});

describe('formatVideoQualityLabel', () => {
  it('mapeia alturas comuns', () => {
    expect(formatVideoQualityLabel(1080, 1920)).toBe('1080p');
    expect(formatVideoQualityLabel(720, 1280)).toBe('720p');
    expect(formatVideoQualityLabel(2160, 3840)).toBe('4K');
  });
});