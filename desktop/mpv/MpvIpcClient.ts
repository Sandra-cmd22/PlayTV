import { EventEmitter } from 'node:events';
import { createConnection, type Socket } from 'node:net';
import { formatMpvCommand, parseMpvIpcLine } from './ipcLine.js';

export type MpvIpcEvent =
  | { event: 'property-change'; name: string; data: unknown }
  | { event: 'file-loaded'; [key: string]: unknown }
  | { event: string; [key: string]: unknown };

export class MpvIpcDisconnectedError extends Error {
  constructor(message = 'mpv_ipc_disconnected') {
    super(message);
    this.name = 'MpvIpcDisconnectedError';
  }
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class MpvIpcClient {
  private socket: Socket | null = null;
  private buffer = '';
  private readonly listeners = new Set<(msg: MpvIpcEvent) => void>();
  private readonly emitter = new EventEmitter();
  private nextRequestId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private disconnected = false;

  connect(socketPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.disconnected = false;
      const socket = createConnection(socketPath, () => {
        this.socket = socket;
        resolve();
      });
      socket.setEncoding('utf8');
      socket.on('data', (chunk) => this.onData(String(chunk)));
      socket.on('error', (err) => {
        this.handleDisconnect(String(err.message || err));
        reject(err);
      });
      socket.on('close', () => {
        this.handleDisconnect('mpv_socket_closed');
      });
      socket.once('error', reject);
    });
  }

  onEvent(listener: (msg: MpvIpcEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onceEvent(name: string, timeoutMs: number): Promise<MpvIpcEvent> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.emitter.off('mpv-event', onMsg);
        reject(new Error(`mpv_event_timeout:${name}`));
      }, timeoutMs);
      const onMsg = (msg: MpvIpcEvent) => {
        if (msg.event !== name) return;
        clearTimeout(timer);
        this.emitter.off('mpv-event', onMsg);
        resolve(msg);
      };
      this.emitter.on('mpv-event', onMsg);
    });
  }

  private handleDisconnect(reason: string): void {
    if (this.disconnected) return;
    this.disconnected = true;
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new MpvIpcDisconnectedError(reason));
    }
    this.pending.clear();
    this.emitter.emit('disconnect', reason);
  }

  isConnected(): boolean {
    return Boolean(this.socket) && !this.disconnected;
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    let idx = this.buffer.indexOf('\n');
    while (idx >= 0) {
      const line = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 1);
      const parsed = parseMpvIpcLine(line);
      if (parsed && typeof parsed === 'object' && parsed !== null) {
        const msg = parsed as Record<string, unknown>;
        const requestId = msg.request_id;
        if (typeof requestId === 'number' && this.pending.has(requestId)) {
          const pending = this.pending.get(requestId)!;
          this.pending.delete(requestId);
          clearTimeout(pending.timer);
          const error = msg.error;
          if (error === 'success') {
            pending.resolve(msg.data);
          } else {
            pending.reject(new Error(typeof error === 'string' ? error : 'mpv_command_failed'));
          }
        } else if (typeof msg.event === 'string') {
          const ev = parsed as MpvIpcEvent;
          this.listeners.forEach((l) => l(ev));
          this.emitter.emit('mpv-event', ev);
        }
      }
      idx = this.buffer.indexOf('\n');
    }
  }

  sendCommand(command: unknown[], requestId?: number): void {
    if (!this.socket || this.disconnected) {
      throw new MpvIpcDisconnectedError();
    }
    const payload =
      requestId != null
        ? `${JSON.stringify({ command, request_id: requestId })}\n`
        : formatMpvCommand(command);
    this.socket.write(payload);
  }

  command(command: unknown[], timeoutMs = 15_000): Promise<unknown> {
    const id = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('mpv_command_timeout'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.sendCommand(command, id);
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }

  observeProperty(id: number, name: string): void {
    this.sendCommand(['observe_property', id, name]);
  }

  close(): void {
    this.handleDisconnect('mpv_ipc_client_close');
    this.socket?.destroy();
    this.socket = null;
    this.buffer = '';
    this.listeners.clear();
    this.emitter.removeAllListeners();
  }
}