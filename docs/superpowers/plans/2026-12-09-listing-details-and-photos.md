# Listing details, photo check off, photo counter — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the listing site's full detail rows (red when ağır hasar kaydı), switch the AI photo check off in favour of a fixed top-left blur patch, and add a live "N / 12" photo counter.

**Architecture:** `CarSpecs` grows eight nullable fields; one `normalizeSpecs()` in `src/lib/specs.ts` makes old stored JSON (missing keys) safe wherever specs are read or saved. Extraction asks the AI for the new fields. `processPhoto()` gains a fixed tag patch; drafts no longer call the vision model.

**Tech Stack:** Next.js 16, React, Tailwind, Supabase (Postgres jsonb + Storage), sharp, Anthropic SDK (text extraction only), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-09-listing-details-and-photos-design.md`

## Global Constraints

- Never commit real listing data or secrets (tests use made-up cars only).
- The game server never contacts the listing site.
- No database migration: specs stay one jsonb column.
- Player row labels, in this order: `Marka, Seri, Model, Yıl, Yakıt, Vites, Araç Durumu, KM, Kasa Tipi, Motor Gücü, Motor Hacmi, Çekiş, Renk, Servis Garantisi, Ağır Hasar Kayıtlı, Plaka / Uyruk, Kimden, Boyalı, Değişen, Hasar kaydı`.
- Ağır hasar values display as `Evet` / `Hayır`; `Evet` row is bold red.
- Max photos on approve stays 12 (`MAX_PHOTOS` in `src/server/admin/cars.ts`).
- Before `npm test`: `npx supabase db reset` (local stack command in `NEXT-STEPS.md`).

## Review Focus

1. A stored car whose `specs` lacks the new keys (or is `{}`) — game and review page render without crashing, new rows hidden. (Task 1 test, Task 3 test)
2. The AI returns `heavyDamage` as text ("Evet", "Hayır", "Var", "Yok") instead of a boolean — coerced, never dropped silently as a wrong value. (Task 2 test)
3. `heavyDamage: false` must look like a normal row; `null` hides the row; only `true` is red. (Task 3 test)
4. A photo shorter than the tag patch (very wide panorama) or a tiny image — patch clamps, no crash. (Task 5 test)
5. Editing and saving the old live car from the review page sends a full new-shape specs object the server accepts; exactly 12 photos shows no red. (Task 4 test)

---

### Task 1: New `CarSpecs` shape and `normalizeSpecs`

**Files:**
- Modify: `src/lib/types.ts` (CarSpecs)
- Create: `src/lib/specs.ts`
- Modify: `src/server/game.ts:38`, `src/server/admin/cars.ts:81-89,166,298`, `src/server/admin/drafts.ts:24-27`
- Test: `tests/lib/specs.test.ts`, `tests/server/admin-cars.test.ts`, `tests/server/game.test.ts`
- Also update every test fixture that builds a `CarSpecs` literal so the type checks (`tests/helpers/db.ts`, component tests) — use `{ ...EMPTY_SPECS, ...over }`.

**Interfaces:**
- Produces:
```ts
export type CarSpecs = {
  make: string | null; series: string | null; model: string | null;
  year: number | null; km: number | null; fuel: string | null; gearbox: string | null;
  condition: string | null; bodyType: string | null; enginePower: string | null; engineSize: string | null;
  drivetrain: string | null; color: string | null; warranty: string | null; heavyDamage: boolean | null;
  plateOrigin: string | null; sellerType: string | null;
  paintedParts: string[]; changedParts: string[]; damageRecordTL: number | null;
};
// src/lib/specs.ts
export const EMPTY_SPECS: CarSpecs;                 // every field null, lists []
export function normalizeSpecs(raw: unknown): CarSpecs; // missing or wrong-typed field -> null / []
```

- [ ] **Step 1: Write failing tests** — `tests/lib/specs.test.ts`: `normalizeSpecs({})` equals `EMPTY_SPECS`; `normalizeSpecs(null)` equals `EMPTY_SPECS`; an old-shape object `{ year: 2019, km: 98000, fuel: 'Dizel', paintedParts: ['kaput'] }` keeps those values and has `heavyDamage: null, make: null`; `{ heavyDamage: 'yes', year: '2019', paintedParts: 'x' }` gives `heavyDamage: null, year: null, paintedParts: []`. `tests/server/admin-cars.test.ts`: PATCH specs with `heavyDamage: true` and `engineSize: '1461 cc'` stores them; `heavyDamage: 'Evet'` → `invalid_field`; an old-shape specs object (no new keys) is accepted and stored normalized. `tests/server/game.test.ts`: a car row inserted with old-shape specs comes back from today's state with `specs.heavyDamage === null` and `specs.make === null`.
- [ ] **Step 2: Run** `npx vitest run tests/lib/specs.test.ts tests/server/admin-cars.test.ts tests/server/game.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.** `validSpecs` checks each key is `undefined` or valid (new strings ≤ 100 chars, `heavyDamage` boolean or null); `updateCar` stores `normalizeSpecs(patch.specs)`; `toPublicCar` and the editor read (`cars.ts:298`) wrap `normalizeSpecs(...)`; drafts import `EMPTY_SPECS` from `@/lib/specs`.
- [ ] **Step 4: Run** the same tests plus `npx tsc --noEmit` — expect PASS / no type errors.
- [ ] **Step 5: Commit** `feat: add listing detail fields to car specs, read old cars safely`

### Task 2: Extraction reads the new fields

**Files:**
- Modify: `src/server/admin/extract.ts` (prompt, `SAVE_LISTING_TOOL`, `emptyResult`, `fromToolInput`)
- Test: `tests/server/extract.test.ts`

**Interfaces:**
- Consumes: `CarSpecs`, `EMPTY_SPECS` (Task 1).
- Produces: `ExtractResult.specs` filled with all new fields; `title = [make, series, model].filter(Boolean).join(' ')`.

- [ ] **Step 1: Write failing tests:** tool input `{ make: 'Porsche', series: '911', model: 'Turbo', condition: 'İkinci El', engineSize: '3600 cc', warranty: 'Hayır', heavyDamage: false, plateOrigin: 'Türkiye (TR) Plakalı', description: 'x' }` → title `'Porsche 911 Turbo'` and each spec as given; `heavyDamage: 'Evet'` → `true`, `'Hayır'` → `false`, `'Var'` → `true`, `'Yok'` → `false`, `'belki'` → `null` with warning `invalid:heavyDamage`; missing `series` still builds a title from make + model; the tool schema lists `series`, `condition`, `engineSize`, `warranty`, `heavyDamage`, `plateOrigin` and no longer lists `engine` / `trim`.
- [ ] **Step 2: Run** `npx vitest run tests/server/extract.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.** Schema: `make` ("Marka"), `series` ("Seri, e.g. 911"), `model` ("Model, ilandaki Model alanı, e.g. Turbo veya 1.5 dCi Icon"), `condition` ("Araç Durumu: Sıfır / İkinci El"), `engineSize` ("Motor Hacmi, e.g. 1461 cc"), `warranty` ("Servis Garantisi, ilandaki gibi"), `heavyDamage` (`type: ['boolean','null']`, "Ağır Hasar Kayıtlı: Evet=true, Hayır=false"), `plateOrigin` ("Plaka / Uyruk"). Prompt line: "make/series/model alanlarını ilandaki Marka, Seri, Model satırlarından al." A `yesNo(k)` helper beside `text`/`number` maps booleans and Evet/Var → true, Hayır/Yok → false (case-insensitive, trimmed), anything else → null + `invalid:<k>`.
- [ ] **Step 4: Run** tests — PASS.
- [ ] **Step 5: Commit** `feat: extract Seri, Araç Durumu, Motor Hacmi, garanti, ağır hasar, plaka/uyruk`

### Task 3: Player detail table

**Files:**
- Modify: `src/components/game/ListingView.tsx`, `src/lib/strings.ts` (top-level spec labels)
- Test: `tests/components/listing.test.tsx`

**Interfaces:**
- Consumes: `CarSpecs` (Task 1).
- Produces: strings `specMake "Marka"`, `specSeries "Seri"`, `specModel "Model"`, `specFuel "Yakıt"`, `specGearbox "Vites"`, `specCondition "Araç Durumu"`, `specEngineSize "Motor Hacmi"`, `specWarranty "Servis Garantisi"`, `specHeavyDamage "Ağır Hasar Kayıtlı"`, `specPlate "Plaka / Uyruk"`, `yes "Evet"`, `no "Hayır"`; rename `specBody` → "Kasa Tipi", `specPower` → "Motor Gücü"; remove `specFuelGearbox` (move admin's `specFuel`/`specGearbox` up to the top level and use them there too).

- [ ] **Step 1: Write failing tests:** rows render in the Global Constraints order (compare the first-column texts of a fully filled car); `heavyDamage: true` row shows "Evet" and the `<tr>` has class `text-red-700` and `font-bold`; `false` shows "Hayır" with no red class; `null` hides the row; Yakıt and Vites are separate rows; a car built from `EMPTY_SPECS` with only `year` renders only Yıl, Boyalı, Değişen. Update existing assertions for the renamed labels.
- [ ] **Step 2: Run** `npx vitest run tests/components/listing.test.tsx` — FAIL.
- [ ] **Step 3: Implement** — rows array in that order; the row type gains an optional `danger` flag applied as `text-red-700 font-bold` on the `<tr>`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: show the listing's detail rows, ağır hasar in red`

### Task 4: Review page inputs and photo counter

**Files:**
- Modify: `src/components/admin/CarEditor.tsx`, `src/lib/strings.ts` (admin)
- Test: `tests/components/careditor.test.tsx`

**Interfaces:**
- Consumes: `CarSpecs`, new top-level labels (Task 3). Move the 12-photo limit to a client-safe place: `export const MAX_APPROVE_PHOTOS = 12` in `src/lib/specs.ts` (beside the other car rules), and make `cars.ts` `MAX_PHOTOS` re-export it so server and page share one number.
- Produces: admin strings `photoCount "{n} / {max}"`, `photoOver "{n} fotoğraf çıkarın"`, `heavyUnknown "—"`; `approveErr.too_many_photos` text becomes `"En fazla 12 fotoğraf olabilir: {n} fotoğraf çıkarın"` with `{n}` filled from the local photo count.

- [ ] **Step 1: Write failing tests:** the editor shows inputs labelled Marka, Seri, Model, Araç Durumu, Motor Hacmi, Servis Garantisi, Plaka / Uyruk and a select "Ağır Hasar Kayıtlı" with options —/Evet/Hayır; changing Seri and Ağır Hasar to Evet and saving sends `specs.series` and `specs.heavyDamage: true` in the PATCH body; an editor opened with old-shape specs (normalized by the server, so `EMPTY_SPECS`-based) saves a body containing every `CarSpecs` key; with 15 photos the text "15 / 12" and "3 fotoğraf çıkarın" are shown and the counter has a red class; with 12 photos "12 / 12" shows, no "çıkarın", no red; an approve response `{ errors: ['too_many_photos'] }` with 14 local photos shows "En fazla 12 fotoğraf olabilir: 2 fotoğraf çıkarın".
- [ ] **Step 2: Run** `npx vitest run tests/components/careditor.test.tsx` — FAIL.
- [ ] **Step 3: Implement** — the specs form state gains the new string fields and `heavyDamage: "" | "yes" | "no"`; `specsObj()` maps it back; counter sits in the photos `<h2>` row; the approve error mapper fills `{n}` with `photos.length - 12`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: edit the new details on the review page; live N / 12 photo counter`

### Task 5: Photo check off, fixed listing-tag patch

**Files:**
- Modify: `src/server/admin/photos.ts` (delete `detectSensitiveRegions`, its prompt, tool, `padListingId`, `clampBox`, `PHOTO_MODEL`, `DETECT_*`; add the patch), `src/server/admin/drafts.ts` (no vision call; drop `HARD_STOP_GRACE_MS`, `MIN_DETECT_BUDGET_MS`, timeout plumbing; keep the `photo_skipped_timeout` deadline check)
- Test: `tests/server/photos.test.ts`, `tests/server/drafts.test.ts`
- Keep `src/lib/photoWarnings.ts` and its display in the editor unchanged: old drafts may still carry `detect_failed` / `photo_dropped` warnings.

**Interfaces:**
- Produces:
```ts
export const TAG_PATCH = { width: 0.30, height: 0.08 }; // both as a share of the photo's WIDTH
export function listingTagBox(width: number, height: number): Box; // {x:0,y:0,w:0.30,h:min(1, 0.08*width/height)}
export async function processPhoto(input: Buffer, boxes: Box[], opts?: { tagPatch?: boolean }): Promise<{ data: Buffer; width: number; height: number }>;
```
`createDraftFromUploads` keeps its signature (the `ai` client is still used for text).

- [ ] **Step 1: Write failing tests:** `listingTagBox(1280, 960)` → `{x:0,y:0,w:0.30,h:≈0.1067}`; `listingTagBox(1280, 50)` → `h` is `1`; `processPhoto` with `{ tagPatch: true }` on a sharp-generated high-contrast checkerboard blurs pixels inside the top-left patch (pixel variance drops) and leaves the bottom-right corner unchanged; without the option the top-left is unchanged; drafts test: the fake AI client receives exactly one `messages.create` call (the text one) for a draft with 2 photos, and the stored photos' top-left is blurred; a draft with `htmlPath: null` makes zero AI calls. Delete the `detectSensitiveRegions` describe blocks and the drafts tests about detect timeouts / dropped photos.
- [ ] **Step 2: Run** `npx vitest run tests/server/photos.test.ts tests/server/drafts.test.ts` — FAIL.
- [ ] **Step 3: Implement** — in `processPhoto`, after resize, append `listingTagBox(width, height)` to the boxes when `opts?.tagPatch`; drafts call `processPhoto(original, [], { tagPatch: true })`. `blurStoredPhoto` is unchanged (no patch; already applied).
- [ ] **Step 4: Run** the two files, then `npx tsc --noEmit` and `npm run lint` — PASS / clean (no unused imports left).
- [ ] **Step 5: Commit** `feat: turn off the AI photo check; blur a fixed top-left patch for the listing number`

### Task 6: Whole check, docs, ship

**Files:**
- Modify: `NEXT-STEPS.md` (Chat 4 → done with results; add "Chat 5 — Redesign" with the friends' feedback: crowded UI, back to main screen at the end, fit PC/tablet/TV/phone), any of `README.md`, `docs/deploy.md`, `extension/README.md` that describe automatic plate blurring (`grep -n -i "blur\|bulanık\|plaka" `), `supabase/seed.sql` (give one seed car the new fields with `heavyDamage: true` so local play shows the red row).

- [ ] **Step 1:** `npx supabase db reset && npm test` — all green. `npm run lint` and `npm run build` — clean. `npx supabase db reset` again, then `npm run e2e` — green.
- [ ] **Step 2:** Whole-branch review (one fresh reviewer, Sonnet per owner preference); apply its fixes in one batch.
- [ ] **Step 3:** Commit docs; with the owner's OK merge `chat4-details-photos` into `main` and push (Vercel redeploys).
- [ ] **Step 4:** Live check with the owner on https://car-price-game.vercel.app: send one real listing via the extension; confirm all detail rows match the listing, ağır hasar row correct, top-left tag fully covered on every photo (if it is not in our photos at all, drop the patch; if digits peek out, adjust `TAG_PATCH`), counter shows "N / 12", adding the car takes a few seconds. Delete the test draft afterwards unless the owner keeps it.
