import { describe, expect, it } from 'vitest';
import { applyPlayTvSubtitlesToVideo } from './applyPlayTvSubtitles';

describe('applyPlayTvSubtitlesToVideo', () => {
  it('ativa uma faixa e oculta as outras', () => {
    const track0 = { mode: 'hidden' as TextTrackMode };
    const track1 = { mode: 'hidden' as TextTrackMode };
    const video = {
      textTracks: {
        length: 2,
        0: track0,
        1: track1,
      },
    } as unknown as HTMLVideoElement;

    applyPlayTvSubtitlesToVideo(
      video,
      [
        { id: 'a', label: 'PT', lang: 'pt', vttUrl: '/a.vtt' },
        { id: 'b', label: 'EN', lang: 'en', vttUrl: '/b.vtt' },
      ],
      'b',
      '__off__',
    );

    expect(track0.mode).toBe('hidden');
    expect(track1.mode).toBe('showing');
  });
});