import { describe, expect, it } from 'vitest';
import {
  assessPlaybackCompatibilitySync,
  classifyPlaybackFailure,
  containerDisplayLabel,
  formatCodecLabel,
  HTML_MEDIA_ERR_DECODE,
  HTML_MEDIA_ERR_NETWORK,
  HTML_MEDIA_ERR_SRC_NOT_SUPPORTED,
  mediaHintsFromStreamProbe,
  parseCodecsFromContentType,
} from './playbackCompatibility';

describe('parseCodecsFromContentType', () => {
  it('extrai codecs de Content-Type', () => {
    const r = parseCodecsFromContentType(
      'video/mp4; codecs="avc1.42E01E, mp4a.40.2"',
    );
    expect(r.videoCodec).toBe('avc1.42E01E');
    expect(r.audioCodec).toBe('mp4a.40.2');
  });
});

describe('classifyPlaybackFailure', () => {
  const mkvAssessment = assessPlaybackCompatibilitySync({
    fileName: 'filme.mkv',
    container: 'mkv',
    contentType: 'video/x-matroska',
  });

  it('rede não é tratada como codec', () => {
    const f = classifyPlaybackFailure({ mediaErrorCode: HTML_MEDIA_ERR_NETWORK });
    expect(f.category).toBe('network');
    expect(f.suggestGoogleFallback).toBe(false);
  });

  it('SRC_NOT_SUPPORTED com MKV sugere fallback com evidência', () => {
    const f = classifyPlaybackFailure({
      mediaErrorCode: HTML_MEDIA_ERR_SRC_NOT_SUPPORTED,
      assessment: {
        ...mkvAssessment,
        containerLikelyPlayable: false,
      },
    });
    expect(f.category).toBe('format_unsupported');
    expect(f.suggestGoogleFallback).toBe(true);
    expect(f.probableCause).toBeTruthy();
  });

  it('DECODE sem evidência não afirma codec', () => {
    const f = classifyPlaybackFailure({ mediaErrorCode: HTML_MEDIA_ERR_DECODE });
    expect(f.category).toBe('decode');
    expect(f.title).toContain('decodificar');
    expect(f.message).toMatch(/não há prova suficiente/i);
  });

  it('DECODE com áudio unsupported classifica como incompatível', () => {
    const f = classifyPlaybackFailure({
      mediaErrorCode: HTML_MEDIA_ERR_DECODE,
      assessment: {
        hints: { container: 'mp4', audioCodec: 'ac-3' },
        containerLikelyPlayable: true,
        videoDecoding: 'supported',
        audioDecoding: 'unsupported',
      },
    });
    expect(f.category).toBe('format_unsupported');
  });
});

describe('mediaHintsFromStreamProbe', () => {
  it('combina nome e content-type', () => {
    const hints = mediaHintsFromStreamProbe({
      fileName: 'a.mp4',
      contentType: 'video/mp4; codecs="avc1.4D401E, ac-3"',
      totalBytes: 100,
      container: 'mp4',
    });
    expect(hints.videoCodec).toBe('avc1.4D401E');
    expect(hints.audioCodec).toBe('ac-3');
    expect(containerDisplayLabel(hints)).toBe('MP4');
    expect(formatCodecLabel(hints.audioCodec)).toMatch(/AC-3/);
  });
});