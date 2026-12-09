# Listing details, photo check off, photo counter — design (Chat 4)

Small change. Agreed with the owner on 2026-12-09.

## Why

First live car showed three gaps: price-relevant details were missing, the automatic photo check blurred random spots and still missed a plate, and approving with too many photos gave no count. The owner wants the game to stay simple and fast to read; the bigger layout redesign (crowded screen, back-to-home, fit PC/tablet/TV) is the next chat, not this one.

## 1. Listing details

**Goal:** players see the same detail rows as the listing site, in the same order, short values, nothing extra.

Player table (rows with no value are hidden, as today):

```
Marka · Seri · Model · Yıl · Yakıt · Vites · Araç Durumu · KM · Kasa Tipi ·
Motor Gücü · Motor Hacmi · Çekiş · Renk · Servis Garantisi · Ağır Hasar Kayıtlı ·
Plaka / Uyruk · Kimden · Boyalı parçalar · Değişen parçalar · Hasar kaydı (TL)
```

- **Ağır Hasar Kayıtlı = Evet** shows in bold red (label and value). "Hayır" looks like any other row.
- Yakıt and Vites become two rows (today they share one).
- The bold title above the photos stays: `Marka Seri Model` (e.g. "Porsche 911 Turbo").

New fields in `CarSpecs` (all nullable): `make`, `series`, `model`, `condition` (Araç Durumu), `engineSize` (Motor Hacmi, text like "3600 cc"), `warranty` (text, e.g. "Hayır"), `heavyDamage` (boolean: Evet/Hayır), `plateOrigin` (Plaka / Uyruk). The extraction prompt asks for the listing's own Marka/Seri/Model fields; the old separate `engine`/`trim` inputs go away (on the site, "Model" already holds them).

**Old cars:** the one live car was saved before these fields existed. Missing fields read as empty (null) everywhere, so its new rows are simply hidden; the owner can fill them in on the review page. No database change (specs are stored as one JSON blob).

**Review page:** an input for each new field; Ağır Hasar is a 3-way choice (boş / Evet / Hayır). The live preview shows the new table.

## 2. Photo check off; fixed corner blur

- The AI photo check (`detectSensitiveRegions` in `src/server/admin/photos.ts`) is removed from adding a car. The owner blurs plates by hand with the existing "Bulanıklaştır" tool. Adding a car gets faster; no image is sent to the AI any more.
- The listing-number tag (lets players look up the price) is always in the top-left corner. Every photo gets a **fixed top-left blur patch**, no AI. Size is the builder's starting guess (about 30% of the photo's width, sized from the width so tall photos get the same patch), then checked on one real listing and adjusted.
- Lost on purpose: auto-dropping screenshot-like photos (owner removes those by hand) and the "not scanned" warnings.

## 3. Photo counter

On the review page, next to the photos heading: **"15 / 12"**, turning red with **"3 fotoğraf çıkarın"** while over the limit. The approve error also says how many to remove.

## Approaches considered

- Blur fix: (A) clearer AI instructions + safety net, (B) A plus higher model effort, (C) bigger model at ~20× cost. **Owner chose none: turn the AI check off** and blur by hand; fixed corner patch added so the tag is never missed.
- Details display: plain extra rows vs. a separate "important facts" box. **Same rows as the listing site**, with red for ağır hasar — keeps it minimal.
- Counter: approve-time message only vs. live counter. **Live counter** (also shows how many to remove).

## Constraints

Never commit real listing data or secrets. The game server never contacts the listing site. Tests, lint and build green.

## Left to the builder

Exact Turkish labels for the admin inputs, the patch's exact size (tuned on a real listing), and tidy-up of code and tests that only served the AI photo check.
