# Hard mode and past-days archive — design (2026-12-12)

Status: approved by the owner on 2026-12-12 (Chat 13 brainstorm). Three releases: step 0 safety, step 1 zor, step 2 archive (§7).
Builds on `2026-12-07-car-price-game-design.md` (which listed "archive / playing past days" as a v1 non-goal; the
owner now wants it) and the Chat 12 state in `NEXT-STEPS.md`.

## 1. Why

Player feedback: "5 cars a day is too few." Players finish the daily 5 and want more. Two answers, built in this
order:

1. **Zor mod (hard mode):** a second daily mini-game. The owner picks **5 extra listings every day**, marked "zor".
   They are played from **photos only**. It has its own chart, score, ranking and share text.
2. **Geçmiş günler (past days archive):** play earlier days' cars (regular and zor sets) that you missed.

Success: a player who finishes the daily 5 has 5 more fresh cars today, and a shelf of up to 30 earlier days.

## 2. Goals, non-goals, anti-goals

Goals
- Daily zor set: 5 owner-picked cars, photos only, own results, own share text.
- Archive of the last 30 days, both sets, each playable once per player, compared against that day's players.
- Home screen opens all three from the start (owner's choice, after Farflung's home: one big main button, smaller
  doors for "harder" and "archive").

Non-goals (this round)
- Accounts, leaderboard, streaks, levels (Pro, Diamond). These are the later task.
- Keeping photos longer than 30 days.
- A photomosaic poster for the zor set.
- A hard (photo-only) way to play the regular set.

Anti-goals (a failure even if it "works")
- **Past-day guesses change that day's charts, ranks or score distribution.** (Owner: "keep them separate".) Day
  results are what the people who played on the day did, frozen.
- The same car appears in both sets, or a player is shown a car's price before guessing it.
- Hard mode leaks the listing text (title, city, district, listed date, specs) before the guess.
- A regular player who skipped zor is treated as "not finished".
- Anything that breaks the binding rules: Arial only; dark game screens (#0e0838 page, #1e1b4b / #221d5c cards,
  indigo-600 and yellow-400 accents, ink #1e1b4b); the server never contacts the listing site; no real listing data,
  photos or secrets in the repo; no Tailwind utility names (`outline`, `grid`, …) as SVG class names.

## 3. Constraints found in the project

- **Photos are deleted 30 days after a car's play date** (`src/server/cleanup.ts`, `PHOTO_RETENTION_DAYS = 30`,
  deletes when `play_date < today − 30`). So the archive reaches back 30 days: dates `today − 30 … today − 1`
  (Istanbul dates). Text, prices and guesses stay forever.
- **Storage:** ~150 KB per photo (1280 px WebP q72), ~12 photos a car, so ~2 MB/car. 10 cars a day × 30 days ≈ 600 MB,
  under the free 1 GB. Risk to watch, nothing to do now: archive play raises photo traffic against the free plan's
  5 GB/month egress; the fix if reached is Supabase Pro (~$25/month).
- **The archive is thin at first:** race #01 was 2026-12-10, so on launch only a few past days exist. That is why zor
  ships first.
- **Previews use the LIVE database.** Each step's migration is applied to the live database before its code, so it
  must be written so the *currently live* code keeps working unchanged (see §7).
- The day's logic is keyed on `(play_date, position)` everywhere: `cars_slot` unique index (migration 0006),
  `day_scores` (0007), `day_score_stats` / `car_guess_stats` (0002), `loadDayCars` / `pickPlayerCars` /
  `getTodayState` / `submitGuess` in `src/server/game.ts`, the admin calendar and slot checks in
  `src/server/admin/cars.ts`, the mosaic (`dayMosaic`, `src/server/mosaic/`). All of these gain a **set** dimension.
- Guesses are first-write-wins, one per player per car (`guesses` primary key). Players are anonymous, one `pid`
  cookie per browser.
- Pulled/replaced car rules (0006, 0007): a replaced car keeps its guesses for its slot. These rules apply inside each
  set unchanged.

## 4. Approaches considered

**Shared by every approach**
- Each car gets a **set label**: `regular` or `zor`, and a slot 1–5 within its set. Scores, charts and ranks are per
  `(day, set)`.
- Past-day guesses go in a **separate table** (a "second notebook") that the on-day statistics never read. Rejected
  alternative: one `guesses` table with a "late" flag — every on-day query would have to remember to skip flagged rows,
  and forgetting once silently mixes them in (the anti-goal).
- Rejected: hard mode as "cars 6–10" of the same day — `day_scores` would then require all 10 guesses, so regular
  players who skip zor would never "finish".

**The choice was the order**
1. **Two steps: zor first, then the archive** (with a small safety release before zor, §7). *Picked by the owner.* Zor gives 5 more cars from day one while the
   archive has little in it yet; each step is smaller to check and gets its own preview and its own go-live.
2. One release with both. Rejected: bigger to check, and delays zor for the part with little content yet.

## 5. Step 1 — Zor mod

### 5.1 What the player sees
- **Home (`/`):** the big main button stays as today (regular game, photomosaic poster, date line
  "dd.mm.yyyy · Yarış #NN"). Below it, two smaller doors: **Zor mod** ("sadece foto") and **Geçmiş günler**. In step 1
  the Geçmiş door is not shown (it arrives in step 2). Exact look comes from the owner's v0 design (§8).
  - Zor door states: not live today → "Bugün zor mod yok" (not clickable); live and not started / in progress →
    opens zor; finished → opens zor results. *(Claude's call: show the player's zor score on the door when finished.)*
- **Zor guess screen:** same dark guess screen, top bar with the gate shifter (gear = car number), rev bar and
  "SLOW DOWN" sign, but the listing shows **photos only**: the gallery and the photo counter. Hidden: title, city,
  district, listed date, specs. A clear "Zor" tag in the top bar. *(Claude's call.)*
- **After each zor guess:** the same answer card and dark "Kim ne kadar yaklaştı?" chart, built from that car's zor
  guesses. *(Claude's call: the answer card also reveals the car's title, so the player learns what it was.)*
- **Zor results:** the same results screen and show (rows land, best-car chime, drumroll, banter stamp, confetti, "Bugün
  herkese göre" chart), ranked among that day's zor players, with the "Zor" tag. The show plays only right after the
  last zor car, like today.
- **Zor share text:** first line "🚗 ¿Kaça Gider? Zor · dd.mm.yyyy · Yarış #NN" (same race number as the regular set
  that day), then the usual score line, squares, ask line and link.
- *(Claude's call)* The regular results screen gets a small link to the Zor door (the complaint is "I finished and
  want more"). Look per the v0 design. Hidden when zor is not live today. *(Claude's call)*
- *(Claude's call)* **What the zor page sends to the browser:** before a car is guessed, only its id, position and
  photos (a separate column list, not `PUBLIC_COLUMNS`). The title comes with the guess response (the reveal). Results,
  which come after all guesses, may show titles as today. No other listing text is shown in zor.

### 5.2 Rules
- A set is **live** for a day when its 5 positions are held (same rule as today, per set). Regular and zor go live
  independently; regular not being live still redirects `/oyna` to `/` as today.
- A car is in exactly one set. Moving a car between sets follows the same lock as moving its slot (not once its day has
  started or it has guesses). If the target (day, set, position) is held, the move is refused, as slot moves are
  today (`conflict`). *(Claude's call)*
- Pull/replace rules (0006, 0007) work per set unchanged.
- "Finished", reveals and results are per player **and per set**, on the server (pid cookie). Client state is keyed by
  date and set. *(Claude's call)*
- Zor cars are subject to everything regular cars are: photo blurring, AI checks, price lock, 30-day photo purge.

### 5.3 Data
- `cars.set` (name is the builder's call; avoid SQL reserved words), `text not null default 'regular'`, check in
  `('regular','zor')`. Existing rows become `regular`.
- Slot uniqueness becomes `(play_date, set, position) where play_date is not null and status <> 'pulled'`.
- `day_scores`, `day_score_stats` gain a set argument. **The old one-argument / two-argument versions must keep
  working and mean `regular`** while the old code is live (it calls `day_score_stats(d, p_player)`). Either keep
  overloads or defaults; builder's call, as long as old calls return exactly today's results.
- `car_guess_stats` is per car, so it needs no set argument.
- Mosaic: built from the regular set only (`dayMosaic` and `src/server/mosaic/` filter `set = 'regular'`).
- Cleanup needs no change (by play date).

### 5.4 Admin
- New-car form and car page: a set choice, **Normal / Zor**, next to the day and slot.
- Calendar (`src/server/admin/cars.ts` "filled" per day): two rows of 5 slots per day, regular and zor.
- Approve/slot checks use `(day, set, position)`.

### 5.5 Pages
- Regular stays at `/oyna`. Zor gets its own page (proposed `/zor`; builder's call). The game component is reused with
  a set prop; the guess API (`/api/guess`) keeps working by car id (the car knows its set).

## 6. Step 2 — Geçmiş günler (archive)

### 6.1 What the player sees
- **Home:** the Geçmiş günler door appears.
- **Archive shelf (proposed `/gecmis`):** the last 30 days, newest first, only days where a set was live. Each day
  shows date, "Yarış #NN", and per set (regular / zor): "Oyna" if not played, the player's score if finished, "Devam"
  if partly played. Look per the owner's v0 design.
- **Playing a past day** (proposed `/gecmis/[date]` and `/gecmis/[date]/zor`): same screens as that set's game.
  Differences:
  - The top bar shows that day's "dd.mm.yyyy · Yarış #NN".
  - After each guess: answer card and "Kim ne kadar yaklaştı?" chart from **that day's on-day guesses only**, with
    the player's guess marked and their place among them.
  - Results: score, plus where they would have ranked among that day's on-day finishers (wording by the owner, e.g.
    "Bu günü oynasaydın …"). The "Bugün herkese göre" chart shows the on-day distribution with the player marked.
  - The results show plays right after the last car, as today.
  - Share text: first line names that day's date and race number plus an archive tag (owner writes the final text).
- Days **finished** on the day show the stored result (no replay). Days **partly** played on the day get "Devam"
  (see §6.2). Each past (day, set) is playable once per player. *(Claude's call)*
- *(Claude's call)* **Nobody finished that set on the day** (likely in the thin early archive): the results show the
  player's score with no rank and a chart with only them, the same as today's lone-player case (which gets the top-10%
  stamp). After-guess charts show whatever on-day guesses exist, possibly none.

### 6.2 Rules
- A past (day, set) is open when: date in `today − 30 … today − 1`, and that set was live that day.
  *(Claude's call)* "Live that day" is worked out from the cars as they are now, with the same rule as today's game:
  all 5 positions held by an approved or pulled car. A car pulled after its day and not replaced does not drop the
  day: it is played with the cars left (4), exactly as the on-day game did. No stored snapshot.
- **Separation:** past-day guesses are stored in a new table (e.g. `late_guesses`, same shape as `guesses`:
  `player_id, car_id, guess, multiplier, created_at`, primary key `(player_id, car_id)`, first write wins). Nothing that
  computes on-day results (`day_scores`, `day_score_stats`, `car_guess_stats`, the mosaic) ever reads it.
- **Partly played days** *(Claude's call)*: if a player guessed some of a day's cars on the day and missed the rest,
  the archive lets them finish the rest. Their on-day guesses count for those slots; the new ones go in `late_guesses`.
  Their final archive score uses both; it is still never added to that day's results. Pull/replace slot rules apply as
  on the day.
- A late guess is refused when: the car is not approved, its date is today or later, or older than 30 days, or the
  player already has a guess for that slot (on-day or late, including on a replaced car of that slot).
- The price lock trigger (0004) also checks `late_guesses`.
- New SQL for the comparisons (builder designs them): per car, the on-day bins, total and the player's would-be place
  given their late guess; per (day, set), the player's combined score and would-be rank among on-day finishers plus
  the on-day bins. Same small-fixed-row style as 0002 (no per-player rows leave the database). Same revoke-from-public
  rule.

## 7. Release order (three releases)

Each release: branch → preview (live database) → owner's explicit "go live" → main.

The problem this order solves: previews share the live database, and today's live code reads a day's cars by date
only. A zor car approved for today would be mixed into the live regular game. The owner chose (2026-12-12) a small
**safety release first**, so that real zor cars can then be approved and played on the step-1 preview.

- **Step 0 — safety release (players see no change):**
  - Migration 0008 is applied to the live database before the code: set column with default `regular`, new slot index
    `(play_date, set, position)`, set-aware SQL functions whose old signatures still mean regular. The then-live code
    keeps working because every existing row is regular and old function calls mean regular.
  - Code: every player-facing read of a day's cars, and the mosaic, reads the regular set only (`loadDayCars`, the
    replaced-car check in `submitGuess`, `dayMosaic` / `src/server/mosaic/`, anything else that selects cars by date).
    The admin calendar and slot checks become set-aware too, so zor cars approved later do not make regular slots look
    taken. No zor UI yet.
  - **No zor car may be approved until step 0 is live.** The NEXT-STEPS deploy notes must say this.
- **Step 1 — zor mod:** after step 0 is live, the owner can approve real zor cars (via the step-1 preview's admin page)
  and play zor on the step-1 preview; the live site ignores them. No new migration expected (0008 already has the set
  column); if one is needed, it follows the same "old code keeps working" rule.
- **Step 2:** migration 0009 (`late_guesses`, comparison functions, price-lock update) before the code; the live code
  never touches the new table, so it is safe.
- Before every push: `npm run lint && npx supabase db reset && npm test && npm run build`, then
  `npx supabase db reset && npm run e2e`; logs to `.superpowers/`. Commits with the repo email and the Co-Authored-By
  line.

## 8. Design work (owner, in v0)

The owner designs in v0.app; v0 saves to `torge01/car-price-game-design`, one branch per design; Claude ports the
branch onto real data as-is (no browser re-checks, fake players or screenshots). Claude writes the prompts in
`docs/design-prompts.md`:
- Step 1: home with the main button plus Zor and Geçmiş doors (Farflung-style hierarchy); the "Zor" look on the guess
  screen and results.
- Step 2: the archive shelf; the "past day" marks on the game screens.
Until a design branch is ready, the builder builds on plain dark screens in the current style; the port replaces them.

All new texts go in `src/lib/strings.ts` and are listed in `docs/text-review.md` for the owner to write or approve
(the owner wrote all Chat 12 texts).

## 9. Left to the builder
- Column, table, function and route names; overloads vs defaults for the old SQL signatures.
- How the game component takes the set and the past-day mode.
- Exact SQL for the archive comparisons, within §6.2.
- Test plan, within the project's existing test and e2e setup.
