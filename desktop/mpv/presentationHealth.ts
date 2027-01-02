import type { MpvIpcClient } from './MpvIpcClient.js';

export interface PresentationHealthSnapshot {
  videoWidth: number;
  videoHeight: number;
  duration: number;
  timePos: number;
  mute: boolean;
  aoActive: boolean;
  videoCodec: string;
  audioCodec: string;
}

export interface PresentationHealthVerdict {
  videoOk: boolean;
  audioOk: boolean;
  suspicious: boolean;
  reasons: string[];
  snapshot: PresentationHealthSnapshot;
}

async function numProp(ipc: MpvIpcClient, name: string): Promise<number> {
  try {
    const v = await ipc.command(['get_property', name]);
    return typeof v === 'number' && Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

async function strProp(ipc: MpvIpcClient, name: string): Promise<string> {
  try {
    const v = await ipc.command(['get_property', name]);
    return typeof v === 'string' ? v : '';
  } catch {
    return '';
  }
}

async function boolProp(ipc: MpvIpcClient, name: string): Promise<boolean> {
  try {
    const v = await ipc.command(['get_property', name]);
    return Boolean(v);
  } catch {
    return false;
  }
}

export async function snapshotPresentationHealth(ipc: MpvIpcClient): Promise<PresentationHealthSnapshot> {
  const [videoWidth, videoHeight, duration, timePos] = await Promise.all([
    numProp(ipc, 'video-params/w'),
    numProp(ipc, 'video-params/h'),
    numProp(ipc, 'duration'),
    numProp(ipc, 'time-pos'),
  ]);
  const mute = await boolProp(ipc, 'mute');
  const aoActive = await boolProp(ipc, 'ao-active');
  const videoCodec = await strProp(ipc, 'video-codec');
  const audioCodec = await strProp(ipc, 'audio-codec');
  return {
    videoWidth,
    videoHeight,
    duration,
    timePos,
    mute,
    aoActive,
    videoCodec,
    audioCodec,
  };
}

export function assessPresentationHealth(s: PresentationHealthSnapshot): PresentationHealthVerdict {
  const reasons: string[] = [];
  const videoOk = s.videoWidth > 0 && s.videoHeight > 0;
  const audioOk = !s.mute && (s.aoActive || Boolean(s.audioCodec));
  if (!videoOk) reasons.push('video_params_zero');
  if (s.mute) reasons.push('muted');
  if (!s.aoActive && !s.audioCodec) reasons.push('ao_inactive');
  const suspicious =
    s.duration > 1 && s.timePos > 1.5 && !videoOk;
  if (suspicious) reasons.push('time_advances_without_video');
  return { videoOk, audioOk, suspicious, reasons, snapshot: s };
}