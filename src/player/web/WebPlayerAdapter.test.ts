import { describe, expect, it, vi } from 'vitest';
import { WebPlayerAdapter } from './WebPlayerAdapter';

function mockVideoJsPlayer() {
  let current = 5;
  let duration = 100;
  let volume = 1;
  let muted = false;
  let paused = true;
  return {
    isDisposed: () => false,
    play: vi.fn(() => {
      paused = false;
      return Promise.resolve();
    }),
    pause: vi.fn(() => {
      paused = true;
    }),
    paused: () => paused,
    currentTime: vi.fn((t?: number) => {
      if (typeof t === 'number') current = t;
      return current;
    }),
    duration: () => duration,
    volume: vi.fn((v?: number) => {
      if (typeof v === 'number') volume = v;
      return volume;
    }),
    muted: vi.fn((m?: boolean) => {
      if (typeof m === 'boolean') muted = m;
      return muted;
    }),
    playbackRate: vi.fn((r?: number) => (typeof r === 'number' ? r : 1)),
    el: () => document.createElement('video'),
  };
}

describe('WebPlayerAdapter', () => {
  it('togglePlay inicia reprodução quando pausado', async () => {
    const raw = mockVideoJsPlayer();
    const adapter = new WebPlayerAdapter(raw as never);
    expect(adapter.isActive()).toBe(true);
    await adapter.togglePlay();
    expect(raw.play).toHaveBeenCalled();
    expect(raw.muted).toHaveBeenCalledWith(false);
  });

  it('seek limita ao intervalo válido', () => {
    const raw = mockVideoJsPlayer();
    const adapter = new WebPlayerAdapter(raw as never);
    adapter.seek(200);
    expect(raw.currentTime).toHaveBeenCalledWith(100);
    adapter.seek(-10);
    expect(raw.currentTime).toHaveBeenCalledWith(0);
  });

  it('setVolume(0) ativa mute', () => {
    const raw = mockVideoJsPlayer();
    const adapter = new WebPlayerAdapter(raw as never);
    adapter.setVolume(0);
    expect(raw.volume).toHaveBeenCalledWith(0);
    expect(raw.muted).toHaveBeenCalledWith(true);
  });

  it('setVolume > 0 desativa mute', () => {
    const raw = mockVideoJsPlayer();
    const adapter = new WebPlayerAdapter(raw as never);
    adapter.setVolume(0.75);
    expect(raw.volume).toHaveBeenCalledWith(0.75);
    expect(raw.muted).toHaveBeenCalledWith(false);
  });

  it('setVolume 50% com player mutado volta a emitir áudio', () => {
    const raw = mockVideoJsPlayer();
    raw.muted(true);
    const adapter = new WebPlayerAdapter(raw as never);
    adapter.setVolume(0.5);
    expect(raw.volume).toHaveBeenCalledWith(0.5);
    expect(raw.muted).toHaveBeenCalledWith(false);
    expect(adapter.isMuted()).toBe(false);
  });

  it('detach desativa o adaptador sem dispose do Video.js', () => {
    const raw = mockVideoJsPlayer();
    const adapter = new WebPlayerAdapter(raw as never);
    adapter.detach();
    expect(adapter.isActive()).toBe(false);
    expect(raw.pause).not.toHaveBeenCalled();
  });
});