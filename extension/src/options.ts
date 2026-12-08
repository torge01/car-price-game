import { s } from './strings';
import { pattern } from './origins';

const $ = (id: string) => document.getElementById(id) as HTMLInputElement;

document.querySelectorAll<HTMLElement>('[data-s]').forEach((el) => {
  el.textContent = String((s as Record<string, unknown>)[el.dataset.s!]);
});

chrome.storage.local.get(['siteUrl', 'token', 'supabaseUrl']).then((v) => {
  $('siteUrl').value = String(v.siteUrl ?? '');
  $('token').value = String(v.token ?? '');
  $('supabaseUrl').value = String(v.supabaseUrl ?? '');
});

document.getElementById('save')!.addEventListener('click', () => {
  const status = document.getElementById('status')!;
  const siteUrl = $('siteUrl').value.trim().replace(/\/+$/, '');
  const supabaseUrl = $('supabaseUrl').value.trim().replace(/\/+$/, '');
  const token = $('token').value.trim();
  const origins = [siteUrl, supabaseUrl].filter(Boolean).map(pattern);
  if (!siteUrl || origins.includes(null)) { status.textContent = s.optBadUrl; return; }
  // Request first, synchronously inside the click (user activation); save only after the grant.
  chrome.permissions.request({ origins: origins as string[] }).then(
    async (granted) => {
      if (!granted) { status.textContent = s.optDenied; return; }
      await chrome.storage.local.set({ siteUrl, token, supabaseUrl });
      status.textContent = s.optSaved;
    },
  ).catch(() => { status.textContent = s.optError; });
});
