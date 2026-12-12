# Next steps — daily car-price game

Handoff for new chats. Read this first, then the files it points to. Don't re-read the whole history.

## Where things stand (2026-12-13; Chat 13 step 1 zor mod and step 2 archive ("Arşiv") both live)

- `main` is Chat 11 (start-screen photomosaic as a poster, live 2026-12-11: 442 tests, lint, build and e2e green) on top of Chat 10 (curve always shown) and Chat 9 (answer screen from the owner's v0 design) on top of Chat 8 (results screen from the owner's v0 design) on top of Chat 6 (chart axes + big countdown) and Chat 5 (the redesign), live since 2026-12-10: 401 tests, lint, build and e2e green.
- Preview before going live: push a branch other than `main`; Vercel builds `https://car-price-game-git-<branch>-torge.vercel.app` (public but unlisted). It uses the LIVE database: guesses made there are real (a separate player, since the cookie is per address). Changes that need a migration can't be previewed safely this way.
- Design: `docs/superpowers/specs/2026-12-07-car-price-game-design.md`; current screens (Chat 5 redesign): `docs/superpowers/specs/2026-12-09-redesign-design.md`
- Plan: `docs/superpowers/plans/2026-12-07-car-price-game.md`
- Build ledger (every ruling, every deferred minor): `docs/superpowers/build-log.md`
- Deploy guide for the owner: `docs/deploy.md`. Extension guide: `extension/README.md`. Project overview: `README.md`.
- Local dev: Docker must be running. The disk is nearly full, so use the reduced Supabase stack:
  `npx supabase start -x studio,edge-runtime,logflare,postgres-meta,imgproxy,realtime,vector`
  `npm test` wipes the seeded day, so run `npx supabase db reset` before `npm run dev` / `npm run e2e`.
- Commits must carry the GitHub account's email or Vercel (Hobby) blocks the deploy ("Deployment was blocked"). This repo's `git config user.email` is set to the GitHub no-reply address `163852946+torge01@users.noreply.github.com` (set 2026-12-09; before that commits said just `emir` and deploys from deda77c on were blocked).
- Known, accepted: no rate limit on `/api/guess` in code (optional Vercel Firewall rule in deploy.md step 7.1).
- Live at https://car-price-game.vercel.app (Vercel Hobby, functions in `fra1`). Private repo: https://github.com/torge01/car-price-game (`gh` logged in as torge01 on the owner's Mac). Supabase project `car-price-game`, ref `goqnhyrwfkjadvwecgwe`, Central EU (Frankfurt), free plan.

## Open items (owner decides; nothing here is started)

- Scoring: daily scores bunch together. Look at real guesses with the two SQL queries under "Scoring decision (pending)" in the Chat 5 record, then decide whether to change scoring.
- Share-key wording: the score treats "half the price" like "double the price", so a guess 40% too low gets 🟧 while the key says 🟨 covers "up to %50". Either word the key in multipliers or base the "%N az" text on the multiplier.
- Start screen says "bugünün 5 arabası hazır" even when a car was removed and not replaced (the game then has 4). One-line fix: use the real count.
- Back button from `/oyna` to `/` may briefly show the old start screen ("Başla" after guessing); harmless, Başla resumes. Not checked in a browser.
- Screen readers: the charts' label describes the picture, not the player's result, and the after-guess and results screens have no heading.
- Removing a car because it was wrong (e.g. wrong price) and then replacing it still counts early players' guesses on the faulty car (option A, 2026-12-10). If that ever matters, add a "replace but don't count old guesses" choice on the review page.
- Before every live database update: check its deploy order in the Chat 5 record. Some go before the code (0005, 0007), one after (0006).

## Owner preferences (binding)

- Cheapest model that fits each job: Haiku for small checks, Sonnet by default, Opus only for big final gates.
- Batch small fixes; don't grow fix rounds.
- The game's server never contacts the listing site. Only the owner's extension does, on the owner's click.
- Never commit real listing data or secrets.

## Chat 1 — Final review + fix wave: DONE (2026-12-08)

## Chat 2 — Extension check on a real listing: DONE (2026-12-08)

- One real listing with 15 photos: title, city, specs and description correct; 15 photos, no "similar listings" photos; plates blurred; approve into tomorrow works (after trimming to the 12-photo cap, by design).
- Found and fixed in `src/server/admin/photos.ts`: the listing-number tag printed in the photo corner (lets players look up the price) was left visible, and many blur boxes landed on the car body (the model chased the site's faint diagonal watermark). The prompt now asks for a `listing_id` box and says to leave the watermark alone; `listing_id` boxes are padded by half their size. Re-run on the same photos: tag hidden on all 3 photos, plates blurred, no body blurs.
- Not exercised: the create took ~6-7 s, so the >30 s keep-alive path was not hit; no photo failed its scan, so the "not scanned" badge was not seen (both covered by tests).
- Owner confirmed the listing's own gallery showed 15 photos: the count matches.
- Test caveat: `tests/server/photos.test.ts` "photos changed between read and write" expects an empty local `photos` bucket; run `npx supabase db reset` before `npm test` after any manual draft.
- Local setup used: `.env.local` (gitignored; local test tokens, admin `owner@local.test`, owner pastes `ANTHROPIC_API_KEY`), sign-in links land in Mailpit at http://127.0.0.1:54324. After `db reset`, recreate the admin user (auth admin API with the local service-role key, `email_confirm: true`).
- The owner created the Anthropic key in Chat 2 (type "Somewhere else", name `car-price-game`); reuse it in Chat 3. $10 monthly spend limit is set. The key expires after 6 months (around 2027-06-08): before then, create a new key and replace `ANTHROPIC_API_KEY` on Vercel, or adding cars stops working (the game itself keeps running).

## Chat 3 — Deploy: DONE (2026-12-09)

- Every `docs/deploy.md` step 7 check passed on the live site: magic-link login to `/admin`; a real 15+ photo listing via the extension (details right, no "not scanned" badge, one missed plate blurred by hand); approve into the next day (after trimming to 12 photos); car reopened from `/admin` and one photo removed; phone shows "Bugünün arabaları yakında"; `/api/cron/cleanup` without the secret → 401; region header `fra1::fra1`.
- Not confirmed: whether the create took over 30 s (owner did not time it). Covered by tests.
- Choices made: Supabase "Data access" = Data API on, auto-grant new tables on, auto-RLS on. New Supabase keys used (publishable → `NEXT_PUBLIC_SUPABASE_ANON_KEY`, secret → `SUPABASE_SERVICE_ROLE_KEY`) because legacy keys retire in early 2027; the legacy keys are saved as a fallback. Vercel's suggested Supabase integration was skipped. Vercel Firewall rule `limit guesses`: `/api/guess`, 30 requests / 60 s per IP, deny (tested: request 31 → 403).
- Gotchas fixed in `docs/deploy.md`: Supabase CLI 3.x needs `db push --remote` (it targets the local stack by default); `openssl … | pbcopy` copies a trailing line break, which Vercel rejects in `CRON_SECRET`.
- Reminder: the Anthropic key expires around 2027-06-08; replace `ANTHROPIC_API_KEY` on Vercel before then and redeploy.

## Chat 4 — Listing details, photo check off, photo counter: DONE (2026-12-09)

- Branch `chat4-details-photos`. Design: `docs/superpowers/specs/2026-12-09-listing-details-and-photos-design.md`; plan: `docs/superpowers/plans/2026-12-09-listing-details-and-photos.md`.
- New details (Marka, Seri, Model, Araç Durumu, Motor Hacmi, Servis Garantisi, Ağır Hasar Kayıtlı, Plaka / Uyruk) read from the listing; players see the listing's rows in the listing's order, Ağır Hasar "Evet" in bold red. Old cars (saved before) hide the new rows; specs are normalised on every read/write (`src/lib/specs.ts`).
- Owner decision: no AI photo check (cost/complexity). Plates are blurred by hand on the review page. Every new photo gets a fixed top-left blur patch for the listing number (`TAG_PATCH` in `src/server/admin/photos.ts`, 30% of width wide, 8% of width tall) — size confirmed on a real listing.
- Review page: inputs for the new fields; "N / 12 · K fotoğraf çıkarın" counter; approve error says how many to remove.
- Merged to `main` and live (deploy f032b08). Owner checked one real listing through the extension on the live site: details, top-left tag patch, counter all good.
- 356 tests, lint, build, e2e green. Whole-branch review: no critical/important defects. Deferred minors: text warnings show raw codes ("Metin uyarısı: missing:series"); add a "kept for old drafts" comment on detect_failed/photo_dropped parsing; unknown spec keys in a PATCH are dropped silently.

## Chat 13 — Hard mode + archive designed; step 0 (regular-only safety) LIVE (2026-12-12)

- Design (approved): `docs/superpowers/specs/2026-12-12-hard-mode-and-archive-design.md`. Owner's picks: a daily **Zor mod** (5 extra owner-picked cars, photos only, own chart/score/rank/share) and a **Geçmiş günler** archive (last 30 days, both sets, kept separate from each day's real results). Home opens all three from the start (Farflung-style: big main button, smaller doors). Three releases, each previewed and gone live on the owner's yes: step 0 safety → step 1 zor → step 2 archive. Steps 1 and 2 get their own plans after the step before is live.
- Step 0 plan: `docs/superpowers/plans/2026-12-12-step0-regular-only-safety.md`, branch `zor-step0`. Migration `0008_car_mode.sql`: `cars.mode` (`regular`|`zor`, default regular), slot index per mode, `day_scores(d, p_mode default 'regular')` and `day_score_stats(d, p_player, p_mode default 'regular')` (calls without a mode return exactly what they did). Code: the game, the guess check, the mosaic and the admin day count / slot clash read regular cars only. Players see no change. 471 tests, lint, build, e2e green.
- DEPLOY ORDER for step 0 (0008 goes FIRST):
  1. Owner says go live (or OKs pushing 0008 early so the preview works: the preview uses the live database and its code needs the `mode` column; old live code + 0008 is safe, the tests prove calls without a mode are unchanged).
  2. `npx supabase db push --remote --dry-run` must list only `0008_car_mode.sql`; then `npx supabase db push --remote`.
  3. Merge `zor-step0` into `main` (Vercel deploys).
  4. Only after that may any zor car be approved. Older code reads a day's cars by date only and would mix zor cars into the regular game.
- Known, accepted until step 1: the admin car list shows zor cars without a "zor" tag.
- DONE 2026-12-12: 0008 pushed to the live database (`db push --remote`; the CLI's first two tries timed out connecting, the third worked), live pages checked; `zor-step0` previewed, then fast-forwarded into `main` (1b40e3d) on the owner's "go live"; live pages checked again. Zor cars may now be approved (no admin choice for it until step 1).
- Step 1 (zor mod) built on branch `zor-step1` (plan `docs/superpowers/plans/2026-12-12-step1-zor-mod.md`, subagent-driven, final review on Opus clean after one fix wave). No migration. What's in: the server plays `mode` regular or zor (`getTodayState(db, pid, now, mode)`, `isSetLive`); zor sends only `{id, position, photos}` until a car is guessed, the reveal carries the title; `/zor` page (photo-only `PhotoOnlyView`, Zor tag in the top bar, title on the answer card, Zor tag on the score card, zor share text); "Daha zoruna var mısın? →" on the regular results when zor is live; Zor door on the start screen (`src/lib/zorDoor.ts`: none / open / progress / finished with score); admin: "Oyun" Normal/Zor select on the car page (locked like the slot), schedule shows `5/5` and `Zor N/5` with cars under Normal / Zor; a zor failure never breaks the home page or `/oyna`. Seed has 5 zor cars; e2e plays them. 508 tests, lint, build, e2e green.
- How the owner adds zor cars: upload as usual, then on the car page pick "Oyun: Zor", a day and a slot 1–5, approve. A day's zor set goes live when its 5 slots are held.
- Texts are placeholders (docs/text-review.md "Zor mod" Z1–Z9). v0 Prompts 7–8 (docs/design-prompts.md) wait for the owner's design; port that branch onto StartScreen, PhotoOnlyView, TopBar, RevealView, ResultsView as-is.
- Deferred minors (owner may batch later): results top bar has no Zor tag (it is on the score card); admin car preview shows the full listing for zor cars; "Zor 0/5" shown on empty days.
- Owner polish after trying the preview (Chat 13): the door is red, says only "Kendini Zorlamak Mı İstiyorsun?" (no subtitle until started) with a caution sign on its corner (`src/components/game/CautionSign.tsx`, drawn by us); the zor top bar and results score card show "⚠ Hard Mode" (stacked above "Araba N / 5" under 640px so the title keeps one line at 360px). The share line still says "Zor" (`strings.zorShareTag`); the owner only asked about the game screen.
- DONE 2026-12-12: step 1 LIVE. main fast-forwarded to efabd0e; live `/`, `/oyna`, `/zor` checked (door, Hard Mode tag, car 1/5). The owner's 5 zor cars for 12.12.2026 were approved on the preview (same DB). The extension still opens the car page on the live admin, which now has the "Oyun" select.
- NEXT: step 2 (archive), its own plan from spec §6. Optional: port the owner's v0 design for Prompts 7–8 if they still want one.

## Chat 13 step 2 — Arşiv (archive) LIVE (built 2026-12-12, live 2026-12-13; 0009 pushed to the live DB first)

- What's in: migration `0009_late_guesses.sql`. Late guesses live in their own table `late_guesses`, apart from `guesses`, so nothing that works out a day's real results (scores, ranks, charts) ever reads them.
- Pages and routes: `/gecmis` (the shelf: one card per day, a Normal row and a Hard Mode row, with Oyna / Devam · N / M / score), `/gecmis/[date]` (play a past regular day), `/gecmis/[date]/zor` (play a past zor day) and `/api/late-guess` (saves one late guess). The start-screen door opens `/gecmis`.
- Rules: only the last 30 days (Istanbul dates, today minus 30 up to yesterday). One late guess per car, once per day and set. A partly played day continues where the player stopped. A day the player already finished on the day shows the stored result (no replay). Zor days send only the photos until a car is guessed. A past day's results say "O gün oynasaydın ... olurdun" and have no countdown; the back button is "Geçmiş günler".
- Tests: unit and server tests plus an e2e test that plays a past day.
- DEPLOY ORDER: push 0009 to the live database BEFORE pushing the branch: `npx supabase db push --remote --dry-run` (must list only `0009_late_guesses.sql`), then `npx supabase db push --remote --yes`. Previews use the live DB and the preview code needs the new table; the live code never reads `late_guesses`, so old code plus 0009 is safe.
- Texts are placeholders (docs/text-review.md "Geçmiş günler" A1–A9). v0 Prompt 9 (docs/design-prompts.md) waits for the owner's design.
- Owner polish after trying the preview (2026-12-13): the door, the archive page title and the back button now say "Arşiv" (the door has no "son 30 gün" subtitle any more); the door is "Loki green" (#357d3a, `--color-loki`) with a calendar sign on its top-left corner (`src/components/game/CalendarSign.tsx`, drawn by us, not the owner's stock picture). Migration 0009 is on the live DB (pushed 2026-12-13); the branch preview is up.
- Price box fix (both the game and the admin price field): deleting or inserting a digit anywhere regroups the dots ("3.131.515" → backspace → "313.151"). `formatGuessInput(raw, prev)` redoes the dots it added itself; dots the player types (for "1.4m") are still left alone.
- Results screen (owner, 2026-12-13; design docs/superpowers/specs/2026-12-13-results-one-line-rows-design.md, option A of a three-way mockup): one line per car (number, name, "%79 az", ×chip; the accuracy bars are gone), the "EN İYİ" tag sits inline, the yellow rank pill wraps. Real bug found on the way: the score curve's drawing had 0 px height on phones (a percentage height with nothing to resolve against); it is now pinned to its box, and the e2e tests check it is at least 70 px tall at 360×740. On the smallest phones today's results scroll ~60 px to reach the buttons; the archive results fit.
- Known small issue (deferred): the admin car page counts only on-day guesses, so a past car that only has archive guesses looks price-editable and saving a new price fails with the "price locked" message.
- NEXT: owner tries the preview; texts A1–A9 and Prompt 9 wait for the owner.

## Chat 12 — New texts, dark screens, gearbox, results show: DONE and live (2026-12-12)

- Branch `texts-otosarraf`. Owner's texts (list with contexts: `docs/text-review.md`): title "¿Kaça Gider?", button "Kaça Gider", share text without the colour key, "Eğlenceyi Yay", "Günün Galerisini Gez", "Sonraki İlan →", "Piyasa Bilgini Gör", chart captions, etc.
- v0 workflow now: owner designs in v0 with the prompts in `docs/design-prompts.md`; v0 saves to the private design repo `torge01/car-price-game-design` (branch per screen). Claude reads that branch and ports it. Don't connect v0 to the game repo.
- Ported from `v0/guess-screen-gearbox`: dark guess screen (ListingView, PhotoGallery, GuessBox restyled; details count up), dark top bar on every game screen with a bronze gate shifter (`src/components/game/guess/GateShifter.tsx`, gear = car number, plate heats in 4th/5th), a rev bar along the top edge, a blinking "SLOW DOWN" sign in 5th gear, cool-down after the last guess. Top bar is now 4rem (`--topbar-h`). v0's display font for gear numbers replaced by Arial (owner rule).
- Also ported (same v0 branch, commits up to ce70431): answer card (price and guess on a dashed line, miss chip with a mini speedometer, sparks on a spot-on guess; v0 drew the page light, owner asked for it dark), dark "Kim ne kadar yaklaştı?" chart, dark results screen (rows land one by one, best car shake + sparks + "En iyi" + chime, drumroll, score card with banter stamp "Motor Boğuldu!" / "İlanları senin koymadığına emin miyiz?" for the top 10%, gold gauge, CSS confetti). The show plays only right after the last car; later visits show everything at once.
- Home date line "12.12.2026 · Yarış #03" (race = days since FIRST_RACE_DAY 2026-12-10, in `src/lib/format.ts`); share text first line the same. A lone player (no rank) gets the top-10% stamp.
- Results score chart: v0 Prompt 5 ("Bugün herkese göre", commit a352ce2) ported onto the server bins in `ScoreHill.tsx`; live. Results top bar shows "dd.mm.yyyy · Yarış #NN" on the right.

## Chat 11 — Start-screen photomosaic: DONE and live (2026-12-11)

- Branch `chat11-mosaic-start`. Design: `docs/superpowers/specs/2026-12-11-start-mosaic-design.md`; plan: `docs/superpowers/plans/2026-12-11-start-mosaic.md`.
- Big picture: the owner's AI-made yellow retro coupe (made-up design; a first try was a real Chevrolet Camaro with logos and was rejected). Prepared once by `scripts/prepare-mosaic-car.mjs` into `public/mosaic/car.webp` (grille emblem painted out, edges faded into `BG`).
- Made once per day on the server (`src/server/mosaic/`): when a day has 5 approved cars, approve / pull / edit / blur rebuild it after the response (Next `after`); the admin shows each full day's phone mosaic with a "Mozaiği yeniden oluştur" button (`POST /api/admin/mosaic`). Files in the `photos` bucket: `mosaic/<date>/<fingerprint>-{tall,wide}[-near].webp` (fingerprint of the approved cars and their photo files, so a pulled car or re-blurred photo is never shown) and `mosaic/tiles/<date>.webp` (the day's tiles, reused by later days; only days already played). No database change.
- Matching: average colour in Lab, same photo never within 2 tiles, tiles shifted 80 % toward their spot's colour, car picture blended at 35 % (`SHIFT`/`OVERLAY` in `render.ts`). Phone image 1120×2440 (~550 KB), computer 1920×1080 (~400 KB).
- Start screen: one image instead of ~10 photos. Zoom from the day's first photo plays on the first visit of the day only (localStorage `mosaic-seen`); later visits, reduced motion and a missing mosaic show the picture and card at once; no mosaic → the plain car picture.
- Cleanup cron also deletes day images once the day is over (+1 day) and tile sheets after 30 days.
- After going live: opening the admin builds any full day that has no mosaic yet (also a safety net if a background build failed); the button forces a rebuild.
- Start screen as a poster (owner request: the white card covered the mosaic). Design: `docs/superpowers/specs/2026-12-11-start-poster-design.md`. No card: title with yellow "Fiyatla" and the date at the top, the three how-to lines and a yellow button at the bottom, on soft dark fades; halfway and finished screens the same way (countdown has a light `poster` style). The car sits lower (`MOSAIC_VERSION` 2), so every day's mosaic was remade: open the admin once after each deploy that changes the version.

## Chat 10 — Curve always shown: DONE and live (2026-12-11)

- Owner request: the bell curve shows from the first player (no 10-player minimum). Few guesses are smoothed wider (`sigmaFor` in `src/lib/hill.ts`), so 1 guess = a soft bell. Rank line still needs 2+ players.

## Chat 9 — Answer screen from v0: DONE and live (2026-12-11)

- Ported from the owner's v0 design (GitHub repo `torge01/car-price-game-design`, branch `v0/merge-gauge-results`) to `RevealView` + `src/components/game/reveal/PriceHill.tsx`. The chart zooms the server's ÷3…×3 bins to ÷2…×2, widening to keep the guess in view; "N kişi" closer = rank − 1. Old `HillChart` removed.
- Owner rule (binding): v0 designs already match the stack and style. Port them as they are and ship; no browser re-checks, fake players or screenshots.

## Chat 7–8 — Font tried, results screen from v0: DONE and live (2026-12-10)

- Font: the body is Arial on purpose. Geist (loaded by `layout.tsx`, needs `latin-ext` for Turkish letters) was tried on branch `chat7-font`; the owner saw it on the preview and chose to keep Arial. Don't switch fonts without asking.
- Results screen rebuilt from the owner's v0 design (branch `chat8-results-design`, previewed, then `main` moved forward). No database change. Parts in `src/components/game/results/`: `ScoreGauge` (speedometer on the ×1…×3 log axis, score counts up via `useCountUp`), `ScoreHill` (hill from the day's bins, "better than you" shaded, yellow pin; caption hidden when nothing is shaded), `AccuracyBar` (per car: middle line = price, dot = guess, ÷3…×3 log scale), `Confetti` (canvas burst; plays only when the player finishes the day in this visit, not on return visits). `Countdown` has a `tiles` variant (results) next to the `card` variant (finished start screen).
- Colours/animations for it live in `globals.css` (`page`, `ink`, `mist`, `mist-ink`, `line`, `shadow-soft`, `fx-*`); animations stop under reduced motion.
- Workflow that worked: owner designs in v0 from a screenshot + prompt, downloads the v0 project ZIP to `~/Downloads/project`, Claude reads only the design files and ports them onto the real data. Don't connect v0 to this repository.
- Not exercised: confetti and animations on a real phone (checked in the desktop app's browser at phone and desktop sizes).

## Chat 6 — Chart axes and countdown: DONE and live (2026-12-10)

- Branch `chat6-chart-axis` (previewed first, then `main` moved forward to it). No database change.
- Why (friends' feedback): the countdown was tiny and at the very bottom, so people didn't realise it's a daily game; the charts had no readable axis; ucuz/pahalı sat misaligned under the chart.
- Found a bug behind the "cheap" look: the hill's edge line had the class `outline`, which Tailwind turns into a black frame around the hill. Renamed to `hill-line` (grid lines use `gridline`, not `grid`). Avoid Tailwind utility names as SVG class names.
- Answer screen: price marks under the chart (half price · Cevap · double price, `src/lib/axis.ts`, `formatShortTL` in `src/lib/format.ts`), ucuz/pahalı in the top corners (each hides when the pin covers it), yellow pin "Sen · 2,3 mn".
- Results: marks ×1 · ×1,5 · ×2 · ×3+, pin "Sen ×1,84", axis bar darkest where the best result is.
- Countdown: a big card right under the score (results and the finished start screen): "Yeni arabalara kalan süre" + "Oyun her gece yarısı yenilenir. Yarın yine gel!".
- Tick positions are rounded to 0.1 so server and browser agree (logarithms differed in the last digit → hydration warning).
- The end screen's overall look was then redone from the owner's v0 design (Chat 8).

## Chat 5 — Redesign from friends' feedback: DONE and live (2026-12-10)

- Status: live on 2026-12-10. Migration 0005 was pushed to the live database first, then `main` was moved forward to the branch (pull request torge01/car-price-game#1, marked merged). Live check: start screen at `/`, game at `/oyna`, no seller description in the page.
- Spec: `docs/superpowers/specs/2026-12-09-redesign-design.md`; plan: `docs/superpowers/plans/2026-12-09-redesign.md`.
- Why: friends found the game crowded (nobody reads the seller's description), had no way back after finishing, didn't understand the chart after a guess, disliked the green, and the shared squares meant nothing to others. The game was also held to phone width.
- What changed:
  - Start screen at `/` (4 states: not started, in progress, finished, no cars yet). The game moved to `/oyna`; results have an "Ana sayfa" button.
  - Car screen: no seller description, fake price or listing date. Guess box pinned at the bottom on phones, two columns (photo + details) on large screens, text scales up on TVs.
  - After each guess: hill chart with a "closer than you" band, your rank, and "%N az/fazla". Results: hill chart plus a per-car table.
  - New colours (palette E: indigo + yellow, no green on player screens). Admin keeps its colours.
  - Share text has a key line explaining the result.
  - Chart axes are narrower: after-guess ÷3…×3 with 40 bins; results ×1…×3 with 30 bins. This needs the new migration `supabase/migrations/0005_narrow_axes.sql`.
  - The extension and the review page no longer read or edit the seller's description. Removed the unused `strings.admin.fieldDescription`.
  - Photos always show whole (2026-12-10, owner spotted it on the preview): upright phone photos (e.g. 675×1200) used to lose their top and bottom, wheels included. Now each photo fits the frame, with a blurred copy of itself filling the sides.
  - Electric cars (2026-12-10, owner request): two new details, Menzil and Hızlı Şarj Süresi. The AI step reads them, the review page can edit them, and the car screen shows them under Motor Gücü only when Yakıt is Elektrik or Hibrit (the listing site labels plug-in hybrids just "Hibrit"; regular hybrids have the rows empty, so nothing extra shows). Older cars simply don't have them; no database change needed.
  - Replacing a removed car (2026-12-10, owner hit it live): a car marked "yayından kaldırıldı" kept blocking its day + position, so a replacement got "Bu gün ve sırada şu araba var". Migration `0006_pulled_frees_slot.sql` lets a removed car keep its record and old guesses but no longer hold the slot. The game counts a day's filled positions (not rows), so a removed car plus its replacement still makes a live 5-car day. The admin day count works the same way, and lists the replacement before the removed car. Players who had already finished that day are asked to guess the replacement; their score then uses it.
  - DEPLOY ORDER for 0006 (opposite of 0005): deploy the code FIRST, then push 0006. Old code + new database would count 6 cars after a replacement and hide the day.
  - A replaced car keeps its guesses (2026-12-10, owner chose option A): players who guessed a removed car keep that guess for its position, see that car in their results and stay in the day's comparison; only players who hadn't reached that position play the replacement. Migration `0007_replaced_slot_keeps_guesses.sql` changes `day_scores`; the game picks each player's car per position the same way, and refuses a second guess on the replacement. A removed car that was not replaced still counts for nothing. A "replace but don't count old guesses" choice could be added later if a car is ever removed for being wrong.
  - DEPLOY ORDER for 0007: push 0007 FIRST, then the code (new code with the old scoring would show earlier players a finished day with no results).
- Checks on the branch: 395 tests, lint, build and e2e (phone + desktop) green; no `green-` and no `description` in the player code.
- DEPLOY ORDER: push migration 0005 with `npx supabase db push --remote` BEFORE merging or pushing to `main`, because Vercel deploys automatically when `main` changes (the app's bin counts change with the migration).
- Scoring decision (pending): daily scores bunch together. Scoring was NOT changed. The owner runs these in the Supabase SQL Editor (change the date), looks at real guesses, then decides whether to change scoring.

  Every guess of a day, per car:

  ```sql
  select c.position as araba, c.title, c.price as fiyat, g.guess as tahmin,
         round(g.multiplier::numeric, 2) as carpan
  from guesses g
  join cars c on c.id = g.car_id
  where c.play_date = '2026-12-09' and c.status = 'approved'
  order by c.position, g.multiplier;
  ```

  Each player's final score of a day:

  ```sql
  select left(player_id::text, 8) as oyuncu, round(score::numeric, 2) as skor
  from day_scores('2026-12-09')
  order by score;
  ```
- Deferred minors (final review will triage): GuessBox class order untidy; "no description" test weak (fixture has none); no jsdom test for lg layout classes (e2e desktop covers it); `sm:h-80` gallery height in the admin aside keys off viewport; no test for the `active:` class; reveal outline derived by string-splitting `hillPath` (no helper/test); no test for TopBar height / `--topbar-h`; reveal rank uses `String(total)` vs `tr-TR` on results; start-screen finished-state rank line untested (incl. rank null); `/oyna` live case only asserts no redirect; start dots fixed at 5, not total; admin prompt-absence test keyed on the text "description alanı".
