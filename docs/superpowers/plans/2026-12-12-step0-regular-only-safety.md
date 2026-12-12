# Step 0 — "regular only" safety release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every car gets a `mode` label (`regular` or `zor`). The live game, its scoring, the mosaic and the admin day
counts read only `regular` cars, so zor cars can later sit in the live database without touching the live game.
Players see no change.

**Architecture:** Migration 0008 adds `cars.mode` (default `regular`), makes the slot index per mode, and gives
`day_scores` / `day_score_stats` a mode argument that defaults to `regular`, so calls without it keep today's results.
The server code filters every by-date car read to `mode = 'regular'`. No zor UI. Step 1 (zor mod) and step 2 (archive)
get their own plans after this is live.

**Tech Stack:** Next.js 16.5 (read `node_modules/next/dist/docs/` before touching Next APIs; none expected here),
Supabase Postgres + supabase-js, Vitest against the local Supabase stack, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-12-hard-mode-and-archive-design.md` (§5.3 data, §7 step 0).

## Global Constraints

- Column name `mode`, type `text not null default 'regular'`, check `mode in ('regular','zor')`. Existing rows become
  `regular`.
- Slot index keeps the name `cars_slot` (admin code detects slot clashes by that name): unique on
  `(play_date, mode, position) where play_date is not null and status <> 'pulled'`.
- Calls without a mode (`day_scores(d)`, `day_score_stats(d, p_player)`, named-argument RPCs from the currently live
  code) must return exactly what they return today.
- Migration 0008 is pushed to the live database BEFORE this code goes live (`npx supabase db push --remote`), and only
  after the owner's explicit yes. No zor car may be approved until this code is live.
- Players see no change. No new strings, no UI changes.
- Never commit real listing data, photos or secrets. Commits use the repo's configured email and end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Checks before every push: `npm run lint && npx supabase db reset && npm test && npm run build`, then
  `npx supabase db reset && npm run e2e`; logs to `.superpowers/checks.log` and `.superpowers/e2e.log`.

## Review Focus

1. A zor car approved for **today** at the same positions 1–5: the regular game still shows exactly its 5 regular cars,
   stays live, and scores players over regular cars only (Task 2 test "ignores zor cars of the same day").
2. A zor car alone (no regular cars) for today: the regular game stays `not_live` (Task 2 test).
3. A guess posted for a zor car's id through `/api/guess`: refused as `not_found`, nothing stored (Task 2 test).
4. A zor car pulled and replaced: never makes a regular slot look "replaced" or blocks a regular player's guess
   (Task 2 test "a pulled zor car does not lock the regular slot").
5. Admin: a zor car in slot 1 does not make day `filled` count 6 or block a regular car from slot 1 (Task 4 tests).

---

### Task 1: Migration 0008 — `mode` column, per-mode slots, mode-aware scoring

**Files:**
- Create: `supabase/migrations/0008_car_mode.sql`
- Modify: `tests/helpers/db.ts` (`seedDay` gets a `mode` option)
- Test: `tests/server/game.test.ts` (new `describe('car mode (migration 0008)')`)

**Interfaces:**
- Produces: column `cars.mode`; SQL `day_scores(d date, p_mode text default 'regular')`,
  `day_score_stats(d date, p_player uuid, p_mode text default 'regular')`, same return columns as today;
  `seedDay(db, date, prices, opts: { status?: ('approved'|'pulled')[]; mode?: 'regular' | 'zor' })`.

- [ ] **Step 1: Add `mode` to `seedDay` opts** (inserted on every row when given; omitted otherwise so the default
  applies). Zor rows get titles `Zor Araç ${i + 1}` so tests can tell the sets apart; regular titles stay
  `Test Araç ${i + 1}`.

- [ ] **Step 2: Write the failing tests** in `describe('car mode (migration 0008)')`:
  - `existing-style insert gets mode regular`: `seedDay(db, date, PRICES)` then select `mode` → all `'regular'`.
  - `rejects an unknown mode`: insert `{ status: 'draft', mode: 'hard' }` → error, code `23514`.
  - `a regular and a zor car may share day and position, two of one mode may not`: seed regular day, seed zor day at
    same date → ok; insert a second approved regular car at `(date, 1)` → error code `23505`, message contains
    `cars_slot`.
  - `day_scores without a mode counts regular cars only`: seed regular day + zor day; player A guesses all 5 regular
    (insert rows), player B guesses all 5 zor. `rpc('day_scores', { d: date })` → only A.
    `rpc('day_scores', { d: date, p_mode: 'zor' })` → only B.
  - `day_score_stats without a mode matches today's call shape`: same data;
    `rpc('day_score_stats', { d: date, p_player: A })` → `players: 1`, score of A;
    with `p_mode: 'zor'` for B → `players: 1`; for A with `p_mode: 'zor'` → `score: null`.

- [ ] **Step 3: Run to verify they fail**

  Run: `npx supabase db reset && npx vitest run tests/server/game.test.ts -t "car mode"`
  Expected: FAIL (column `mode` does not exist).

- [ ] **Step 4: Write `0008_car_mode.sql`**
  - `alter table cars add column mode text not null default 'regular' check (mode in ('regular','zor'));`
  - `drop index cars_slot;` then recreate `cars_slot` per Global Constraints.
  - `drop function day_score_stats(date, uuid); drop function day_scores(date);` then recreate both with the trailing
    `p_mode text default 'regular'` argument. `day_scores` is migration 0007's body with `and c.mode = p_mode` added to
    both `slots` and `slot_cars`; `day_score_stats` is 0002's body calling `day_scores(d, p_mode)`. (Drop-then-create,
    not an overload: an overload plus a defaulted argument makes `day_scores(d)` ambiguous.)
  - `revoke execute ... from public, anon, authenticated` on both new functions (0002 did this for
    `day_score_stats`; the server uses the service role).
  - Header comment: what it does, and "DEPLOY ORDER: push BEFORE the code".

- [ ] **Step 5: Run to verify they pass, plus the whole game suite**

  Run: `npx supabase db reset && npx vitest run tests/server/game.test.ts`
  Expected: PASS, including the existing `day_score_stats … equal binCounts` and replaced-car tests (proof that calls
  without a mode are unchanged).

- [ ] **Step 6: Commit** — `feat(db): cars get a regular/zor mode; scoring defaults to regular`

---

### Task 2: The game reads regular cars only

**Files:**
- Modify: `src/server/game.ts` (`loadDayCars`, `submitGuess`, the `day_score_stats` RPC call)
- Test: `tests/server/game.test.ts` (new `describe('zor cars in the database (step 0)')`)

**Interfaces:**
- Consumes: Task 1's `cars.mode`, `seedDay(..., { mode })`.
- Produces: no signature changes. `getTodayState`, `submitGuess`, `getDayResults` behave as today for regular cars and
  ignore zor cars.

- [ ] **Step 1: Write the failing tests**
  - `ignores zor cars of the same day`: regular day + zor day at `date`. `getTodayState(db, p, now)` → `live`, `cars`
    ids equal the regular ids, mosaic not null. Player guesses the 5 regular cars → `results.perCar` titles are the
    regular ones, `results.players === 1`.
  - `stays not_live with only zor cars`: zor day only → `{ status: 'not_live', date }`.
  - `refuses a guess on a zor car`: zor day + regular day; `submitGuess(db, p, zorIds[0], 1_000_000, now)` →
    `{ ok: false, error: 'not_found' }`; `guesses` count for that car is 0.
  - `a pulled zor car does not lock the regular slot`: regular day + zor day; insert a guess by `p` on `zorIds[0]`
    directly; pull `zorIds[0]`. `submitGuess(db, p, regIds[0], PRICES[0], now)` → `ok: true`.

- [ ] **Step 2: Run to verify they fail**

  Run: `npx vitest run tests/server/game.test.ts -t "zor cars in the database"`
  Expected: FAIL (10 cars listed; zor guess accepted).

- [ ] **Step 3: Implement**
  - `loadDayCars`: add `.eq('mode', 'regular')`.
  - `submitGuess`: select `mode` with the car; `car.mode !== 'regular'` → `not_found` (same branch as not approved);
    add `.eq('mode', 'regular')` to the replaced-car query.
  - `getDayResults`: pass `p_mode: 'regular'` to `day_score_stats` (explicit, so step 1 only has to thread a value).

- [ ] **Step 4: Run the game suite**

  Run: `npx vitest run tests/server/game.test.ts tests/api/guess.test.ts tests/api/oyna-page.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit** — `feat(game): the daily game reads regular cars only`

---

### Task 3: The mosaic uses regular cars only

**Files:**
- Modify: `src/server/mosaic/build.ts` (`loadMosaicDays`)
- Test: `tests/server/mosaic-build.test.ts`

**Interfaces:**
- Consumes: Task 1. Produces: no signature changes.

- [ ] **Step 1: Write the failing test** `a zor set on the same day does not change the mosaic`: regular day →
  `fingerprint((await loadMosaicDay(db, date)).cars)` = `fpBefore`; add a zor day at `date` → `loadMosaicDay` returns
  the same 5 car ids, `complete: true`, same fingerprint.

- [ ] **Step 2: Run to verify it fails**

  Run: `npx vitest run tests/server/mosaic-build.test.ts -t "zor set"`
  Expected: FAIL (10 cars).

- [ ] **Step 3: Implement** — `.eq('mode', 'regular')` in `loadMosaicDays`.

- [ ] **Step 4: Run** `npx vitest run tests/server/mosaic-build.test.ts tests/server/mosaic-refresh.test.ts` → PASS.

- [ ] **Step 5: Commit** — `feat(mosaic): built from regular cars only`

---

### Task 4: Admin day counts and slot clashes per mode

**Files:**
- Modify: `src/server/admin/cars.ts` (`listUpcoming`; `updateCar` blocker lookup)
- Test: `tests/server/admin-cars.test.ts`

**Interfaces:**
- Consumes: Task 1. Produces: no signature changes (`UpcomingDay` unchanged; per-mode rows are step 1).

- [ ] **Step 1: Write the failing tests**
  - In `listUpcoming`: `counts regular cars only`: regular 5 on `2026-12-07` + zor 5 on the same day + zor 2 on
    `2026-12-08` → `[{ '2026-12-07', filled: 5, live: true }, { '2026-12-08', filled: 0, live: false }, …]`.
  - In `updateCar`: `a zor car in the same slot does not block a regular draft`: zor car at `('2030-02-20', 1)` via
    `seedDay(..., { mode: 'zor' })`; regular draft → `updateCar(db, b, { playDate: '2030-02-20', position: 1 })` →
    `{ ok: true }`.
  - In `updateCar`: `names the blocker of the same mode`: regular holder + zor car in `('2030-02-21', 1)`; regular draft
    moved there → `slot_taken` with the regular holder's id and title.

- [ ] **Step 2: Run to verify they fail**

  Run: `npx vitest run tests/server/admin-cars.test.ts -t "regular cars only|zor car in the same slot|same mode"`
  Expected: FAIL.

- [ ] **Step 3: Implement**
  - `listUpcoming`: `.eq('mode', 'regular')`.
  - `updateCar`: read `mode` with the car (the `found` select); the blocker lookup adds `.eq('mode', car.mode)`.

- [ ] **Step 4: Run** `npx vitest run tests/server/admin-cars.test.ts tests/api/admin-cars.test.ts tests/api/admin-car-routes.test.ts` → PASS.

- [ ] **Step 5: Commit** — `feat(admin): day counts and slot clashes are per mode`

---

### Task 5: Full checks, notes, preview

**Files:**
- Modify: `NEXT-STEPS.md` (new "Chat 13" section on top of the Chat 12 one; "Where things stand")
- Modify: `docs/superpowers/build-log.md` (one line per ruling made while building)

- [ ] **Step 1: Sweep for missed by-date reads**

  Run: `grep -rn "play_date" src --include=*.ts --include=*.tsx`
  Expected: every player-facing or mosaic read of a day's cars filters `mode`. Cleanup (`src/server/cleanup.ts`) and
  `src/server/mosaic/refresh.ts` stay as they are (by date for all modes is right there).

- [ ] **Step 2: Full checks**

  Run: `(npm run lint && npx supabase db reset && npm test && npm run build) > .superpowers/checks.log 2>&1; echo $?`
  then `(npx supabase db reset && npm run e2e) > .superpowers/e2e.log 2>&1; echo $?`
  Expected: `0` and `0`.

- [ ] **Step 3: Write the notes.** NEXT-STEPS Chat 13: what step 0 is, that zor and archive follow (spec + this plan),
  and the DEPLOY ORDER in plain words: (1) owner says go live, (2) `npx supabase db push --remote --dry-run` lists only
  `0008`, then `npx supabase db push --remote`, (3) merge to `main`, (4) only after that may zor cars be approved.

- [ ] **Step 4: Commit and push a preview branch** `zor-step0` (from `main`) — the preview runs the new code against
  the live database, which does not have 0008 yet. Before pushing, ask the owner whether to push 0008 to the live
  database first (safe for the live site: old code + 0008 works, Task 1's tests prove calls without a mode are
  unchanged), because the preview's code needs the `mode` column to work.

- [ ] **Step 5: Go live only on the owner's explicit "go live"**, in the order of Step 3.
