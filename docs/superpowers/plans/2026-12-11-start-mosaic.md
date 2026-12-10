# Start-screen mosaic (server-made) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the phone-built cartoon mosaic with a photomosaic of a realistic car, made once per day on the server, previewed in the admin, and zoomed out from one sharp listing photo on the start screen.

**Architecture:** Pure layout constants shared by client and server live in `src/lib/mosaic.ts`. Pure matching/compositing on raw RGB buffers lives in `src/server/mosaic/match.ts` (testable without sharp). `src/server/mosaic/build.ts` does the storage and sharp work: tile sheets per day, history of played days, four WebP outputs per day under a fingerprinted name. Admin routes trigger a rebuild with Next's `after`; the start page computes the fingerprint and points the client at the files.

**Tech Stack:** Next.js 16 (App Router, `after` from `next/server`), React 19, sharp 0.35, Supabase Storage (`photos` bucket: WebP only, ≤ 2 MB), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-11-start-mosaic-design.md`

## Global Constraints

- No database migration. Storage only, in the public `photos` bucket, `contentType: 'image/webp'`, each file < 2 MB.
- The server never contacts the listing site; it only reads our own `photos` bucket and `public/mosaic/car.webp`.
- Only `approved` cars' photos go into a day's mosaic; never `pulled` ones, never a draft's.
- History tile sheets: only days `d` with `D - 28 <= d < min(D, today)`; `today` = `istanbulDate()` at build time.
- Retention: `mosaic/<date>/…` deleted when `date < today - 1`; `mosaic/tiles/<date>.webp` deleted when `date < today - 30`.
- Keep Arial, colours page `#f4f5fb`, ink `#1e1b4b`, indigo-600, yellow-400. No real listing data in the repo.
- Commits with the repo's configured email; message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- A car pulled (or a photo re-blurred) after the build: the start page must stop pointing at the old files (fingerprint changes) — test in Task 3.
- Building a day several days ahead: no tile sheet of today or any later day may be read — test in Task 3.
- A day with fewer than 5 approved positions: no build, start page gets `mosaic: null` — tests in Tasks 3 and 4.
- Storage failure mid-build (one photo can't be downloaded): build still finishes with the photos it has; a build with zero photos is skipped — test in Task 3.
- Returning visitor / reduced motion / missing mosaic file: card shows without waiting for a zoom — test in Task 6.

---

### Task 1: Car picture asset and shared layout

**Files:**
- Create: `public/mosaic/car.webp` (from the owner's PNG: grille emblem painted out, edges feathered into `BG`, 1024×1024, quality 90)
- Create: `scripts/prepare-mosaic-car.mjs` (one-off, documents how the asset was made; not run in CI)
- Rewrite: `src/lib/mosaic.ts`
- Test: `tests/lib/mosaic.test.ts`

**Interfaces:**
- Produces (`src/lib/mosaic.ts`, no imports from server code):
  - `TILE = 40`, `NEAR_TILE = 96`, `NEAR_SPAN = 11`, `BG = "#0d0838"` (tuned by eye in Task 2), `MOSAIC_VERSION = 1`
  - `type Variant = "tall" | "wide"`; `LAYOUTS: Record<Variant, { cols: number; rows: number; car: { x: number; y: number; size: number } }>` — tall `28×61`, wide `48×27`, car rect in output pixels (tuned in Task 2)
  - `START_POINT = { x: 0.27, y: 0.55 }` (door, as a share of the car square)
  - `startCell(v: Variant): { col: number; row: number }`
  - `nearWindow(v: Variant): { col0: number; row0: number }` — top-left cell of the `NEAR_SPAN²` window centred on the start cell, clamped inside the grid
  - `variantFor(w: number, h: number): Variant` — `w < h ? "tall" : "wide"`

- [ ] **Step 1: Tests** — `startCell` lies inside the car rect for both variants; `nearWindow` is inside the grid and contains `startCell`; `variantFor(390, 844) === "tall"`, `variantFor(1440, 900) === "wide"`; output sizes `cols*TILE` are 1120×2440 and 1920×1080.
- [ ] **Step 2:** Run `npx vitest run tests/lib/mosaic.test.ts` → FAIL.
- [ ] **Step 3:** Write the asset script (sharp: copy a grille patch over the emblem at about (0.885, 0.555) of the square, feather a 10 % margin into `BG` with smoothstep) and run it; write `src/lib/mosaic.ts`.
- [ ] **Step 4:** Tests PASS. Look at `public/mosaic/car.webp`.
- [ ] **Step 5:** Commit.

### Task 2: Matching and compositing (pure)

**Files:**
- Create: `src/server/mosaic/match.ts`
- Test: `tests/server/mosaic-match.test.ts`

**Interfaces:**
- Produces:
  - `type Rgb = [number, number, number]`; `toLab(c: Rgb): [number, number, number]` (sRGB D65 → CIELAB)
  - `type Tile = { pixels: Uint8Array /* RGB, side*side*3 */; side: number; mean: Rgb; group: string /* source photo key */ }`
  - `cellMeans(target: Uint8Array, width: number, cols: number, rows: number, tile: number): Rgb[]`
  - `assign(cells: Rgb[], cols: number, tiles: Tile[], opts: { radius: number; fixed?: Map<number, number>; allowed?: (cell: number) => number[] | null }): number[]` — per cell, index of the tile with the smallest Lab distance plus `USE_PENALTY * timesUsed`, skipping tiles whose `group` was placed within `radius` cells (Chebyshev) earlier in row-major order; `fixed` forces a tile on a cell; `allowed` restricts a cell's candidates (used for the near window). If every candidate is blocked, the nearest one is used anyway.
  - `compose(out: Uint8Array, outWidth: number, target: Uint8Array, cells: Rgb[], cols: number, rows: number, tile: number, picks: number[], tiles: Tile[], opts: { shift: number; overlay: number; gap: number; offset?: { col: number; row: number } }): void` — writes each tile resized to `tile` px (nearest-neighbour is not acceptable: area-average or bilinear), colour-shifted by `shift * (cellMean - tileMean)`, blended with the target pixel at `overlay`, with a `gap`-px darker border.
- Values pinned: radius 2, start values `shift = 0.6`, `overlay = 0.3`, gap 1 px at 40 px (tuned by eye on real photos, recorded in the code).

- [ ] **Step 1: Tests** — `toLab` of white ≈ `[100, 0, 0]` and black `[0, 0, 0]`; `assign` gives a red cell the red tile and a blue cell the blue tile; two equal-colour tiles from different groups alternate on a 3×1 all-red grid (no group repeats within radius 1); `fixed` wins; same input → same output; `compose` output pixel of a cell with `overlay = 1` equals the target pixel.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Visual tuning** — script in the scratchpad renders a tall and a wide mosaic from photos copied from the live public bucket (scratchpad only, never committed); adjust `LAYOUTS`, `BG`, `shift`, `overlay` until the car reads clearly and tiles still read as photos.
- [ ] **Step 6:** Commit.

### Task 3: Day builder and storage

**Files:**
- Create: `src/server/mosaic/build.ts`, `src/server/mosaic/names.ts`
- Modify: `next.config.ts` (`outputFileTracingIncludes: { '/api/admin/**/*': ['./public/mosaic/car.webp'] }`)
- Test: `tests/server/mosaic-build.test.ts`

**Interfaces:**
- Consumes: Task 1 constants, Task 2 functions.
- Produces:
  - `names.ts`: `type MosaicCar = { id: string; position: number; photos: { path: string }[] }`; `fingerprint(cars: MosaicCar[]): string` (sha256 of `MOSAIC_VERSION` + approved cars in position order with photo paths, first 12 hex); `mosaicBase(date: string, fp: string): string` → `mosaic/<date>/<fp>`; `tilesPath(date: string): string` → `mosaic/tiles/<date>.webp`
  - `build.ts`: `loadMosaicDay(db: Db, date: string): Promise<{ cars: MosaicCar[]; complete: boolean }>` (approved only; complete = 5 distinct positions); `historyDates(date: string, today: string): string[]`; `ensureDayMosaic(db: Db, date: string, opts?: { force?: boolean; today?: string }): Promise<'built' | 'exists' | 'incomplete' | 'no_photos'>`; `mosaicStatus(db: Db, dates: string[]): Promise<Record<string, { ready: boolean; tallPath: string | null }>>`
- Behaviour: download the day's photos (parallel, a failed one is skipped and logged); each photo → 4 square crops (left, centre, right, centre at 70 %) at `TILE` px; save the day's sheet (`4*TILE` wide, one row per photo, `upsert: true`, `cacheControl: '60'`); load history sheets (missing → skipped); target = `BG` + car square at `LAYOUTS[v].car`; near window cells may use only today's tiles (re-cut at `NEAR_TILE`); start cell fixed to the first photo of position 1 (centre crop); upload `-tall.webp`, `-wide.webp`, `-tall-near.webp`, `-wide-near.webp` (`cacheControl: '31536000'`, quality ~75, each < 2 MB); then remove the day folder's files with another fingerprint.

- [ ] **Step 1: Tests (local Supabase; test photos are generated solid/gradient WebPs uploaded under `test/`)** — complete day → `'built'`, the four files exist under `mosaicBase(date, fingerprint(cars))` and are < 2 MB, the day's sheet exists; second call → `'exists'`; 4 approved + 1 pulled → `'incomplete'`; pulling a car and approving a replacement → new fingerprint, rebuild deletes the old files; `historyDates('2026-12-20', '2026-12-11')` holds only dates < 2026-12-11 and ≥ 2026-11-22; one missing photo file → still `'built'`; all photos missing → `'no_photos'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit.

### Task 4: Trigger builds from the admin, and the start page's pointer

**Files:**
- Create: `src/server/mosaic/refresh.ts`, `src/app/api/admin/mosaic/route.ts`
- Modify: approve, pull, PATCH and blur routes under `src/app/api/admin/cars/[id]/`; `src/server/game.ts`; `src/lib/types.ts`
- Test: `tests/api/admin-car-routes.test.ts`, `tests/api/admin-mosaic-route.test.ts`, `tests/server/game.test.ts`

**Interfaces:**
- Produces:
  - `refresh.ts`: `refreshMosaicLater(carId: string): void` — `after(() => …)` that reads the car's `play_date` and calls `ensureDayMosaic`; errors logged, never thrown.
  - `POST /api/admin/mosaic` body `{ date: "YYYY-MM-DD" }` (admin session) → `ensureDayMosaic(db, date, { force: true })` → `200 { result }`, `400 invalid_body`; `maxDuration = 60`.
  - `TodayState` live gains `mosaic: { base: string; start: string } | null` — `base` = public URL of `mosaicBase(date, fp)`, `start` = public URL of position 1's first photo; `null` unless the day's approved cars are complete.
- [ ] **Step 1: Tests** — each mutating route calls `refreshMosaicLater` with the car id on success and not on failure (module mocked); mosaic route: no session → 401, bad date → 400, ok → calls `ensureDayMosaic` with `force: true`; `getTodayState` returns `mosaic.base` ending in `/mosaic/<date>/<fp>` and the start URL of position 1's photo, and `mosaic: null` is never returned for a live day with 5 approved cars.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit.

### Task 5: Admin preview

**Files:**
- Modify: `src/app/admin/page.tsx`, `src/components/admin/Schedule.tsx`, `src/lib/strings.ts`
- Create: `src/components/admin/MosaicRebuild.tsx` (client button: POST, then `router.refresh()`)
- Test: `tests/components/schedule.test.tsx`

**Interfaces:**
- `Schedule` gains `mosaics?: Record<string, { ready: boolean; url: string | null }>`; a full day shows a 72 px wide thumbnail linking to the full tall image when ready, else "Mozaik hazırlanıyor"; always a "Mozaiği yeniden oluştur" button.
- [ ] **Step 1: Tests** — ready → img + link to the url; not ready → the waiting text; no entry → nothing. **Step 2–4.** **Step 5:** Commit.

### Task 6: Start screen

**Files:**
- Rewrite: `src/components/game/start/CarMosaic.tsx`
- Modify: `src/components/game/StartScreen.tsx`
- Test: `tests/components/startscreen.test.tsx`

**Interfaces:**
- `CarMosaic({ mosaic, date, animate, onDone }: { mosaic: { base: string; start: string } | null; date: string; animate: boolean; onDone: () => void })`.
- `StartScreen` decides `animate` in an effect: `mosaic !== null`, not reduced motion, and `localStorage["mosaic-seen"] !== date` (then writes it; storage errors → treat as seen). The card stays hidden (`opacity-0`) until `onDone`, then gets `fx-rise`; a 5 s safety timer shows it anyway.
- Drawing: cover-fit the chosen variant's image size, anchored top; zoom from the start cell filling the screen to the whole picture (hold 600 ms, zoom 2400 ms, eased); while tiles are larger than the full image's tile, draw the near image over its window; while larger than `NEAR_TILE`, draw the sharp start photo (centre square) on the start cell, fading out. `onDone` at 85 % of the zoom. Still mode: draw the finished mosaic, `onDone` at once. No mosaic or a load failure (2 s timeout): draw `BG` + `/mosaic/car.webp` in the car rect, `onDone` at once.
- [ ] **Step 1: Tests** — existing cases still pass; not live → the card shows (onDone path); `localStorage` seen today → card visible without waiting. **Step 2–4.** **Step 5:** Commit.

### Task 7: Cleanup, docs, full verification, preview

**Files:**
- Modify: `src/server/cleanup.ts` (`purgeOldMosaics(db: Db, today: string): Promise<number>`), `src/app/api/cron/cleanup/route.ts`, `NEXT-STEPS.md`
- Test: `tests/server/cleanup.test.ts`
- [ ] **Step 1: Test** — files in `mosaic/<today-2>/` deleted, `mosaic/<today-1>/` kept; `mosaic/tiles/<today-31>.webp` deleted, `<today-30>` kept. **Step 2–4.**
- [ ] **Step 5:** `npm run lint`, `npx supabase db reset && npm test`, `npm run build`, `npx supabase db reset && npm run e2e` — all green.
- [ ] **Step 6:** Whole-branch review, fix, push branch, share the preview link; live only after the owner's yes. Update `NEXT-STEPS.md`.
