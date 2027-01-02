import { contextBridge, ipcRenderer } from 'electron';

export type MpvBridgeEvent =
  | { type: 'time'; seconds: number }
  | { type: 'duration'; seconds: number }
  | { type: 'pause'; paused: boolean }
  | { type: 'volume'; volume: number; muted: boolean }
  | { type: 'ended' }
  | { type: 'error'; message: string }
  | { type: 'load-error'; message: string };

export type MpvSubtitleApplyPayload =
  | { mode: 'off' }
  | { mode: 'url'; url: string }
  | { mode: 'vtt'; content: string };

const mpvApi = {
  loadMedia: (options: { url: string; startSeconds?: number }) =>
    ipcRenderer.invoke('playtv:mpv-load', options) as Promise<void>,
  play: () => ipcRenderer.invoke('playtv:mpv-play') as Promise<void>,
  pause: () => ipcRenderer.invoke('playtv:mpv-pause') as Promise<void>,
  seek: (seconds: number) => ipcRenderer.invoke('playtv:mpv-seek', seconds) as Promise<void>,
  setVolume: (level0to1: number) =>
    ipcRenderer.invoke('playtv:mpv-volume', level0to1) as Promise<void>,
  setMuted: (muted: boolean) => ipcRenderer.invoke('playtv:mpv-muted', muted) as Promise<void>,
  applySubtitle: (payload: MpvSubtitleApplyPayload) =>
    ipcRenderer.invoke('playtv:mpv-sub-apply', payload) as Promise<void>,
  stop: () => ipcRenderer.invoke('playtv:mpv-stop') as Promise<void>,
  getState: () => ipcRenderer.invoke('playtv:mpv-state') as Promise<unknown>,
  onEvent: (handler: (event: MpvBridgeEvent) => void) => {
    const listener = (_: Electron.IpcRendererEvent, payload: MpvBridgeEvent) => {
      handler(payload);
    };
    ipcRenderer.on('playtv:mpv-event', listener);
    return () => ipcRenderer.removeListener('playtv:mpv-event', listener);
  },
};

contextBridge.exposeInMainWorld('electronAPI', {
  platform: 'electron',
  mpv: mpvApi,
});