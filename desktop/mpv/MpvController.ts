import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConnection } from 'node:net';
import type { BrowserWindow } from 'electron';
import { MpvIpcClient, MpvIpcDisconnectedError } from './MpvIpcClient.js';
import { isDevPlaybackUrlAllowed, validateMpvMediaUrl, validateMpvSubtitleUrl } from './urlPolicy.js';

export interface MpvLoadOptions {
  url: string;
  startSeconds?: number;
}

export type MpvSubtitleApplyOptions =
  | { mode: 'off' }
  | { mode: 'url'; url: string }
  | { mode: 'vtt'; content: string };

export interface MpvPlayerState {
  currentTime: number;
  duration: number;
  paused: boolean;
  volume: number;
  muted: boolean;
  idle: boolean;
}

export type MpvBridgeEvent =
  | { type: 'time'; seconds: number }
  | { type: 'duration'; seconds: number }
  | { type: 'pause'; paused: boolean }
  | { type: 'volume'; volume: number; muted: boolean }
  | { type: 'ended' }
  | { type: 'error'; message: string }
  | { type: 'load-error'; message: string };

function nativeWindowId(win: BrowserWindow): number {
  const buf = win.getNativeWindowHandle();
  if (process.platform === 'darwin') {
    const wid = buf.readBigUInt64LE(0);
    return Number(wid);
  }
  if (process.platform === 'win32') {
    return buf.readInt32LE(0);
  }
  return buf.readUInt32LE(0);
}

function waitForMpvSocket(path: string, timeoutMs: number): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryConnect = () => {
      const socket = createConnection(path);
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error('mpv_socket_timeout'));
          return;
        }
        setTimeout(tryConnect, 150);
      });
    };
    tryConnect();
  });
}

function resolveMpvBinary(): string {
  const fromEnv = process.env.PLAYTV_MPV_PATH?.trim();
  if (fromEnv) return fromEnv;
  return 'mpv';
}

export class MpvController {
  private proc: ChildProcess | null = null;
  private readonly ipc = new MpvIpcClient();
  private socketPath = '';
  private boundWindowId: number | null = null;
  private procExited = false;
  private tempSubtitlePath: string | null = null;
  private endingIdle = false;
  private readonly state: MpvPlayerState = {
    currentTime: 0,
    duration: 0,
    paused: true,
    volume: 1,
    muted: false,
    idle: true,
  };

  private eventSink: ((ev: MpvBridgeEvent) => void) | null = null;

  setEventSink(sink: ((ev: MpvBridgeEvent) => void) | null): void {
    this.eventSink = sink;
  }

  private emit(ev: MpvBridgeEvent): void {
    this.eventSink?.(ev);
  }

  getState(): MpvPlayerState {
    return { ...this.state };
  }

  private allowLocalHttp(): boolean {
    return isDevPlaybackUrlAllowed();
  }

  private assertProcHealthy(): void {
    if (this.procExited || !this.proc || !this.ipc.isConnected()) {
      throw new MpvIpcDisconnectedError('mpv_not_running');
    }
  }

  async ensureStarted(win: BrowserWindow): Promise<void> {
    if (this.procExited || (this.proc && !this.ipc.isConnected())) {
      await this.shutdownInternal(false);
    }
    if (!this.proc) {
      await this.spawnMpv();
    }
    await this.bindWindow(win);
    if (!this.ipc.isConnected()) {
      throw new MpvIpcDisconnectedError('mpv_ipc_unavailable');
    }
  }

  async bindWindow(win: BrowserWindow): Promise<void> {
    const wid = nativeWindowId(win);
    if (this.boundWindowId === wid && this.ipc.isConnected()) return;
    this.assertProcHealthy();
    await this.ipc.command(['set_property', 'wid', wid]);
    await this.ipc.command(['set_property', 'vo', 'libmpv']);
    this.boundWindowId = wid;
  }

  private async spawnMpv(): Promise<void> {
    this.procExited = false;
    const sockDir = join(tmpdir(), 'playtv-mpv');
    mkdirSync(sockDir, { recursive: true });
    this.socketPath = join(sockDir, `ipc-${randomBytes(6).toString('hex')}.sock`);

    const mpvBin = resolveMpvBinary();
    this.proc = spawn(
      mpvBin,
      [
        '--idle=yes',
        '--no-terminal',
        '--force-window=no',
        '--keep-open=no',
        '--hwdec=auto',
        `--input-ipc-server=${this.socketPath}`,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    this.proc.stderr?.on('data', (chunk) => {
      const text = String(chunk);
      if (text.includes('ERROR') || text.includes('Failed')) {
        this.emit({ type: 'error', message: text.trim() });
      }
    });

    this.proc.on('exit', (code) => {
      this.procExited = true;
      this.proc = null;
      this.boundWindowId = null;
      this.ipc.close();
      if (code && code !== 0) {
        this.emit({ type: 'error', message: `mpv_exit_${code}` });
      }
    });

    await waitForMpvSocket(this.socketPath, 12_000);
    await this.ipc.connect(this.socketPath);

    this.ipc.onEvent((msg) => this.onIpcEvent(msg));
    this.ipc.observeProperty(1, 'time-pos');
    this.ipc.observeProperty(2, 'duration');
    this.ipc.observeProperty(3, 'pause');
    this.ipc.observeProperty(4, 'volume');
    this.ipc.observeProperty(5, 'mute');
    this.ipc.observeProperty(6, 'idle-active');
  }

  private onIpcEvent(msg: { event?: string; name?: string; data?: unknown }): void {
    if (msg.event === 'file-loaded') {
      this.endingIdle = false;
      return;
    }
    if (msg.event !== 'property-change' || !msg.name) return;
    switch (msg.name) {
      case 'time-pos': {
        const seconds = typeof msg.data === 'number' ? msg.data : 0;
        this.state.currentTime = seconds;
        this.emit({ type: 'time', seconds });
        break;
      }
      case 'duration': {
        const seconds = typeof msg.data === 'number' ? msg.data : 0;
        this.state.duration = seconds;
        this.emit({ type: 'duration', seconds });
        break;
      }
      case 'pause': {
        const paused = Boolean(msg.data);
        this.state.paused = paused;
        this.emit({ type: 'pause', paused });
        break;
      }
      case 'volume': {
        const volume = typeof msg.data === 'number' ? msg.data / 100 : 1;
        this.state.volume = volume;
        this.emit({ type: 'volume', volume, muted: this.state.muted });
        break;
      }
      case 'mute': {
        const muted = Boolean(msg.data);
        this.state.muted = muted;
        this.emit({ type: 'volume', volume: this.state.volume, muted });
        break;
      }
      case 'idle-active': {
        const idle = Boolean(msg.data);
        this.state.idle = idle;
        if (idle && !this.endingIdle) {
          this.emit({ type: 'ended' });
        }
        break;
      }
      default:
        break;
    }
  }

  async load(options: MpvLoadOptions): Promise<void> {
    const validated = validateMpvMediaUrl(options.url, {
      allowLocalHttp: this.allowLocalHttp(),
    });
    this.assertProcHealthy();
    this.endingIdle = false;
    try {
      await this.ipc.command(['loadfile', validated.href, 'replace']);
      await this.ipc.onceEvent('file-loaded', 120_000);
      if (options.startSeconds != null && options.startSeconds > 0.5) {
        await this.ipc.command(['seek', options.startSeconds, 'absolute+exact']);
      }
      await this.ipc.command(['set_property', 'pause', false]);
      this.state.paused = false;
      this.state.idle = false;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.emit({ type: 'load-error', message });
      throw e;
    }
  }

  async play(): Promise<void> {
    this.assertProcHealthy();
    await this.ipc.command(['set_property', 'pause', false]);
  }

  async pause(): Promise<void> {
    this.assertProcHealthy();
    await this.ipc.command(['set_property', 'pause', true]);
  }

  async seek(seconds: number): Promise<void> {
    this.assertProcHealthy();
    await this.ipc.command(['seek', seconds, 'absolute+exact']);
  }

  async setVolume(level0to1: number): Promise<void> {
    this.assertProcHealthy();
    const level = Math.min(1, Math.max(0, level0to1));
    await this.ipc.command(['set_property', 'volume', Math.round(level * 100)]);
    await this.ipc.command(['set_property', 'mute', level === 0]);
  }

  async setMuted(muted: boolean): Promise<void> {
    this.assertProcHealthy();
    await this.ipc.command(['set_property', 'mute', muted]);
  }

  private removeTempSubtitle(): void {
    if (this.tempSubtitlePath) {
      try {
        unlinkSync(this.tempSubtitlePath);
      } catch {
        /* ignore */
      }
      this.tempSubtitlePath = null;
    }
  }

  private async clearSubtitleTracks(): Promise<void> {
    this.assertProcHealthy();
    this.removeTempSubtitle();
    try {
      const count = await this.ipc.command(['get_property', 'sub-count']);
      const n = typeof count === 'number' ? count : 0;
      for (let i = n - 1; i >= 0; i--) {
        await this.ipc.command(['sub-remove', i]);
      }
    } catch {
      /* ignore */
    }
    await this.ipc.command(['set_property', 'sub-visibility', false]);
  }

  async applySubtitle(options: MpvSubtitleApplyOptions): Promise<void> {
    this.assertProcHealthy();
    if (options.mode === 'off') {
      await this.clearSubtitleTracks();
      return;
    }
    await this.clearSubtitleTracks();
    let path: string;
    if (options.mode === 'vtt') {
      const dir = join(tmpdir(), 'playtv-mpv');
      mkdirSync(dir, { recursive: true });
      path = join(dir, `sub-${randomBytes(6).toString('hex')}.vtt`);
      writeFileSync(path, options.content, 'utf8');
      this.tempSubtitlePath = path;
    } else {
      const url = validateMpvSubtitleUrl(options.url, {
        allowLocalHttp: this.allowLocalHttp(),
      });
      path = url.href;
    }
    await this.ipc.command(['sub-add', path, 'select']);
    await this.ipc.command(['set_property', 'sub-visibility', true]);
  }

  async stop(): Promise<void> {
    if (!this.ipc.isConnected()) return;
    this.endingIdle = true;
    await this.ipc.command(['stop']);
    this.state.idle = true;
  }

  async shutdown(): Promise<void> {
    await this.shutdownInternal(true);
  }

  private async shutdownInternal(quitMpv: boolean): Promise<void> {
    this.removeTempSubtitle();
    if (quitMpv && this.ipc.isConnected()) {
      try {
        await this.ipc.command(['quit']);
      } catch {
        /* ignore */
      }
    }
    this.ipc.close();
    if (this.proc && !this.procExited) {
      this.proc.kill();
    }
    this.proc = null;
    this.procExited = true;
    this.boundWindowId = null;
  }
}