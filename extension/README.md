# Oyuna ekle (Chrome extension)

Private intake tool. On a listing page it adds a fixed "Oyuna ekle" button (bottom right). A click collects that one listing's HTML and full-size photo addresses, fetches the photos in your own browser, uploads everything to the game's private storage via signed URLs, asks the game to build a draft and opens the review page. Nothing runs without your click.

## Build and install

1. `npm install` then `node extension/build.mjs` (writes `extension/dist`).
2. Chrome 116+: `chrome://extensions` -> Developer mode -> "Load unpacked" -> select `extension/dist`.
3. Open the extension's Options page (Details -> Extension options):
   - Game site address (e.g. `http://localhost:3000` or your deployed https address).
   - Admin key (the bearer token the admin API expects).
   - Supabase address (optional but recommended, e.g. `http://127.0.0.1:54321` locally or `https://xxxx.supabase.co`).
   - Press Save and accept Chrome's permission prompt (it covers the game site and the Supabase host).
4. After rebuilding, press the reload icon on the extension card.

## Permissions design

- Options accept `https:` addresses, or `http:` only for `localhost` / `127.0.0.1` (the token is sent to the site). The permission prompt is requested before anything is saved.
- Network work runs in an offscreen document (`offscreen` permission) because a service worker dies when one response takes over 30 s; the worker also pings every 20 s while waiting.
- Manifest `host_permissions`: only `https://*.shbdn.com/*` (photos). `optional_host_permissions`: `https://*/*`, `http://localhost/*`.
- The game site and Supabase hosts are configured, so they are requested at runtime with `chrome.permissions.request` from the options page when you press Save (a click there is a user gesture). The content script has no `chrome.permissions` and a service worker cannot rely on the page click's gesture, so the options page is where it is done.
- At click time the Supabase origin is not requested again; if the signed upload fails because it was never granted, the button says to check the Supabase address in Settings.

## Manual check (owner)

1. Run the game locally (`npx supabase start`, `npm run dev`) and set your admin key; configure options as above.
2. Open one real listing on the listing site; click "Oyuna ekle". The label shows "Fotoğraflar 3/14…", then upload progress.
3. A review tab opens. Check: title, all gallery photos (count matches the gallery), the listing number in each photo's top-left corner is blurred (plates are not blurred automatically: blur them by hand with Bulanıklaştır), no photos from "similar listings".
4. Long create: with a listing of 15-20 photos, watch a create that takes longer than 30 s; the review tab must still open (offscreen document + heartbeat keep it alive).
5. Done label shows e.g. "Taslak açıldı · 2 fotoğraf atlandı" when the count differs from the gallery.
6. Error cases: wrong key -> "Ayarlar: anahtar hatalı"; non-listing page area -> "Bu sayfada ilan bulunamadı".
