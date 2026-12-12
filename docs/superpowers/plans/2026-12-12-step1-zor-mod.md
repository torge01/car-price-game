# Step 1 — Zor mod Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A second daily game, Zor mod: 5 owner-picked cars a day, played from photos only, with its own chart,
score, ranking and share text, reachable from a door on the start screen. The owner marks cars Zor in the admin.

**Architecture:** Step 0 (live) gave every car `mode` and mode-aware SQL. This step threads a `mode` through
`src/server/game.ts` (state, results, guesses), adds a `/zor` page that reuses the `Game` component, a photo-only
guess view, a Zor door on the start screen, and a Normal/Zor choice in the admin. Screens are built in the current
dark style; the owner's v0 design (Prompts 7–8 in `docs/design-prompts.md`) is ported later onto these components.

**Tech Stack:** Next.js 16.5 App Router (read `node_modules/next/dist/docs/` before adding the `/zor` route), React 19,
Tailwind 4, Supabase + supabase-js, Vitest (+ Testing Library), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-hard-mode-and-archive-design.md` §5 (and §7 step 1).

## Global Constraints

- Mode values: `'regular' | 'zor'`; export `type Mode = 'regular' | 'zor'` from `src/lib/types.ts`.
- Zor page sends the browser, before a car is guessed, only `{ id, position, photos }` per car. Title arrives with the
  reveal. Results (after all guesses) may show titles.
- A set is live for a day when its 5 positions are held by approved or pulled cars (same rule as today, per mode).
- No migration in this step (0008 has everything). If one turns out necessary: the live code must keep working with it.
- All new Turkish texts in `src/lib/strings.ts`, exactly the placeholders in `docs/text-review.md` "Zor mod" (Z1–Z9).
- Arial only; dark game screens (#0e0838 page, #1e1b4b / #221d5c cards, indigo-600 and yellow-400 accents, ink
  #1e1b4b); no Tailwind utility names (`outline`, `grid`, …) as SVG class names.
- No archive door in this step (spec §5.1: it arrives with step 2).
- Never commit real listing data, photos or secrets. Commits use the repo email and end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Checks before every push: `npm run lint && npx supabase db reset && npm test && npm run build`, then
  `npx supabase db reset && npm run e2e`; logs to `.superpowers/checks.log` and `.superpowers/e2e.log`.

## Review Focus

1. Zor state JSON never contains a zor car's title, city, district, listedOn, specs or price before it is guessed
   (Task 1 test "zor state sends photos only").
2. A player who finishes regular but not zor (or the reverse) sees results for exactly the finished set (Task 1 test
   "finishing one set does not finish the other").
3. A replaced zor car follows the 0007 rules inside zor and never affects the regular slot (Task 1 test).
4. Admin: moving a car between Normal and Zor is refused once its slot is locked, and is refused with `slot_taken` when
   the target (day, mode, position) is held (Task 2 tests).
5. Start screen with zor not live, live-not-started, in progress, finished shows the right door state (Task 6 tests).

---

### Task 1: Game server per mode

**Files:**
- Modify: `src/lib/types.ts`, `src/server/game.ts`
- Test: `tests/server/game.test.ts` (new `describe('zor mode')`)

**Interfaces:**
- Produces:
  - `type Mode = 'regular' | 'zor'`; `type PhotoCar = { id: string; position: number; photos: string[] }`;
    `PublicCar` = `PhotoCar` plus today's other fields (unchanged shape).
  - `CarReveal` gains `title: string`.
  - `TodayState` live variant gains `mode: Mode`; for `mode: 'zor'`, `cars: PhotoCar[]` and `mosaic: null`.
    `not_live` gains `mode: Mode`.
  - `getTodayState(db, playerId, now?, mode: Mode = 'regular'): Promise<TodayState>`
  - `getDayResults(db, playerId, date, mode: Mode = 'regular'): Promise<DayResults | null>`
  - `isSetLive(db, date, mode): Promise<boolean>` (5 positions held, the same rule `getTodayState` uses)
  - `submitGuess(db, playerId, carId, guess, now?)`: unchanged signature; accepts approved cars of either mode; the
    replaced-car check, "finished" and results use the car's own mode.

- [ ] **Step 1: Write the failing tests** in `describe('zor mode')` (regular + zor seeded on `date` unless noted):
  - `zor state sends photos only`: `getTodayState(db, p, now, 'zor')` → `live`, `mode: 'zor'`, cars are the 5 zor ids,
    each car's keys exactly `['id', 'photos', 'position']`, `mosaic: null`; `JSON.stringify(state)` contains none of
    `'Zor Araç'`, `'İstanbul'`, `'Kadıköy'`, any zor price.
  - `regular state is unchanged and says mode regular`: `getTodayState(db, p, now)` → `mode: 'regular'`, regular ids.
  - `a zor guess reveals the price and the title`: `submitGuess(db, p, zor[0], ZOR_PRICES[0], now)` → ok,
    `reveal.title === 'Zor Araç 1'`, `reveal.multiplier === 1`; the zor state then has that reveal.
  - `finishing one set does not finish the other`: p guesses all 5 zor → last `results` not null with
    `players: 1` and titles `Zor Araç 1..5`; `getTodayState(..., 'regular')` → `results: null`, `reveals: []`.
  - `zor ranks only against zor players`: a finishes zor exactly, b finishes zor at ×2, c finishes regular only →
    b's zor results `players: 2, rank: 2`.
  - `a replaced zor car keeps its guesses inside zor`: p guesses all zor; pull zor[4], insert a zor replacement at 5
    → p still finished in zor; `submitGuess(db, p, replacement, …)` → `not_found`; regular untouched.
  - `zor not_live with 4 zor cars`: regular 5 + zor 4 → `getTodayState(..., 'zor')` →
    `{ status: 'not_live', date, mode: 'zor' }`; `isSetLive(db, date, 'zor') === false`, `'regular'` → `true`.
  - Update existing `toEqual({ status: 'not_live', date })` expectations to include `mode: 'regular'`.

- [ ] **Step 2: Run to verify they fail** — `npx vitest run tests/server/game.test.ts -t "zor mode"` → FAIL.

- [ ] **Step 3: Implement**
  - `loadDayCars(db, date, mode)`; `getTodayState` and `hasFinishedDay` / `getDayResults` pass the mode;
    `day_score_stats` gets `p_mode: mode`.
  - Zor cars go out through `toPhotoCar` (`{ id, position, photos }`); regular through `toPublicCar`.
  - `buildReveal(db, carId, playerId, title)`: callers pass the title they already loaded (`submitGuess` selects
    `title` with the car; `getTodayState` has it on the row).
  - `submitGuess`: drop the step-0 `mode !== 'regular'` refusal; the replaced-car query uses `.eq('mode', car.mode)`.

- [ ] **Step 4: Run** `npx vitest run tests/server/game.test.ts tests/api/guess.test.ts tests/api/oyna-page.test.ts`
  → PASS. Then `npx tsc --noEmit` → no errors (components compile against the new types; fix call sites minimally).

- [ ] **Step 5: Commit** — `feat(game): the game server plays regular or zor`

---

### Task 2: Admin data per mode

**Files:**
- Modify: `src/server/admin/cars.ts`, `src/app/api/admin/cars/[id]/route.ts` (`KEYS` gets `'mode'`)
- Test: `tests/server/admin-cars.test.ts`, `tests/api/admin-car-routes.test.ts`

**Interfaces:**
- Produces:
  - `CarPatch` gains `mode: Mode`; `UpdateError` gains `'invalid_mode'` (422 in the route).
  - `UpcomingDay = { date: string; filled: number; live: boolean; zorFilled: number; zorLive: boolean }`.
  - `ScheduledCar` gains `mode: Mode`; `getCarForEdit` result gains `mode: Mode`.

- [ ] **Step 1: Write the failing tests**
  - `updateCar` `moves a draft to zor and back`: `{ mode: 'zor' }` → ok, row mode `'zor'`; `{ mode: 'regular' }` → ok.
  - `rejects an unknown mode`: `{ mode: 'hard' }` → `{ ok: false, error: 'invalid_mode' }`.
  - `a mode change is a slot change`: approved car on today's date → `{ mode: 'zor' }` → `slot_locked`; future
    approved car with a guess → `slot_locked`.
  - `slot_taken in the target mode`: zor holder at `('2030-03-01', 2)`, regular draft at the same slot →
    `{ mode: 'zor' }` → `slot_taken` naming the zor holder.
  - `listUpcoming` `counts both modes`: regular 5 + zor 3 on a day → `{ filled: 5, live: true, zorFilled: 3, zorLive: false }`.
  - `listScheduledCars` and `getCarForEdit` include `mode`.
  - Route: PATCH `{ mode: 'hard' }` → 422.
  - Update the step-0 test `listUpcoming counts regular cars only` to the new shape.

- [ ] **Step 2: Run to verify they fail** — `npx vitest run tests/server/admin-cars.test.ts tests/api/admin-car-routes.test.ts` → FAIL.

- [ ] **Step 3: Implement**: validate `mode`; `slotChanges` also true when the mode changes; the update writes `mode`;
  `listUpcoming` counts per mode (one query, split in code); selects include `mode`.

- [ ] **Step 4: Run** the same command plus `tests/api/admin-cars.test.ts` → PASS.

- [ ] **Step 5: Commit** — `feat(admin): cars can be marked zor; day counts per mode`

---

### Task 3: Admin screens — Normal/Zor choice and two rows per day

**Files:**
- Modify: `src/components/admin/CarEditor.tsx`, `src/components/admin/Schedule.tsx`, `src/lib/strings.ts`
  (`admin.modeLabel: "Oyun"`, `admin.modeRegular: "Normal"`, `admin.modeZor: "Zor"`)
- Test: `tests/components/careditor.test.tsx`, `tests/components/schedule.test.tsx`

**Interfaces:** Consumes Task 2's `mode` fields and `UpcomingDay`.

- [ ] **Step 1: Write the failing tests**
  - CarEditor: a `<select>` labelled "Oyun" with options Normal/Zor shows the car's mode, is disabled when
    `slotLocked`, and a change sends `mode` in the PATCH body (only when changed).
  - Schedule: a day shows `5/5` and `Zor 3/5`; the day's cars are listed under "Normal" and "Zor" sub-headings; the
    live highlight needs the regular set (as today).

- [ ] **Step 2: Run to verify they fail** — `npx vitest run tests/components/careditor.test.tsx tests/components/schedule.test.tsx` → FAIL.

- [ ] **Step 3: Implement** next to the existing date/position inputs and day rows.

- [ ] **Step 4: Run** the same command → PASS.

- [ ] **Step 5: Commit** — `feat(admin): Normal/Zor choice and zor slots in the schedule`

---

### Task 4: Share text and strings for zor

**Files:**
- Modify: `src/lib/share.ts`, `src/lib/strings.ts`, `src/components/game/ShareButton.tsx`
- Test: `tests/lib/share.test.ts`

**Interfaces:**
- Produces: `shareText(date, results, siteUrl, mode: Mode = 'regular')`; `ShareButton` prop `mode?: Mode`;
  strings `zorDoorTitle` (Z1), `zorDoorSub` (Z2), `zorNone` (Z3), `zorTag` (Z4), `zorHint` (Z5), `zorResultsLink` (Z6).

- [ ] **Step 1: Write the failing test** `zor share text names the mode`: first line is
  `🚗 ¿Kaça Gider? Zor · 07.12.2026 · Yarış #NN` (NN from `raceNumber('2026-12-07')`); other lines as regular.

- [ ] **Step 2: Run** `npx vitest run tests/lib/share.test.ts` → FAIL.

- [ ] **Step 3: Implement** (insert `strings.zorTag` after the app name only for zor).

- [ ] **Step 4: Run** → PASS. **Step 5: Commit** — `feat(share): zor share text`

---

### Task 5: The `/zor` game

**Files:**
- Create: `src/app/zor/page.tsx` (mirrors `src/app/oyna/page.tsx`, calls `getTodayState(..., 'zor')`, not live →
  `redirect('/')`, renders `<Game key={`${state.date}-zor`} …>` so client state is per date and mode), `src/components/game/PhotoOnlyView.tsx` (PhotoGallery + hint `strings.zorHint` + children for the
  GuessBox, current dark style)
- Modify: `src/app/oyna/page.tsx` (passes `zorOpen={await isSetLive(db, date, 'zor')}`), `Game.tsx` (takes
  `zorOpen?: boolean`; picks `PhotoOnlyView` when `mode === 'zor'`; passes mode on), `TopBar.tsx` (prop
  `tag?: string`, shown next to the label), `RevealView.tsx` (prop `title?: string`, shown at the top when given),
  `ResultsView.tsx` (props `mode?: Mode`, `zorOpen?: boolean`; zor tag by the score label; share with mode; link
  `strings.zorResultsLink` to `/zor` only when `mode === 'regular' && zorOpen` and the zor set is not finished — use
  `zorOpen` as passed; the page decides)
- Test: `tests/api/zor-page.test.ts` (pattern of `oyna-page.test.ts`), `tests/components/game.test.tsx`,
  `tests/components/topbar.test.tsx`, `tests/components/reveal.test.tsx`

**Interfaces:** Consumes Task 1 (`TodayState.mode`, `PhotoCar`, `CarReveal.title`, `isSetLive`) and Task 4
(`ShareButton` `mode`, strings).

- [ ] **Step 1: Write the failing tests**
  - zor page: not live → `redirect('/')`; live → renders, and `getTodayState` was called with mode `'zor'`.
  - Game (zor state, 1 car unguessed): no car title or details table rendered; gallery and hint visible; top bar
    shows "Zor" and "Araba 1 / 5"; after a mocked guess response the reveal shows the title.
  - Game (regular finished, `zorOpen`): link "Daha zoruna var mısın? →" to `/zor`; without `zorOpen` no link;
    in zor results no such link.
  - TopBar renders `tag`; RevealView renders `title` only when given.

- [ ] **Step 2: Run to verify they fail** — `npx vitest run tests/api/zor-page.test.ts tests/components` → FAIL.

- [ ] **Step 3: Implement** as listed under Files.

- [ ] **Step 4: Run** `npx vitest run tests/api tests/components` → PASS.

- [ ] **Step 5: Commit** — `feat(zor): the photo-only zor game at /zor`

---

### Task 6: The Zor door on the start screen

**Files:**
- Create: `src/lib/zorDoor.ts` — `type ZorDoor = { status: 'none' } | { status: 'open' } | { status: 'progress'; done: number; total: number } | { status: 'finished'; score: number }`;
  `zorDoor(state: TodayState): ZorDoor` (not live → none; results → finished; reveals > 0 → progress; else open)
- Modify: `src/app/page.tsx` (loads the zor state too, passes `zor={zorDoor(zorState)}`), `StartScreen.tsx` (prop
  `zor: ZorDoor`; a secondary door under every live state of the main game, and under "Galeri Toplanıyor" too;
  `none` → dimmed, not a link, `strings.zorNone`; otherwise a link to `/zor` with title/sub, or "3 / 5", or the score
  via `formatMultiplier`)
- Test: `tests/lib/zorDoor.test.ts`, `tests/components/startscreen.test.tsx`

**Interfaces:** Consumes Task 1 states, Task 4 strings. Produces `zorDoor`, `ZorDoor`.

- [ ] **Step 1: Write the failing tests**: `zorDoor` for the four states; StartScreen renders each door state
  (link to `/zor` with "Zor mod" + "sadece foto"; "3 / 5"; "×1,62"; "Bugün zor mod yok" not a link) and still fits the
  existing tests.

- [ ] **Step 2: Run** `npx vitest run tests/lib/zorDoor.test.ts tests/components/startscreen.test.tsx` → FAIL.

- [ ] **Step 3: Implement.** **Step 4: Run** → PASS. **Step 5: Commit** — `feat(start): Zor mod door`

---

### Task 7: End-to-end zor play

**Files:**
- Modify: `supabase/seed.sql` (5 zor cars for today, `mode = 'zor'`, titles `Zor Araç 1..5`, same fake photos and
  made-up prices as the regular seed — never real listing data), `e2e/play.spec.ts`

- [ ] **Step 1: Write the e2e test** `play the zor set from the start screen`: `/` → click the "Zor mod" door →
  URL `/zor`, "Araba 1 / 5" and "Zor" visible, no "Marka" row; guess 5 cars (answer card shows "Zor Araç N" each
  time) → results visible with the "Zor" tag; reload keeps results; back on `/` the door shows a score.

- [ ] **Step 2: Run** `npx supabase db reset && npm run e2e` → the new test FAILS until the seed exists, then PASSES
  with the seed; the existing tests still PASS.

- [ ] **Step 3: Commit** — `test(e2e): play the zor set`

---

### Task 8: Checks, notes, preview

- [ ] **Step 1: Full checks** (Global Constraints commands) → both exit `0`.
- [ ] **Step 2: Notes**: NEXT-STEPS Chat 13 gets step 1 (what's in, the `/zor` route, how to add zor cars, v0 Prompts
  7–8 waiting for the owner's design). Build-log gets the rulings.
- [ ] **Step 3: Push branch `zor-step1`** (no migration). On the preview the owner marks 5 cars Zor for today in the
  preview's admin page and plays `/zor`. The live site ignores them (step 0).
- [ ] **Step 4: Go live only on the owner's explicit "go live"** (merge into `main`).
- [ ] **Later, separate:** port the owner's v0 design branch (Prompts 7–8) onto `StartScreen`, `PhotoOnlyView`,
  `TopBar`, `RevealView`, `ResultsView`, as-is.
