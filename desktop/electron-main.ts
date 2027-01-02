import { app, BrowserWindow, ipcMain } from 'electron';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MpvBridgeEvent, MpvSubtitleApplyOptions } from './mpv/MpvController.js';
import { MpvController } from './mpv/MpvController.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const mpv = new MpvController();
let mainWindow: BrowserWindow | null = null;

function sendMpvEvent(payload: MpvBridgeEvent): void {
  mainWindow?.webContents.send('playtv:mpv-event', payload);
}

async function attachMpvToWindow(win: BrowserWindow): Promise<void> {
  mpv.setEventSink(sendMpvEvent);
  await mpv.ensureStarted(win);
}

async function ensureWindow(): Promise<BrowserWindow> {
  if (mainWindow && !mainWindow.isDestroyed()) {
    await attachMpvToWindow(mainWindow);
    return mainWindow;
  }
  const preloadPath = join(__dirname, 'preload.js');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    backgroundColor: '#000000',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  const devUrl = process.env.PLAYTV_ELECTRON_DEV_URL?.trim() || 'http://localhost:5173';
  mainWindow.webContents.on('did-fail-load', (_ev, code, desc, url) => {
    console.error('[playtv-electron] did-fail-load', { code, desc, url });
  });
  if (process.env.PLAYTV_ELECTRON_DEV) {
    await mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    const indexHtml = join(__dirname, '../dist/index.html');
    await mainWindow.loadFile(indexHtml);
  }
  await attachMpvToWindow(mainWindow);
  return mainWindow;
}

function isSubtitlePayload(value: unknown): value is MpvSubtitleApplyOptions {
  if (!value || typeof value !== 'object') return false;
  const mode = (value as { mode?: string }).mode;
  if (mode === 'off') return true;
  if (mode === 'url') return typeof (value as { url?: string }).url === 'string';
  if (mode === 'vtt') {
    const content = (value as { content?: string }).content;
    return typeof content === 'string' && content.length <= 2_000_000;
  }
  return false;
}

function registerIpc(): void {
  ipcMain.handle('playtv:mpv-load', async (_evt, payload: { url: string; startSeconds?: number }) => {
    if (!payload || typeof payload.url !== 'string') {
      throw new Error('mpv_invalid_payload');
    }
    const win = await ensureWindow();
    await mpv.ensureStarted(win);
    mpv.setEventSink(sendMpvEvent);
    await mpv.load(payload);
  });

  ipcMain.handle('playtv:mpv-play', async () => {
    await mpv.play();
  });

  ipcMain.handle('playtv:mpv-pause', async () => {
    await mpv.pause();
  });

  ipcMain.handle('playtv:mpv-seek', async (_evt, seconds: number) => {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) {
      throw new Error('mpv_invalid_seek');
    }
    await mpv.seek(seconds);
  });

  ipcMain.handle('playtv:mpv-volume', async (_evt, level0to1: number) => {
    if (typeof level0to1 !== 'number' || !Number.isFinite(level0to1)) {
      throw new Error('mpv_invalid_volume');
    }
    await mpv.setVolume(level0to1);
  });

  ipcMain.handle('playtv:mpv-muted', async (_evt, muted: boolean) => {
    if (typeof muted !== 'boolean') throw new Error('mpv_invalid_muted');
    await mpv.setMuted(muted);
  });

  ipcMain.handle('playtv:mpv-sub-apply', async (_evt, payload: unknown) => {
    if (!isSubtitlePayload(payload)) throw new Error('mpv_invalid_subtitle_payload');
    await mpv.applySubtitle(payload);
  });

  ipcMain.handle('playtv:mpv-stop', async () => {
    await mpv.stop();
  });

  ipcMain.handle('playtv:mpv-state', async () => mpv.getState());
}

let shuttingDown = false;

app.whenReady().then(async () => {
  registerIpc();
  await ensureWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', async () => {
  await ensureWindow();
});

app.on('before-quit', () => {
  if (shuttingDown) return;
  shuttingDown = true;
  void mpv.shutdown();
});