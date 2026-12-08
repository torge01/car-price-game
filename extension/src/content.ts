import { collectListing } from './collect';
import { errorMessage, s } from './strings';
import type { Progress } from './intake';

const btn = document.createElement('button');
btn.type = 'button';
btn.textContent = s.button;
Object.assign(btn.style, {
  position: 'fixed', right: '16px', bottom: '16px', zIndex: '2147483647',
  padding: '10px 16px', font: '600 14px system-ui, sans-serif', color: '#fff',
  background: '#2f3640', border: '0', borderRadius: '8px', cursor: 'pointer',
  boxShadow: '0 2px 8px rgba(0,0,0,.3)',
});
let busy = false;
const set = (t: string) => { btn.textContent = t; };
const reset = (ms: number) => setTimeout(() => { set(s.button); busy = false; btn.disabled = false; }, ms);

function label(p: Progress): string {
  if (p.phase === 'photos') return s.photos(p.done, p.total);
  if (p.phase === 'uploading') return s.uploading(p.done, p.total);
  return s.creating;
}

btn.addEventListener('click', () => {
  if (busy) return;
  const r = collectListing(document);
  if (!r.listingNo || !r.html || r.photoUrls.length === 0) {
    busy = true; btn.disabled = true;
    set(s.notFound); reset(3000);
    return;
  }
  busy = true; btn.disabled = true;
  let finished = false;
  let port: chrome.runtime.Port;
  try {
    port = chrome.runtime.connect({ name: 'intake' });
  } catch {
    // "Extension context invalidated" after the extension was reloaded.
    set(s.errReload); reset(6000);
    return;
  }
  port.onMessage.addListener((m: { type: string; progress?: Progress; code?: string; skipped?: number; truncated?: number }) => {
    if (m.type === 'progress' && m.progress) set(label(m.progress));
    else if (m.type === 'done') { finished = true; set(s.done(m.skipped, m.truncated)); reset(3000); port.disconnect(); }
    else if (m.type === 'error') { finished = true; set(errorMessage(m.code ?? 'network')); reset(6000); port.disconnect(); }
  });
  port.onDisconnect.addListener(() => { if (busy && !finished) { set(errorMessage('network')); reset(6000); } });
  port.postMessage({ type: 'start', listingNo: r.listingNo, html: r.html, photoUrls: r.photoUrls });
});

document.body.appendChild(btn);
