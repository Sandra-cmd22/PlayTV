import { EventEmitter } from 'node:events';
import { describe, expect, it, vi, beforeEach } from 'vitest';

let mockSocket: EventEmitter & {
  setEncoding: ReturnType<typeof vi.fn>;
  write: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
};

vi.mock('node:net', () => ({
  createConnection: (_path: string, onConnect: () => void) => {
    mockSocket = Object.assign(new EventEmitter(), {
      setEncoding: vi.fn(),
      write: vi.fn(),
      destroy: vi.fn(),
    });
    queueMicrotask(() => onConnect());
    return mockSocket;
  },
}));

import { MpvIpcClient, MpvIpcDisconnectedError } from './MpvIpcClient.js';

describe('MpvIpcClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('resolve ack com request_id', async () => {
    const client = new MpvIpcClient();
    await client.connect('/tmp/playtv-fake.sock');
    const resultPromise = client.command(['get_property', 'duration']);
    const written = mockSocket.write.mock.calls[0]?.[0] as string;
    const payload = JSON.parse(written.trim()) as { request_id: number };
    mockSocket.emit('data', `${JSON.stringify({ request_id: payload.request_id, error: 'success', data: 99 })}\n`);
    await expect(resultPromise).resolves.toBe(99);
  });

  it('rejeita ack com error', async () => {
    const client = new MpvIpcClient();
    await client.connect('/tmp/playtv-fake.sock');
    const resultPromise = client.command(['loadfile', 'bad']);
    const written = mockSocket.write.mock.calls[0]?.[0] as string;
    const payload = JSON.parse(written.trim()) as { request_id: number };
    mockSocket.emit(
      'data',
      `${JSON.stringify({ request_id: payload.request_id, error: 'loading failed' })}\n`,
    );
    await expect(resultPromise).rejects.toThrow('loading failed');
  });

  it('rejeita comandos após close', async () => {
    const client = new MpvIpcClient();
    await client.connect('/tmp/playtv-fake.sock');
    client.close();
    await expect(client.command(['stop'])).rejects.toBeInstanceOf(MpvIpcDisconnectedError);
  });

  it('onceEvent resolve file-loaded', async () => {
    const client = new MpvIpcClient();
    await client.connect('/tmp/playtv-fake.sock');
    const loaded = client.onceEvent('file-loaded', 5000);
    mockSocket.emit('data', `${JSON.stringify({ event: 'file-loaded' })}\n`);
    await expect(loaded).resolves.toMatchObject({ event: 'file-loaded' });
  });

  it('marca desconexão no evento close', async () => {
    const client = new MpvIpcClient();
    await client.connect('/tmp/playtv-fake.sock');
    mockSocket.emit('close');
    await expect(client.command(['pause'])).rejects.toBeInstanceOf(MpvIpcDisconnectedError);
  });
});