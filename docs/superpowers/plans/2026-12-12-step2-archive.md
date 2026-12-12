# Step 2 — Geçmiş günler (past-days archive) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players can play the last 30 days' regular and zor sets they missed, once each. Their scores are compared with that day's players, and that day's own results never change.

**Architecture:** Migration 0009 adds a separate `late_guesses` table. Two new SQL functions compare a late guess, and a late day score, with that day's on-day guesses. The on-day functions never read the new table. A new `src/server/archive.ts` builds a past day's state, the shelf and late guesses, reusing the game's day logic (exported from `src/server/game.ts`). The UI reuses `Game` with a `past` flag, through new routes `/gecmis`, `/gecmis/[date]` and `/gecmis/[date]/zor`, and a new `/api/late-guess`. The home page gets a "Geçmiş günler" door.

**Tech Stack:** Next.js 16.5 App Router (breaking changes: read `node_modules/next/dist/docs/` before touching Next APIs, especially dynamic route `params`), React 19, Tailwind 4, Supabase Postgres + supabase-js (service role), Vitest against local Supabase, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-hard-mode-and-archive-design.md` §6 (archive), §7 (release order), §8 (design work).

## Global Constraints

- Archive window: Istanbul dates `today − 30 … today − 1` (photos are purged when `play_date < today − 30`, `src/server/cleanup.ts`). Today and earlier than `today − 30` are closed.
- A past (day, set) is open when its 5 positions are held by approved or pulled cars, computed from the cars as they are now (the same rule as `holdsFivePositions`). A car pulled after its day and not replaced leaves the day playable with the cars left.
- **Separation:** late guesses live only in `late_guesses`. `day_scores`, `day_score_stats`, `car_guess_stats`, the mosaic and anything else that computes on-day results never read it.
- Each past (day, set) is playable once per player. A slot the player guessed on the day (including on a pulled car of that slot) keeps that guess, and the archive asks only for the missing slots. A day finished on the day shows its stored result (`getDayResults`).
- A late guess is refused when: the car is not approved; its date is outside the window; the set was not live that day; or the player already has a guess for that slot (on-day or late, including on a replaced car of that slot). A retry of the same car's late guess is first-write-wins and returns the stored reveal.
- The price lock (migration 0004 trigger) also counts `late_guesses`.
- No price, title or listing text leaves the server for an unguessed car. A zor past day sends only `{ id, position, photos }` before a guess, as on the day.
- Migration 0009 is pushed to the live database **before** the preview: the live code never reads `late_guesses`, and the price-lock function keeps its signature. Previews use the LIVE database.
- New SQL functions: `revoke execute … from public, anon, authenticated;` plus an explicit `grant execute … to service_role;` (as 0008).
- Arial only; dark game screens (#0e0838 page, #1e1b4b / #221d5c cards, indigo-600 and yellow-400 accents, ink #1e1b4b); no Tailwind utility names (`outline`, `grid`, …) as SVG class names; all Turkish UI text in `src/lib/strings.ts` and listed in `docs/text-review.md` (the owner writes or approves the final wording).
- Checks before every push: `npm run lint && npx supabase db reset && npm test && npm run build`, then `npx supabase db reset && npm run e2e`; logs to `.superpowers/`.
- Commits: repo email (163852946+torge01@users.noreply.github.com), message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Late guesses leak into a day's own results.** After late play, that day's `day_score_stats`, `car_guess_stats`, the mosaic and the regular `getDayResults` for on-day players must be byte-for-byte unchanged. (Task 1 test "late guesses never change on-day stats"; Task 2 test "late play leaves that day's results alone".)
2. **Window edges at Istanbul midnight.** `today − 30` is open and `today − 31` closed. Today's cars are refused by the late route. A page loaded before midnight and submitted after gets 409 and is sent back to the shelf. (Task 2 tests "window edges".)
3. **Partly played days.** On-day guesses count for their slots and cannot be re-guessed (including a guess on a pulled car of the slot). The final score combines both. (Task 1 "combines on-day and late per slot"; Task 2 "partly played day".)
4. **A car pulled after its day, not replaced.** The day stays open with 4 cars, and the shelf shows `/ 4`. (Task 2 "pulled after its day"; Task 3 "shelf counts 4".)
5. **Price leaks on past pages.** No price, and no zor title, before a guess; the shelf sends no titles or prices. (Task 2 "no price before a guess"; Task 3 "shelf has no titles or prices".)

---

### Task 1: Migration 0009 — late guesses and archive comparisons

**Files:**
- Create: `supabase/migrations/0009_late_guesses.sql`
- Modify: `tests/helpers/db.ts` (`resetDb` also clears `late_guesses`, before `cars`)
- Test: `tests/server/archive-sql.test.ts`

**Interfaces:**
- Produces (SQL, called with named args via `db.rpc`):
  - table `late_guesses (player_id uuid, car_id uuid → cars on delete cascade, guess bigint > 0, multiplier float8 >= 1, created_at timestamptz default now(), primary key (player_id, car_id))`, index on `car_id`, RLS enabled with no policies.
  - `late_car_guess_stats(p_car uuid, p_player uuid)`: same columns as `car_guess_stats` (`price, guess, multiplier, total, bins int[40], others, others_worse, guesses bigint[]`). "Me" is the player's **late** guess. The others are that car's on-day guesses by other players. No row when the player has no late guess for the car.
  - `archive_day_score_stats(d date, p_player uuid, p_mode text default 'regular')`: same columns as `day_score_stats` (`score, players, worse, bins int[30]`). `score` is the player's combined score (on-day + late guesses, one per slot, same slot rule as `day_scores`), or null when a slot is missing. `players` is the on-day finishers other than the player, plus 1 when `score` is not null. `worse` is the on-day finishers with a strictly larger score. `bins` covers those same rows (the player included).
  - `cars_guard_price()` replaced: raises `price_locked` when a guess **or a late guess** exists.

- [ ] **Step 1: Write the failing tests** in `tests/server/archive-sql.test.ts` (`// @vitest-environment node`, `testDb`, `resetDb`, `seedDay` as in `tests/server/game.test.ts`; insert `guesses` / `late_guesses` rows directly with `multiplier(guess, price)` from `@/lib/scoring`; date `'2026-12-10'`):
  - `late guesses never change on-day stats`: two on-day players guess all 5 cars. Capture `day_score_stats(d, p1)` and `car_guess_stats(car1, p1)`. A third player adds late guesses on all 5. Both rpc results `toEqual` the captured ones, and `day_scores` still returns 2 rows.
  - `late_car_guess_stats ranks my late guess among the on-day guesses`: 3 on-day players with multipliers 1.05, 1.4 and 2.2, and my late guess at multiplier ~1.2. Expect `total 4`, `others 3`, `others_worse 2`, `sum(bins) 4`, and `guesses` of length 4.
  - `late_car_guess_stats has no row without a late guess`: the player has only an on-day guess, so `maybeSingle()` data is null.
  - `archive_day_score_stats combines on-day and late per slot`: my on-day guesses on cars 1–2 and late on 3–5. Expect `score ≈ dailyScore(all five multipliers)` (`@/lib/scoring`) within 1e-9. With 2 on-day finishers (one better, one worse): `players 3`, `worse 1`.
  - `archive_day_score_stats: null score while a slot is missing`: 4 slots guessed. Expect `score null` and `players` = on-day finisher count.
  - `archive_day_score_stats: nobody finished on the day`: only my late guesses. Expect `players 1`, `worse 0`, `sum(bins) 1`.
  - `archive_day_score_stats keeps an on-day guess on a pulled car for its slot`: the day has car 3 pulled plus a replacement at position 3 (insert a pulled row and an approved row at position 3). I guessed the pulled car 3 on the day and the other 4 cars late. The score uses the pulled car's multiplier.
  - `archive_day_score_stats per set`: a zor set on the same date with my late zor guesses does not change the regular call, and `p_mode: 'zor'` scores only zor.
  - `price lock counts late guesses`: a car with only a late guess. `db.from('cars').update({ price: 1 }).eq('id', car)` errors with a message containing `price_locked`.

- [ ] **Step 2: Run to verify they fail**
Run: `npx supabase db reset && npx vitest run tests/server/archive-sql.test.ts`
Expected: FAIL (relation `late_guesses` / functions do not exist).

- [ ] **Step 3: Write `supabase/migrations/0009_late_guesses.sql`**
Header comment: what it is, that on-day functions never read `late_guesses`, and DEPLOY ORDER (push before the archive code; the live code never touches the new table). Table, index and RLS as in Interfaces. `late_car_guess_stats` is 0005's `car_guess_stats` body (40 bins, `log10(3)` axis) with these two CTEs changed:
```sql
  me as (select l.guess, l.multiplier from late_guesses l where l.car_id = p_car and l.player_id = p_player),
  g as (
    select g.player_id, g.guess, g.multiplier from guesses g where g.car_id = p_car and g.player_id <> p_player
    union all
    select p_player, me.guess, me.multiplier from me
  ),
  pos as (select g.player_id, g.guess, g.multiplier, <0005 bin expression> as bin from g cross join car),
```
`archive_day_score_stats`: `slots` and `slot_cars` exactly as 0008's `day_scores`, then:
```sql
  mine as (
    select g.car_id, g.multiplier, g.created_at from guesses g where g.player_id = p_player
    union all
    select l.car_id, l.multiplier, l.created_at from late_guesses l where l.player_id = p_player
  ),
  my_slots as (
    select distinct on (sc.position) sc.position, m.multiplier
    from mine m join slot_cars sc on sc.id = m.car_id
    order by sc.position, (sc.status = 'approved') desc, m.created_at
  ),
  my_score as (select exp(avg(ln(my_slots.multiplier))) as score from my_slots having count(*) = (select count(*) from slots)),
  s as (
    select ds.player_id, ds.score from day_scores(d, p_mode) ds where ds.player_id <> p_player
    union all
    select p_player, my_score.score from my_score
  )
```
Then the 0008 `day_score_stats` tail over `s` (30 bins, `ln(3)` axis), with `me` = `my_score`. `cars_guard_price` uses `create or replace`, keeps `set search_path = public`, and checks both tables. End with the revoke and grant lines for both new functions. Add `late_guesses` to `resetDb`.

- [ ] **Step 4: Run to verify they pass**
Run: `npx supabase db reset && npx vitest run tests/server/archive-sql.test.ts tests/server/game.test.ts`
Expected: PASS (game tests unchanged).

- [ ] **Step 5: Commit** `feat(db): late guesses and archive comparisons (0009)`

---

### Task 2: Past-day state and late guesses (server)

**Files:**
- Modify: `src/server/game.ts` (export helpers; no behaviour change)
- Create: `src/lib/archive.ts`, `src/server/archive.ts`
- Test: `tests/lib/archive.test.ts`, `tests/server/archive.test.ts`

**Interfaces:**
- Consumes: Task 1's `late_guesses`, `late_car_guess_stats`, `archive_day_score_stats`.
- Produces:
  - `src/lib/archive.ts`: `ARCHIVE_DAYS = 30`; `archiveWindow(now: Date): { from: string; to: string }` (`to = addDays(istanbulDate(now), -1)`, `from = addDays(istanbulDate(now), -30)`); `inArchive(date: string, now: Date): boolean` (`isCalendarDate(date) && from <= date && date <= to`).
  - `src/server/game.ts` exports, for archive use: `PublicCarRow`, `loadDayCars`, `holdsFivePositions`, `toPhotoCar`, `toPublicCar`, `getDayResults`, type `DayStatsRow`. Also `choosePlayerCars<T extends { id: string; status: string; position: number }>(dayCars: T[], mine: Set<string>): { cars: T[]; guessed: Set<string> }`: the pure part of `pickPlayerCars`, which now loads `mine` from `guesses` and calls it. `buildReveal(db, carId, playerId, title, fn: 'car_guess_stats' | 'late_car_guess_stats' = 'car_guess_stats')`. Also `dayResultsFrom(stats: DayStatsRow, cars, priceOf: Map<string, number>, guessOf: Map<string, { multiplier: number; guess: number }>): DayResults | null`: the shared tail of `getDayResults`.
  - `src/server/archive.ts`:
    - `getPastDayState(db: Db, playerId: string, date: string, mode: Mode, now?: Date): Promise<TodayState | null>`: null when the date is outside the window or the set was not live. Otherwise a `live` `TodayState` with `mosaic: null`. Cars come from `choosePlayerCars` over on-day ∪ late guess ids. A reveal uses `car_guess_stats` for on-day-guessed cars and `late_car_guess_stats` for late ones. When finished: `getDayResults` if every played car was guessed on the day, else `getPastDayResults`.
    - `getPastDayResults(db, playerId, date, mode): Promise<DayResults | null>`: `archive_day_score_stats` + `dayResultsFrom`, with guesses read from both tables.
    - `submitLateGuess(db, playerId, carId, guess, now?): Promise<{ ok: true; reveal: CarReveal; results: DayResults | null } | { ok: false; error: 'not_found' | 'not_open' | 'invalid_guess' }>`.

- [ ] **Step 1: Write the failing tests**
`tests/lib/archive.test.ts`: `archiveWindow(new Date('2026-12-12T09:00:00Z'))` → `{ from: '2026-11-12', to: '2026-12-11' }`. At `2026-12-11T21:30:00Z` (00:30 Istanbul on the 12th), same result. `inArchive` is true for `'2026-11-12'` and `'2026-12-11'`, and false for `'2026-11-11'`, `'2026-12-12'`, `'2026-02-30'` and `'x'`.
`tests/server/archive.test.ts` (now = `2026-12-12T09:00:00Z`, past date `'2026-12-10'`, `seedDay`, `resetDb`):
  - `window edges`: `getPastDayState` returns null for `'2026-12-12'` (today) and for `'2026-11-11'`, and is live for `'2026-11-12'`. `submitLateGuess` on a today car and on a `'2026-11-11'` car returns `not_open`.
  - `not live with 4 cars`: null.
  - `pulled after its day`: 5 cars, then car 2 set to `pulled`. Live with 4 cars, positions 1,3,4,5.
  - `no price before a guess`: `JSON.stringify(state)` contains none of the seeded prices. Zor past day: each car's keys are exactly `['id','photos','position']`.
  - `a late guess is stored apart and revealed among that day's guesses`: 2 on-day players on car 1. After `submitLateGuess`, `late_guesses` has the row and `guesses` has no row for the player. `reveal.histogram.total` is 3 and `reveal.rank` matches the place.
  - `late play leaves that day's results alone`: an on-day player's `getDayResults` for the date and `day_score_stats` are `toEqual` before and after another player late-plays all 5.
  - `same car twice returns the first reveal`: the second call with another guess returns the first `guess`, and there is 1 row.
  - `a slot guessed on the day is refused`: on-day guess on car 3, then `submitLateGuess(car3)` → `not_found`. Car 3 pulled after the player guessed it, replaced at position 3: `submitLateGuess(replacement)` → `not_found`.
  - `partly played day`: on-day guesses on cars 1–2. The state has 2 reveals and `results null`. After late guesses on 3–5, the last call's `results.score ≈ dailyScore(all five)`, `results.perCar` has 5 rows with prices, and `players` = on-day finishers + 1.
  - `finished on the day shows the stored result`: `getPastDayState(...).results` `toEqual` `getDayResults(db, p, date)`, and `submitLateGuess` on any of its cars → `not_found`.
  - `nobody played that day`: after 5 late guesses, `results.rank null` and `players 1`.
  - `invalid guess`: 0 and `MAX_GUESS + 1` → `invalid_guess`. A malformed id → `not_found`. A draft car → `not_found`.

- [ ] **Step 2: Run to verify they fail**
Run: `npx supabase db reset && npx vitest run tests/lib/archive.test.ts tests/server/archive.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement.** First do the `game.ts` export refactor with no behaviour change (run `tests/server/game.test.ts` green before moving on). Then `src/lib/archive.ts` and `src/server/archive.ts`. `submitLateGuess` order:
  1. uuid check;
  2. car (`id, status, mode, play_date, position, price, title`) approved with a date, else `not_found`;
  3. `inArchive`, else `not_open`;
  4. guess bounds, else `invalid_guess`;
  5. `holdsFivePositions(loadDayCars(date, mode))`, else `not_open`;
  6. slot check: ids of approved/pulled cars at `(play_date, mode, position)`. Any on-day guess by the player on them → `not_found`. Any late guess on a **different** id → `not_found`;
  7. upsert into `late_guesses` (`ignoreDuplicates`);
  8. reveal via `late_car_guess_stats`, results via the same finished check as `getPastDayState`.

- [ ] **Step 4: Run to verify they pass**
Run: `npx supabase db reset && npx vitest run tests/lib/archive.test.ts tests/server`
Expected: PASS.

- [ ] **Step 5: Commit** `feat(archive): play a past day on the server`

---

### Task 3: The shelf data

**Files:**
- Modify: `src/lib/types.ts`, `src/server/archive.ts`
- Test: `tests/server/archive.test.ts` (new `describe('getArchiveShelf')`)

**Interfaces:**
- Consumes: Task 2's `choosePlayerCars`, `holdsFivePositions`, `archiveWindow`.
- Produces: in `types.ts`, `ShelfSet = { status: 'open' } | { status: 'progress'; done: number; total: number } | { status: 'finished'; score: number }` and `ShelfDay = { date: string; regular: ShelfSet | null; zor: ShelfSet | null }` (null = that set was not live). `getArchiveShelf(db: Db, playerId: string, now?: Date): Promise<ShelfDay[]>` returns newest first, only days with at least one live set.

- [ ] **Step 1: Write the failing tests:**
  - `newest first, only live days, window only`: regular sets on 12-11, 12-09 and 11-11 (outside), plus 4 cars on 12-10. Expect dates `['2026-12-11','2026-12-09']`, each with `regular {status:'open'}` and `zor null`.
  - `zor set appears beside regular`: a zor set on 12-11 → `zor {status:'open'}`.
  - `progress and finished`: 2 on-day guesses → `progress 2/5`. All 5 (mixed on-day + late) → `finished` with `score ≈ dailyScore(...)`.
  - `shelf counts 4`: car pulled after its day → `progress` total 4 after one guess.
  - `shelf has no titles or prices`: `JSON.stringify(shelf)` contains no seeded title and no seeded price.

- [ ] **Step 2: Run to verify they fail.** Run: `npx vitest run tests/server/archive.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `getArchiveShelf`.**
  1. One cars query: `id, status, mode, play_date, position` (no titles, prices or photos), with `play_date` between `from` and `to` and status in approved/pulled.
  2. The player's guesses from each table, each one query with an inner embed filtered on the window: `select('car_id, multiplier, cars!inner(play_date)').eq('player_id', pid).gte('cars.play_date', from).lte('cars.play_date', to)`. Don't use a long `.in()` list.
  3. Group by `(play_date, mode)`. Keep only sets that pass `holdsFivePositions`, run them through `choosePlayerCars`, and score finished sets as `exp(mean(ln m))`.

- [ ] **Step 4: Run to verify they pass.** Same command, expected PASS.

- [ ] **Step 5: Commit** `feat(archive): the shelf of past days`

---

### Task 4: `/api/late-guess`

**Files:**
- Create: `src/app/api/late-guess/route.ts`
- Test: `tests/api/late-guess.test.ts` (pattern: `tests/api/guess.test.ts`)

**Interfaces:**
- Consumes: `submitLateGuess`.
- Produces: `POST /api/late-guess` with body `{ carId: string, guess: number }`. Responses: 200 `{ reveal, results }`; 400 `invalid_guess`; 401 without a valid `pid`; 404 `not_found`; 409 `not_open`. It has the same body checks as `/api/guess` (copy its shape; status map `{ invalid_guess: 400, not_found: 404, not_open: 409 }`).

- [ ] **Step 1: Write the failing tests:** 401 without the cookie, 400 on a bad body, 200 with a reveal for a past car, 409 for a today car, 404 for a malformed id.
- [ ] **Step 2: Run, expect FAIL.** `npx vitest run tests/api/late-guess.test.ts`
- [ ] **Step 3: Implement the route.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(api): late guesses`

---

### Task 5: Playing a past day (UI and pages)

**Files:**
- Modify: `src/lib/strings.ts`, `src/lib/share.ts`, `src/components/game/RankLine.tsx`, `TopBar.tsx`, `Game.tsx`, `RevealView.tsx`, `ResultsView.tsx`, `ShareButton.tsx`
- Create: `src/app/gecmis/[date]/page.tsx`, `src/app/gecmis/[date]/zor/page.tsx`
- Test: `tests/components/game.test.tsx`, `topbar.test.tsx`, `tests/lib/share.test.ts`, `tests/api/past-day-page.test.ts` (pattern: `tests/api/zor-page.test.ts`)

**Interfaces:**
- Consumes: `getPastDayState`, `/api/late-guess`.
- Produces:
  - Strings, used verbatim (placeholders the owner reviews):
    - `archiveTitle: "Geçmiş günler"`
    - `archiveDoorSub: "son 30 gün"`
    - `archiveEmpty: "Henüz geçmiş gün yok"`
    - `archivePlay: "Oyna"`
    - `archiveContinue: "Devam"`
    - `archiveRegular: "Normal"`
    - `archiveRankLine: "O gün oynasaydın {n} kişiden {rank}. olurdun"`
    - `archiveChartLabel: "O günün oyuncularına göre"`
    - `archiveShareTag: "Geçmiş gün"`
  - `RankLine` gets `template?: string` (default `strings.rankLine`).
  - `TopBar` gets `note?: string`: a small second line under the label (`text-[10px] font-semibold text-indigo-300`). With a tag and/or a note, the label column is a centered flex column: tag, label, note. Phones and `sm:` both stack when a note is present.
  - `Game` gets `past?: boolean`. When past, it posts to `/api/late-guess`. The guess and reveal top bars get `note = "{dd.mm.yyyy} · Yarış #NN"`. `RevealView` and `ResultsView` get `past`.
  - `RevealView` gets `past?: boolean`. Its rank line uses `archiveRankLine` when past.
  - `ResultsView` gets `past?: boolean`. When past: the rank pill uses `archiveRankLine`; the chart `aria-label` is `archiveChartLabel`; the countdown and the zor link are hidden; the right-hand button links to `/gecmis` with text `archiveTitle`, not to `/`.
  - `shareText(date, results, siteUrl, mode = 'regular', past = false)`: when past, the first line ends with ` · ${strings.archiveShareTag}`. `ShareButton` passes `past`.
  - Pages: `/gecmis/[date]` exports `PastDayGame({ date }: { date: string })` and `/gecmis/[date]/zor` exports `PastZorGame({ date }: { date: string })`. Each one: `await io()`, reads the pid cookie (NO_PLAYER fallback as `/zor`), calls `getPastDayState(db, pid, date, mode, new Date())`, and on null does `redirect('/gecmis')`. Otherwise it renders `<Game key={`past-${date}-${mode}`} initial={state} past />`. The default exports read `params` the way the Next 16 docs in `node_modules/next/dist/docs/` say (it's a Promise) and render inside `<Suspense>` as `/zor` does.

- [ ] **Step 1: Write the failing tests:**
  - topbar: `note` renders under the label, also together with a tag.
  - share: the past line is `🚗 ¿Kaça Gider? · 10.12.2026 · Yarış #01 · Geçmiş gün`, and for zor `🚗 ¿Kaça Gider? Zor · 10.12.2026 · Yarış #01 · Geçmiş gün`. Race number from `raceNumber`; check the expected `#NN` against `raceNumber('2026-12-10')`.
  - game, `describe('past day')`:
    - a guess posts to `/api/late-guess` (the mocked fetch's URL);
    - the guess screen shows the note `10.12.2026 · Yarış #01`;
    - past results show the text from `archiveRankLine` with numbers filled in, have no countdown title (`strings.countdownTitle` absent) and no `/zor` link even with `zorOpen`, and have a link to `/gecmis`;
    - a past reveal with a rank uses `archiveRankLine`.
  - page: null state → `redirect('/gecmis')`; a live state renders and calls `getPastDayState` with `(…, '2026-12-10', 'regular')`, and the zor page with `'zor'`.
- [ ] **Step 2: Run, expect FAIL.** `npx vitest run tests/components tests/lib/share.test.ts tests/api/past-day-page.test.ts`
- [ ] **Step 3: Implement.** Read the Next 16 docs on dynamic segments first.
- [ ] **Step 4: Run, expect PASS**, then `npm run build` (the new routes must build).
- [ ] **Step 5: Commit** `feat(archive): play a past day`

---

### Task 6: The shelf page and the home door

**Files:**
- Create: `src/app/gecmis/page.tsx`, `src/components/archive/ArchiveShelf.tsx`
- Modify: `src/components/game/StartScreen.tsx`
- Test: `tests/components/archive-shelf.test.tsx`, `tests/components/startscreen.test.tsx`, `tests/api/archive-page.test.ts`

**Interfaces:**
- Consumes: `getArchiveShelf`, `ShelfDay`, strings from Task 5, `strings.zorTag` and `HardModeTag` (`src/components/game/CautionSign.tsx`).
- Produces:
  - `ArchiveShelf({ days }: { days: ShelfDay[] })`: dark page under `<TopBar label={strings.archiveTitle} gear={null} />`. One card per day (`bg-panel rounded-3xl border border-hairline`) headed `dd.mm.yyyy · Yarış #NN`, with one row per live set:
    - Normal row: `strings.archiveRegular`, linking to `/gecmis/{date}`;
    - zor row: `HardModeTag` with `strings.zorTag`, linking to `/gecmis/{date}/zor`;
    - each row's right side: `archivePlay` (open), `"{archiveContinue} · {done} / {total}"` (progress), or `formatMultiplier(score)` in yellow-400 (finished; it still links, to the stored results).
    - No days: `archiveEmpty`.
    - Bottom link to `/` with `strings.anaSayfa`.
  - `/gecmis` page: `ArchivePage()` (io, cookie, `getArchiveShelf`) renders `ArchiveShelf`, Suspense as `/zor`.
  - StartScreen: under the Zor door, a quiet door link to `/gecmis`: the pre-red zor door look (`bg-white/10 text-white ring-1 ring-white/20 backdrop-blur-sm hover:bg-white/20`, height `h-10`), bold `archiveTitle` plus `archiveDoorSub` in indigo-100. It shows in every start-screen state.

- [ ] **Step 1: Write the failing tests:**
  - shelf: rows, links and texts for open, progress and finished, plus the empty text.
  - start screen: the `/gecmis` link with "Geçmiş günler" and "son 30 gün" appears in the live, finished and not-live states.
  - page: renders with the shelf from a mocked `getArchiveShelf`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(archive): the shelf page and its door`

---

### Task 7: End-to-end archive play

**Files:**
- Modify: `supabase/seed.sql`, `e2e/play.spec.ts`

- [ ] **Step 1: Write the failing e2e test** `play a past day from the archive`:
  1. Go to `/` and click the link named `/Geçmiş günler/`. Expect URL `/gecmis`.
  2. Expect yesterday's `dd.mm.yyyy · Yarış #NN`. Compute it in the test from the Istanbul date minus one day, using `formatDotDate` / `raceNumber` / `addDays` / `istanbulDate` imports as the file allows.
  3. Click that day's Normal row. Expect URL `/gecmis/<date>`, "Araba 1 / 5" and the note.
  4. Play 5 guesses: title `Dünkü Araç N` visible on the listing, then "İlan fiyatı" after each guess.
  5. On the results: "Eğlenceyi Yay", text containing `O gün oynasaydın`, and no "Yeni arabalara kalan süre". Run `noHorizontalScroll`.
  6. Reload: the results are still there.
  7. Go to `/gecmis`: the day's Normal row shows `×N,NN`.
- [ ] **Step 2: Run, expect FAIL** (no past day in the seed). `npx supabase db reset && npm run e2e`
- [ ] **Step 3: Seed.** Add yesterday's regular set (Istanbul date − 1, positions 1–5, titles `Dünkü Araç 1..5`, the same fake photos and made-up prices as today's seed). Add on-day guesses on all 5 from two fixed made-up player uuids, so a rank shows. Never use real listing data.
- [ ] **Step 4: Run, expect PASS** (all e2e tests, including the existing regular and zor tests).
- [ ] **Step 5: Commit** `test(e2e): play a past day`

---

### Task 8: Notes, design prompt, checks, preview

**Files:**
- Modify: `docs/text-review.md` (new "Geçmiş günler" table A1–A9 for the Task 5 strings), `docs/design-prompts.md` (Prompt 9: the shelf page and the past-day marks — top-bar note, results rank wording, "Geçmiş günler" back button; the home door comes from Prompt 7), `NEXT-STEPS.md` (Chat 13 step 2 section with DEPLOY ORDER: push 0009 to the live DB before the preview), `docs/superpowers/build-log.md`.

- [ ] **Step 1:** Write the notes above.
- [ ] **Step 2:** Run `npm run lint && npx supabase db reset && npm test && npm run build`, then `npx supabase db reset && npm run e2e`, with logs to `.superpowers/`. Expected: all green.
- [ ] **Step 3: Commit** `docs: Chat 13 step 2 archive notes`
- [ ] **Step 4 (owner's yes needed):** `npx supabase db push --remote --dry-run` must list only `0009_late_guesses.sql`. Then push it, push branch `archive-step2`, wait for the Vercel preview, and load `/gecmis` and a past day on the preview. Main only on the owner's explicit "go live".
