import { afterEach, describe, expect, it } from 'vitest';
import { assessPresentationHealth, type PresentationHealthSnapshot } from './presentationHealth.js';
import { mpvSpawnHwdecArg, resolveMpvHwdecPolicy } from './mpvHwdecPolicy.js';

describe('mpvHwdecPolicy', () => {
  const prev = process.env.PLAYTV_MPV_HWDEC;

  afterEach(() => {
    if (prev === undefined) delete process.env.PLAYTV_MPV_HWDEC;
    else process.env.PLAYTV_MPV_HWDEC = prev;
  });

  it('defaults to auto-fallback', () => {
    delete process.env.PLAYTV_MPV_HWDEC;
    expect(resolveMpvHwdecPolicy()).toBe('auto-fallback');
  });

  it('honours PLAYTV_MPV_HWDEC=no', () => {
    process.env.PLAYTV_MPV_HWDEC = 'no';
    expect(resolveMpvHwdecPolicy()).toBe('no');
    expect(mpvSpawnHwdecArg('no')).toBe('--hwdec=no');
  });
});

describe('assessPresentationHealth', () => {
  const base: PresentationHealthSnapshot = {
    videoWidth: 1920,
    videoHeight: 804,
    duration: 7200,
    timePos: 3,
    mute: false,
    aoActive: true,
    videoCodec: 'h264',
    audioCodec: 'ac3',
  };

  it('flags suspicious when time moves but no video size', () => {
    const v = assessPresentationHealth({
      ...base,
      videoWidth: 0,
      videoHeight: 0,
      timePos: 4,
    });
    expect(v.suspicious).toBe(true);
    expect(v.reasons).toContain('time_advances_without_video');
  });

  it('ok when video and audio present', () => {
    const v = assessPresentationHealth(base);
    expect(v.videoOk).toBe(true);
    expect(v.suspicious).toBe(false);
  });
});