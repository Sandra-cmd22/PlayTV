import { describe, expect, it, vi } from 'vitest';
import type { PlayTvDesktopMpvApi } from '../../platform/playTvDesktopApi';
import { DesktopMpvPlayerAdapter } from './DesktopMpvPlayerAdapter';

function mockMpvApi(): PlayTvDesktopMpvApi {
  let paused = true;
  let volume = 0;
  let muted = true;
  return {
    loadMedia: vi.fn(() => Promise.resolve()),
    play: vi.fn(async () => {
      paused = false;
    }),
    pause: vi.fn(async () => {
      paused = true;
    }),
    seek: vi.fn(() => Promise.resolve()),
    setVolume: vi.fn(async (level: number) => {
      volume = level;
      muted = level === 0;
    }),
    setMuted: vi.fn(async (m: boolean) => {
      muted = m;
    }),
    applySubtitle: vi.fn(() => Promise.resolve()),
    stop: vi.fn(() => Promise.resolve()),
    getState: vi.fn(async () => ({
      currentTime: 12,
      duration: 120,
      paused,
      volume,
      muted,
      idle: false,
    })),
    onEvent: vi.fn(() => () => undefined),
  };
}

describe('DesktopMpvPlayerAdapter', () => {
  it('ingestEvent atualiza snapshot para seek relativo', () => {
    const adapter = new DesktopMpvPlayerAdapter(mockMpvApi());
    adapter.ingestEvent({ type: 'time', seconds: 33 });
    adapter.ingestEvent({ type: 'duration', seconds: 100 });
    expect(adapter.getCurrentTime()).toBe(33);
    expect(adapter.getDuration()).toBe(100);
  });

  it('togglePlay desmuta quando volume era zero', async () => {
    const api = mockMpvApi();
    await api.setVolume(0);
    const adapter = new DesktopMpvPlayerAdapter(api);
    await adapter.togglePlay();
    expect(api.setVolume).toHaveBeenCalledWith(1);
    expect(api.setMuted).toHaveBeenCalledWith(false);
    expect(api.play).toHaveBeenCalled();
  });
});