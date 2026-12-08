// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { pattern } from '../../extension/src/origins';

describe('pattern', () => {
  it('accepts https and local http only', () => {
    expect(pattern('http://127.0.0.1:54321')).toBe('http://127.0.0.1/*');
    expect(pattern('http://localhost:3000')).toBe('http://localhost/*');
    expect(pattern('https://x.supabase.co')).toBe('https://x.supabase.co/*');
    expect(pattern('http://game.example')).toBeNull();
    expect(pattern('ftp://localhost')).toBeNull();
    expect(pattern('nonsense')).toBeNull();
  });
});

describe('background wiring', () => {
  let onConnect: (p: unknown) => void;
  let onMessage: (m: unknown) => void;
  const created: unknown[] = [];
  let silent = false;
  const closed = vi.fn(async () => {});
  beforeEach(async () => {
    vi.resetModules();
    created.length = 0;
    silent = false;
    vi.stubGlobal('chrome', {
      storage: { local: { get: async () => ({ siteUrl: 'https://game.example', token: 't' }), setAccessLevel: vi.fn() } },
      runtime: {
        onConnect: { addListener: (f: typeof onConnect) => (onConnect = f) },
        onMessage: { addListener: (f: typeof onMessage) => (onMessage = f) },
        sendMessage: vi.fn(async () => {
          if (silent) return;
          // offscreen finishes: progress then result
          queueMicrotask(() => {
            onMessage({ target: 'background', type: 'progress', progress: { phase: 'creating' } });
            onMessage({ target: 'background', type: 'result', ok: true, reviewUrl: 'https://game.example/r/1', skipped: ['a'], truncated: 0 });
          });
        }),
        getPlatformInfo: vi.fn(),
        getURL: (p: string) => `chrome-extension://x/${p}`,
        getContexts: vi.fn(async () => []),
      },
      offscreen: { // hasDocument deliberately undefined (Chrome 116-149)
        createDocument: vi.fn(async () => {}), closeDocument: closed, Reason: { BLOBS: 'BLOBS' } },
      tabs: { create: vi.fn(async (o: unknown) => created.push(o)) },
    });
    await import('../../extension/src/background');
  });

  it('relays progress, opens review tab, closes offscreen doc', async () => {
    const posted: unknown[] = [];
    let handler!: (m: unknown) => Promise<void>;
    onConnect({ name: 'intake', postMessage: (x: unknown) => posted.push(x), onMessage: { addListener: (f: typeof handler) => (handler = f) } });
    await handler({ type: 'start', listingNo: '1', html: '<x>', photoUrls: [] });
    expect(posted).toEqual([{ type: 'progress', progress: { phase: 'creating' } }, { type: 'done', skipped: 1, truncated: 0 }]);
    expect(created).toEqual([{ url: 'https://game.example/r/1' }]);
    expect(closed).toHaveBeenCalled();
  });

  function connect() {
    const posted: unknown[] = [];
    let handler!: (m: unknown) => Promise<void>;
    onConnect({ name: 'intake', postMessage: (x: unknown) => posted.push(x), onMessage: { addListener: (f: typeof handler) => (handler = f) } });
    return { posted, start: () => handler({ type: 'start', listingNo: '1', html: '<x>', photoUrls: [] }) };
  }

  it('second concurrent click gets busy and does not touch the first run', async () => {
    const a = connect();
    const b = connect();
    const pa = a.start();
    await b.start();
    await pa;
    expect(b.posted).toEqual([{ type: 'error', code: 'busy' }]);
    expect(a.posted.at(-1)).toMatchObject({ type: 'done' });
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('times out when the offscreen result never arrives and cleans up', async () => {
    vi.useFakeTimers();
    silent = true;
    closed.mockClear();
    const a = connect();
    const p = a.start();
    await vi.advanceTimersByTimeAsync(151_000);
    await p;
    vi.useRealTimers();
    expect(a.posted).toEqual([{ type: 'error', code: 'timeout' }]);
    expect(closed).toHaveBeenCalled();
    const b = connect();
    silent = false;
    await b.start();
    expect(b.posted.at(-1)).toMatchObject({ type: 'done' });
  });
});
