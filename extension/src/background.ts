import type { IntakeInput, Progress } from './intake';

// Content scripts must not be able to read the admin token.
void chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });

type Msg =
  | { target: 'background'; type: 'progress'; progress: Progress }
  | { target: 'background'; type: 'result'; ok: true; reviewUrl: string; skipped: string[]; truncated: number }
  | { target: 'background'; type: 'result'; ok: false; code: string };

let running = false;
let active: ((m: Msg) => void) | null = null;
const RUN_TIMEOUT_MS = 150_000;

chrome.runtime.onMessage.addListener((m: Msg) => {
  if (m?.target === 'background') active?.(m);
});

async function ensureOffscreen() {
  // getContexts (Chrome 116+); offscreen.hasDocument only exists from Chrome 150.
  const existing = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT' as chrome.runtime.ContextType],
    documentUrls: [chrome.runtime.getURL('offscreen.html')],
  });
  if (existing.length > 0) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    // BLOBS fits best: the document holds the downloaded photo blobs and uploads them;
    // the point is a long-lived context that is not subject to service worker timeouts.
    reasons: [chrome.offscreen.Reason.BLOBS],
    justification: 'Download photos and upload them with a draft request that can take over 30 seconds.',
  });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'intake') return;
  port.onMessage.addListener(async (m: IntakeInput & { type: string }) => {
    if (m.type !== 'start') return;
    const post = (x: unknown) => { try { port.postMessage(x); } catch { /* tab closed */ } };
    if (running) return post({ type: 'error', code: 'busy' });
    running = true; // set synchronously, before the first await
    let timer: ReturnType<typeof setTimeout> | undefined;
    const heartbeat = setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
    try {
      const cfg = (await chrome.storage.local.get(['siteUrl', 'token'])) as { siteUrl?: string; token?: string };
      if (!cfg.siteUrl || !cfg.token) return post({ type: 'error', code: 'settings' });
      const result = new Promise<Msg & { type: 'result' }>((resolve) => {
        timer = setTimeout(() => resolve({ target: 'background', type: 'result', ok: false, code: 'timeout' }), RUN_TIMEOUT_MS);
        active = (msg) => {
          if (msg.type === 'progress') post({ type: 'progress', progress: msg.progress });
          else resolve(msg);
        };
      });
      await ensureOffscreen();
      await chrome.runtime.sendMessage({
        target: 'offscreen', type: 'run',
        input: { listingNo: m.listingNo, html: m.html, photoUrls: m.photoUrls },
        cfg: { siteUrl: cfg.siteUrl, token: cfg.token },
      });
      const r = await result;
      if (!r.ok) return post({ type: 'error', code: r.code });
      if (new URL(r.reviewUrl).origin !== new URL(cfg.siteUrl).origin) return post({ type: 'error', code: 'create' });
      await chrome.tabs.create({ url: r.reviewUrl });
      post({ type: 'done', skipped: r.skipped.length, truncated: r.truncated });
    } catch {
      post({ type: 'error', code: 'network' });
    } finally {
      clearInterval(heartbeat);
      clearTimeout(timer);
      active = null;
      running = false;
      await chrome.offscreen.closeDocument().catch(() => {});
    }
  });
});
