import { describe, expect, it } from 'vitest';
import {
  attachPlayTvPlayerFromVideoJs,
  isPlayerBackendImplemented,
  resolvePlayerBackend,
} from './PlayerFactory';
import { WebPlayerAdapter } from './web/WebPlayerAdapter';

function mockVideoJsPlayer(overrides: Partial<Record<string, unknown>> = {}) {
  let disposed = false;
  let current = 10;
  let duration = 120;
  let volume = 0.8;
  let muted = false;
  let paused = false;
  return {
    isDisposed: () => disposed,
    play: () => {
      paused = false;
      return Promise.resolve();
    },
    pause: () => {
      paused = true;
    },
    paused: () => paused,
    currentTime: (t?: number) => {
      if (typeof t === 'number') current = t;
      return current;
    },
    duration: () => duration,
    volume: (v?: number) => {
      if (typeof v === 'number') volume = v;
      return volume;
    },
    muted: (m?: boolean) => {
      if (typeof m === 'boolean') muted = m;
      return muted;
    },
    playbackRate: () => 1,
    el: () => document.createElement('video'),
    ...overrides,
    __dispose: () => {
      disposed = true;
    },
  };
}

describe('resolvePlayerBackend', () => {
  it('escolhe web-videojs para Drive na web', () => {
    expect(
      resolvePlayerBackend({ platform: 'web', useVideoJsDrive: true }),
    ).toBe('web-videojs');
  });

  it('escolhe web-html5 para vídeo nativo', () => {
    expect(
      resolvePlayerBackend({
        platform: 'web',
        useVideoJsDrive: false,
        useNativeHtmlVideo: true,
      }),
    ).toBe('web-html5');
  });

  it('mapeia plataformas futuras sem criar player', () => {
    expect(
      resolvePlayerBackend({ platform: 'electron', useVideoJsDrive: false }),
    ).toBe('desktop-mpv');
    expect(
      resolvePlayerBackend({
        platform: 'capacitor-android',
        useVideoJsDrive: false,
      }),
    ).toBe('android-media3');
  });
});

describe('isPlayerBackendImplemented', () => {
  it('só considera web-videojs pronto na Fase 2', () => {
    expect(isPlayerBackendImplemented('web-videojs')).toBe(true);
    expect(isPlayerBackendImplemented('web-html5')).toBe(false);
    expect(isPlayerBackendImplemented('desktop-mpv')).toBe(false);
    expect(isPlayerBackendImplemented(null)).toBe(false);
  });
});

describe('attachPlayTvPlayerFromVideoJs', () => {
  it('cria WebPlayerAdapter e solta o anterior', () => {
    const p1 = mockVideoJsPlayer();
    const first = attachPlayTvPlayerFromVideoJs(p1 as never);
    expect(first?.backend).toBe('web-videojs');
    expect(first?.player).toBeInstanceOf(WebPlayerAdapter);

    const p2 = mockVideoJsPlayer({ currentTime: () => 42 });
    const second = attachPlayTvPlayerFromVideoJs(p2 as never, first?.player ?? null);
    expect(second?.player).not.toBe(first?.player);
    expect(first?.player?.isActive()).toBe(false);
  });

  it('retorna null se o player já foi disposed', () => {
    const p = mockVideoJsPlayer();
    p.__dispose();
    expect(attachPlayTvPlayerFromVideoJs(p as never)).toBeNull();
  });
});