# Arabayı Fiyatla (Daily Car Price Game) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A daily, anonymous, Turkish-language web game where everyone guesses the price of the same 5 hand-picked used-car listings, is scored by multiplier, and sees histograms of everyone's guesses and daily scores; plus a private admin flow that turns the owner's saved listings into privacy-safe game cards.

**Architecture:** One Next.js (App Router, TypeScript) app on Vercel. All database and storage access is server-side with the Supabase service-role key; RLS is on with no public policies, so the browser never talks to Supabase directly except for the admin's magic-link login and signed uploads. Pure logic (scoring, binning, formatting, text checks) lives in `src/lib` with unit tests; server logic in `src/server` takes a Supabase client as its first argument and is integration-tested against a local Supabase.

**Tech Stack:** Next.js (latest stable, App Router) + React + TypeScript + Tailwind CSS; Supabase (Postgres, Storage, Auth) via `@supabase/supabase-js` and `@supabase/ssr`; Supabase CLI (local dev, migrations); `@anthropic-ai/sdk` with model `claude-haiku-5-5`; `sharp` (image decode incl. AVIF, resize/blur/WebP); `cheerio` (HTML → text); Chrome extension (Manifest V3, TypeScript bundled with `esbuild`); Vitest + @testing-library/react (unit/component/integration); Playwright (one end-to-end path).

**Spec:** `docs/superpowers/specs/2026-12-07-car-price-game-design.md`

**Prerequisites on the build machine:** Node 20+, Docker (for `supabase start`), Supabase CLI. Real Vercel/Supabase/Anthropic accounts are needed only in Task 14; creating them is the owner's job.

**Sample check: done.** The owner's five `.mhtml` samples showed that saved pages contain only one 528×396 photo (`docs/samples-findings.md`), so the owner chose a private Chrome extension for intake (spec 5.5 step 1). Markup facts from the samples that the extension relies on:
- listing container `#classifiedDetail` (description in `#classifiedDescription`);
- gallery thumbnails `img.s-image` with the full-size photo address in `data-source`, e.g. `https://i0.shbdn.com/photos/11/11/11/x16_1111111111abc.avif` or `.../big_1111111111abc.avif`;
- the listing number appears in the page text as `İlan No 1111111111` and inside each of its photo filenames.

Tasks 1–8 (the player game) don't depend on intake and come first.

## Global Constraints

- The game's server and the player pages never make any request to sahibinden.com or its image hosts (no fetching listing URLs, no hot-linked images). Only the owner's extension, in the owner's browser, on the owner's click, fetches that one listing's photos.
- Real listing data (the samples or anything copied from them) is never committed; test fixtures are synthetic.
- The real price is never sent to the browser before that player's guess for that car is stored. The blurred price on the guess screen is the fixed placeholder `FAKE_PRICE_TEXT = "1.234.567 TL"`.
- No sahibinden.com logo, brand colours, or domain-like naming anywhere. Own visual identity; reveal panels follow the green reference style (`#5bbf84` panel, pale bars, white dashed answer line, `#f2d65c` "Sen" marker).
- UI is Turkish. All user-facing strings live in `src/lib/strings.ts`.
- A day is 00:00–23:59 Europe/Istanbul. A day is live only if it has 5 cars with status `approved` or `pulled`; playable cars are the `approved` ones.
- Scoring: `multiplier = max(g/a, a/g)`; daily score = geometric mean of the day's multipliers; lower is better. Displayed as `×1,18` (Turkish decimal comma, two decimals).
- Per-car histogram: log scale, answer at centre, edges at answer ÷ 10 and × 10, 20 bins, overflow into edge bins; fewer than 20 guesses → show dots instead of bars.
- Daily histogram: log scale ×1.0 to ×6+, 16 bins, overflow into last bin.
- AI: `claude-haiku-5-5` for all extraction and photo checks. The AI never sets the price; the owner types it.
- Photos: WebP, max 1280 px wide, quality 72 (~100 KB), random UUID filenames, at most 12 per approved car; the gallery loads only the visible photo and prefetches the next.
- Retention: cleaned photos deleted 30 days after their play date; original uploads deleted when a car is approved.
- Price is locked once any guess exists for that car. Pulling a car removes it from the day; daily scores use the remaining cars.
- Must fit Vercel Hobby and Supabase free plans.
- Layout works at 360 px width (mobile-first).

## Review Focus

1. **Guess typed in everyday Turkish formats** ("1.400.000", "1,4 milyon", "850 bin", "1.4m", "1400000 TL", "") → parsed to the intended number, or a clear Turkish error; never a silently wrong number. Pinned in Task 2.
2. **Double-tap / network retry on "Tahmin et"** → the second submit returns the same reveal, no duplicate row, no error screen. Pinned in Task 4.
3. **Playing across midnight** (car loaded on day D, guess sent on day D+1) → `day_over`, the client reloads into the new day without crashing. Pinned in Tasks 4 and 7.
4. **A car pulled while people are mid-game** → players who haven't reached it skip it; players who already guessed it get a daily score over the remaining cars only; everyone who finished the remaining cars appears in the daily histogram. Pinned in Task 4.
5. **AI returns malformed, partial, or price-containing output** → a draft car is still created with empty fields and a warning; nothing crashes; the AI-proposed text is flagged if it contains amounts. Pinned in Task 9.

---

## File Structure

```
package.json, tsconfig.json, next.config.ts, vitest.config.ts, playwright.config.ts
.env.example                      all env vars, documented
vercel.json                       cron schedule
supabase/migrations/0001_init.sql tables, day_scores(), buckets, RLS
supabase/seed.sql                 local dev: one live day for today
src/lib/types.ts                  shared types (below)
src/lib/strings.ts                all Turkish UI copy
src/lib/scoring.ts                multiplier, dailyScore, betterThanPct
src/lib/format.ts                 TL/multiplier/date formatting + input parsing
src/lib/day.ts                    Istanbul date helpers
src/lib/histogram.ts              positions + binning
src/lib/share.ts                  share text
src/lib/textCheck.ts              rule-based leak flags
src/lib/supabase/admin.ts         service-role client (server only)
src/lib/supabase/auth.ts          SSR auth client + isAdminEmail
src/middleware.ts                 pid cookie; /admin guard
src/server/game.ts                getTodayState, submitGuess, getDayResults
src/server/admin/cars.ts          upcoming, update, approve, pull
src/server/admin/extract.ts       htmlToText, extractListing
src/server/admin/photos.ts        selectListingPhotos, detectSensitiveRegions, processPhoto, blurStoredPhoto
src/server/admin/drafts.ts        createDraftFromUploads
src/server/cleanup.ts             purgeOldPhotos
src/app/page.tsx                  game entry (server component)
src/app/api/guess/route.ts
src/app/api/admin/uploads/sign/route.ts
src/app/api/admin/cars/route.ts               POST create draft
src/app/api/admin/cars/[id]/route.ts          PATCH update
src/app/api/admin/cars/[id]/approve/route.ts
src/app/api/admin/cars/[id]/pull/route.ts
src/app/api/admin/cars/[id]/photos/blur/route.ts
src/app/api/cron/cleanup/route.ts
src/app/admin/login/page.tsx, src/app/admin/page.tsx, src/app/admin/new/page.tsx, src/app/admin/cars/[id]/page.tsx
src/components/game/{Game,ListingView,PhotoGallery,GuessBox,RevealView,ResultsView,Histogram}.tsx
src/components/admin/{UploadForm,CarEditor,PhotoManager,FlaggedText}.tsx
tests/helpers/db.ts               local Supabase client, resetDb, seedDay
tests/**                          mirrors src
e2e/play.spec.ts
extension/manifest.json, extension/src/{collect,content,background,options}.ts, extension/options.html
extension/build.mjs               esbuild → extension/dist
tests/extension/collect.test.ts, tests/fixtures/listing.html (synthetic)
docs/samples-findings.md          sample check (done)
samples/                          owner's real samples (gitignored)
```

### Shared types — `src/lib/types.ts` (created in Task 1, extended as noted)

```ts
export type CarSpecs = {
  year: number | null; km: number | null; fuel: string | null; gearbox: string | null;
  color: string | null; bodyType: string | null; enginePower: string | null;
  drivetrain: string | null; paintedParts: string[]; changedParts: string[];
  damageRecordTL: number | null; sellerType: string | null;
};
export type PublicCar = {
  id: string; position: number; title: string; city: string | null;
  district: string | null; listedOn: string | null; specs: CarSpecs;
  description: string; photos: string[]; // public URLs, in order
};
export type GuessHistogram = { bins: number[]; dots: number[] | null; youPos: number; total: number };
export type CarReveal = {
  carId: string; price: number; guess: number; multiplier: number;
  histogram: GuessHistogram; closerThanPct: number | null;
};
export type DayResults = {
  score: number; betterThanPct: number | null; players: number;
  histogram: { bins: number[]; youPos: number };
  perCar: { position: number; title: string; multiplier: number }[];
};
export type TodayState =
  | { status: 'not_live'; date: string }
  | { status: 'live'; date: string; cars: PublicCar[]; reveals: CarReveal[]; results: DayResults | null };
export type Box = { x: number; y: number; w: number; h: number }; // all 0..1, relative to image
```

---

### Task 1: Project scaffold + scoring

**Files:**
- Create: project scaffold, `src/lib/types.ts`, `src/lib/strings.ts`, `src/lib/scoring.ts`, `.gitignore` (add `samples/`, `.env*.local`, `.superpowers/`)
- Test: `tests/lib/scoring.test.ts`

**Interfaces:**
- Produces: `multiplier(guess: number, answer: number): number`, `dailyScore(multipliers: number[]): number`, `betterThanPct(mine: number, others: number[]): number | null`; types above; `strings` object.

- [ ] **Step 1:** `git init`; `npx create-next-app@latest . --ts --tailwind --app --src-dir --eslint --import-alias "@/*"`; add Vitest (`vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`) with `npm test` → `vitest run`. Commit "chore: scaffold".
- [ ] **Step 2: Write the failing test**

```ts
expect(multiplier(200, 100)).toBe(2);
expect(multiplier(50, 100)).toBe(2);
expect(multiplier(100, 100)).toBe(1);
expect(() => multiplier(0, 100)).toThrow();
expect(dailyScore([1, 4])).toBeCloseTo(2);          // geometric mean
expect(dailyScore([1.18, 1.18, 1.18])).toBeCloseTo(1.18);
expect(() => dailyScore([])).toThrow();
expect(betterThanPct(1.2, [1.1, 1.5, 2, 3])).toBe(75); // share of others strictly worse
expect(betterThanPct(1.2, [1.2])).toBe(0);
expect(betterThanPct(1.2, [])).toBeNull();
```

- [ ] **Step 3:** Run `npm test -- scoring` → FAIL (module not found).
- [ ] **Step 4:** Implement in `src/lib/scoring.ts`. `betterThanPct` rounds to integer. Create `src/lib/types.ts` exactly as above and `src/lib/strings.ts` with the copy from the spec/mockup (`tahminEt: "Tahmin et"`, `sonrakiAraba: "Sonraki araba →"`, `herkesNasil: "HERKES NASIL TAHMİN ETTİ"`, `bugununSiralamasi: "BUGÜNÜN SIRALAMASI"`, `sen: "Sen"`, `cevap: "CEVAP"`, `mukemmel: "mükemmel"`, `yakinda: "Bugünün arabaları yakında"`, `paylas: "Sonucu paylaş"`, etc.).
- [ ] **Step 5:** `npm test -- scoring` → PASS. Commit "feat: scoring".

### Task 2: Formatting, input parsing, Istanbul day

**Files:**
- Create: `src/lib/format.ts`, `src/lib/day.ts`
- Test: `tests/lib/format.test.ts`, `tests/lib/day.test.ts`

**Interfaces:**
- Produces: `formatThousands(n: number): string`, `formatTL(n: number): string`, `formatMultiplier(m: number): string`, `formatShortTL(n: number): string`, `formatTurkishDate(isoDate: string): string`, `parseTLInput(raw: string): { ok: true; value: number } | { ok: false; error: 'empty' | 'invalid' | 'too_small' | 'too_large' }`, `istanbulDate(now?: Date): string`, `msUntilNextIstanbulMidnight(now?: Date): number`, constants `MIN_GUESS = 1_000`, `MAX_GUESS = 10_000_000_000`.

- [ ] **Step 1: Write the failing tests**

```ts
expect(formatThousands(1650000)).toBe('1.650.000');
expect(formatTL(1650000)).toBe('1.650.000 TL');
expect(formatMultiplier(1.18)).toBe('×1,18');
expect(formatMultiplier(1)).toBe('×1,00');
expect(formatShortTL(165000)).toBe('165B');
expect(formatShortTL(1650000)).toBe('1,65M');
expect(formatShortTL(16500000)).toBe('16,5M');
expect(formatShortTL(13000)).toBe('13B');
expect(formatShortTL(1300000)).toBe('1,3M');
expect(formatTurkishDate('2026-12-07')).toBe('7 Aralık');
// Review Focus 1
const ok = (s: string, v: number) => expect(parseTLInput(s)).toEqual({ ok: true, value: v });
ok('1.400.000', 1400000); ok('1400000', 1400000); ok('1400000 TL', 1400000);
ok('1 400 000', 1400000); ok('₺1.400.000', 1400000);
ok('1,4 milyon', 1400000); ok('1.4m', 1400000); ok('1,4M', 1400000);
ok('850 bin', 850000); ok('850b', 850000);
expect(parseTLInput('')).toEqual({ ok: false, error: 'empty' });
expect(parseTLInput('abc')).toEqual({ ok: false, error: 'invalid' });
expect(parseTLInput('-5')).toEqual({ ok: false, error: 'invalid' });
expect(parseTLInput('500')).toEqual({ ok: false, error: 'too_small' });
expect(parseTLInput('99 milyar')).toEqual({ ok: false, error: 'invalid' });
expect(istanbulDate(new Date('2026-12-07T20:59:00Z'))).toBe('2026-12-07');
expect(istanbulDate(new Date('2026-12-07T21:00:00Z'))).toBe('2026-12-08'); // 00:00 Istanbul
expect(msUntilNextIstanbulMidnight(new Date('2026-12-07T20:00:00Z'))).toBe(3_600_000);
```

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `formatShortTL`: B = thousand, M = million, 3 significant digits, trailing zeros trimmed, Turkish comma. `parseTLInput`: strip `TL`/`₺`/spaces; suffixes `milyon`/`m` ×1e6, `bin`/`b` ×1e3; a `.` followed by exactly-3-digit groups is a thousands separator, otherwise `.` and `,` are decimal; result rounded to integer, then range-checked. `istanbulDate` uses `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' })`.
- [ ] **Step 4:** Run → PASS. Commit "feat: formatting and day helpers".

### Task 3: Histogram maths

**Files:**
- Create: `src/lib/histogram.ts`
- Test: `tests/lib/histogram.test.ts`

**Interfaces:**
- Produces: constants `GUESS_BINS = 20`, `SCORE_BINS = 16`, `DOTS_THRESHOLD = 20`, `SCORE_AXIS_MAX = 6`; `guessPosition(guess: number, answer: number): number` (0..1, 0.5 = answer); `scorePosition(score: number): number` (0..1); `binCounts(positions: number[], binCount: number): number[]`; `buildGuessHistogram(guesses: number[], answer: number, yourGuess: number): GuessHistogram`.

- [ ] **Step 1: Write the failing test**

```ts
expect(guessPosition(100, 100)).toBe(0.5);
expect(guessPosition(1000, 100)).toBe(1);
expect(guessPosition(10, 100)).toBe(0);
expect(guessPosition(1, 100)).toBe(0);              // clamped
expect(guessPosition(1e10, 100)).toBe(1);            // clamped
expect(guessPosition(200, 100)).toBeCloseTo(0.5 + Math.log10(2) / 2);
expect(scorePosition(1)).toBe(0);
expect(scorePosition(6)).toBe(1);
expect(scorePosition(50)).toBe(1);
expect(binCounts([0, 0.5, 1, 1], 20)).toEqual([1, ...Array(9).fill(0), 1, ...Array(8).fill(0), 2]);
const h = buildGuessHistogram([100, 200, 50], 100, 200);
expect(h.total).toBe(3);
expect(h.dots).toHaveLength(3);                      // < 20 → dots
expect(h.youPos).toBeCloseTo(guessPosition(200, 100));
const many = buildGuessHistogram(Array(25).fill(100), 100, 100);
expect(many.dots).toBeNull();
expect(many.bins.reduce((a, b) => a + b)).toBe(25);
expect(many.bins.some(Number.isNaN)).toBe(false);
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: guess position `(clamp(log10(g/a), -1, 1) + 1) / 2`; score position `clamp(ln(s)/ln(6), 0, 1)`; bin index `min(n-1, floor(p*n))`. **Step 4:** Run → PASS. Commit "feat: histogram maths".

### Task 4: Database + game server logic

**Files:**
- Create: `supabase/` (via `supabase init`), `supabase/migrations/0001_init.sql`, `supabase/seed.sql`, `src/lib/supabase/admin.ts`, `src/server/game.ts`, `tests/helpers/db.ts`, `.env.example`
- Test: `tests/server/game.test.ts`

**Interfaces:**
- Consumes: Task 1 scoring, Task 2 `istanbulDate`, Task 3 `buildGuessHistogram`, `scorePosition`, `binCounts`, `SCORE_BINS`.
- Produces:
  - `type Db = SupabaseClient` and `createAdminClient(): Db` (reads `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; file starts with `import 'server-only'`).
  - `getTodayState(db: Db, playerId: string, now?: Date): Promise<TodayState>`
  - `submitGuess(db: Db, playerId: string, carId: string, guess: number, now?: Date): Promise<{ ok: true; reveal: CarReveal; results: DayResults | null } | { ok: false; error: 'day_over' | 'not_found' | 'invalid_guess' }>`
  - `getDayResults(db: Db, playerId: string, date: string): Promise<DayResults | null>`
  - `photoUrl(db: Db, path: string): string` (public URL in bucket `photos`)
  - Test helpers: `testDb(): Db`, `resetDb(db): Promise<void>`, `seedDay(db, date: string, prices: number[], opts?: { status?: ('approved'|'pulled')[] }): Promise<string[]>` (returns car ids in position order).

**Schema (`0001_init.sql`):**
```sql
create table cars (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft' check (status in ('draft','approved','pulled')),
  play_date date, position smallint check (position between 1 and 5),
  title text not null default '', city text, district text, listed_on date,
  specs jsonb not null default '{}'::jsonb, description text not null default '',
  photos jsonb not null default '[]'::jsonb,       -- [{path,width,height}]
  source_paths jsonb not null default '[]'::jsonb, -- originals in 'uploads'
  ai_warnings jsonb not null default '[]'::jsonb,
  price bigint check (price > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index cars_slot on cars (play_date, position) where play_date is not null;
create table guesses (
  player_id uuid not null, car_id uuid not null references cars(id) on delete cascade,
  guess bigint not null check (guess > 0), multiplier double precision not null check (multiplier >= 1),
  created_at timestamptz not null default now(), primary key (player_id, car_id)
);
-- daily scores are computed, not stored, so pulling a car recalculates automatically
create function day_scores(d date) returns table (player_id uuid, score double precision)
language sql stable as $$
  with day_cars as (select id from cars where play_date = d and status = 'approved')
  select g.player_id, exp(avg(ln(g.multiplier)))
  from guesses g join day_cars c on c.id = g.car_id
  group by g.player_id
  having count(*) = (select count(*) from day_cars)
$$;
alter table cars enable row level security;
alter table guesses enable row level security;   -- no policies: service role only
insert into storage.buckets (id, name, public) values ('photos','photos',true), ('uploads','uploads',false);
```
(Spec 5.6 lists a "daily results" table; computing it with `day_scores` is a deliberate change so that "Pull car" needs no recalculation job.)

- [ ] **Step 1:** `supabase init`, write the migration and `seed.sql` (5 approved cars for `current_date at time zone 'Europe/Istanbul'` with sample specs and placeholder photos), `supabase start`, `supabase db reset` → succeeds. Write `tests/helpers/db.ts` (local URL + service key from `supabase status`, via env in `vitest.config.ts`).
- [ ] **Step 2: Write the failing tests** (`tests/server/game.test.ts`, `beforeEach(resetDb)`, fixed `now = new Date('2026-12-07T09:00:00Z')`, date `'2026-12-07'`):
  - `not_live` when the date has only 4 cars.
  - live state lists 5 cars in position order and **no object anywhere in the returned state contains the key `price` or the value of any price** for unguessed cars (`JSON.stringify(state)` must not contain `"price"` nor `"1650000"`).
  - `submitGuess(p, car1, 1_400_000)` with price 1_650_000 → `ok`, `reveal.price === 1650000`, `reveal.multiplier ≈ 1.1786`; afterwards `getTodayState` includes that reveal.
  - `closerThanPct`: with other players' guesses giving multipliers [1.05, 1.5, 2] and mine 1.18 → `67`.
  - **(Review Focus 2)** submitting the same car twice (second guess different) → both `ok`, second returns the *first* reveal unchanged, one row in `guesses`.
  - **(Review Focus 3)** car of 2026-12-07 guessed with `now = 2026-12-07T21:00:00Z` → `{ ok: false, error: 'day_over' }`.
  - unknown car id → `not_found`; guess `0` or `MAX_GUESS + 1` → `invalid_guess`.
  - after guessing all 5, `results` is non-null, `results.score` equals `dailyScore` of the 5 multipliers, `players` counts only finished players, `betterThanPct` uses other finished players.
  - **(Review Focus 4)** with 5 cars, player A guessed cars 1–3, player B guessed all 5; car 3 is set to `pulled`: `getTodayState(A)` lists 4 cars (no car 3) and no reveal for car 3; A guesses 4 and 5 → `results.score` = geometric mean of A's multipliers for 1, 2, 4, 5; B's score likewise excludes car 3; `players === 2`.
- [ ] **Step 3:** Run `npm test -- game` → FAIL.
- [ ] **Step 4:** Implement `src/server/game.ts`. `submitGuess`: load the car; `not_found` unless `status = 'approved'`; `day_over` unless `play_date === istanbulDate(now)`; validate range; `insert ... on conflict do nothing`, then read back the stored row (that makes retries idempotent); build the reveal from all guesses for that car (`buildGuessHistogram`, `betterThanPct` against other players' multipliers); if the player has now guessed every approved car of the day, include `getDayResults`. `getDayResults` uses `rpc('day_scores', { d })`, `scorePosition` and `binCounts(…, SCORE_BINS)`.
- [ ] **Step 5:** Run → PASS. Commit "feat: schema and game server logic".

### Task 5: Player cookie + guess API

**Files:**
- Create: `src/middleware.ts`, `src/app/api/guess/route.ts`
- Test: `tests/api/guess.test.ts`

**Interfaces:**
- Consumes: Task 4 `submitGuess`, `createAdminClient`.
- Produces: cookie `pid` (UUID v4, httpOnly, sameSite `lax`, secure in production, maxAge 2 years) set by middleware on any page request that lacks it; `POST /api/guess` body `{ carId: string, guess: number }` → `200 { reveal, results }` | `400 { error: 'invalid_guess' }` | `404 { error: 'not_found' }` | `409 { error: 'day_over' }` | `401` when no valid `pid`.

- [ ] **Step 1:** Write failing tests that call the route handler with a `NextRequest` carrying a `pid` cookie against the local DB (seeded): 200 with reveal; 401 without cookie; 401 with non-UUID cookie; 400 for a string guess; 409 for a car from yesterday.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Middleware matcher excludes `_next`, static files and `/api/cron`. **Step 4:** Run → PASS. Commit "feat: player id and guess API".

### Task 6: Listing view, gallery, guess box, histogram components

**Files:**
- Create: `src/components/game/ListingView.tsx`, `PhotoGallery.tsx`, `GuessBox.tsx`, `Histogram.tsx`
- Test: `tests/components/listing.test.tsx`, `tests/components/histogram.test.tsx`, `tests/components/guessbox.test.tsx`

**Interfaces:**
- Consumes: types, `strings`, `format.ts`.
- Produces:
  - `<ListingView car={PublicCar} />` — layout A from the mockup (`.superpowers/brainstorm/*/content/game-screens.html`, option A): gallery, title, "city / district · ilan tarihi …", blurred `FAKE_PRICE_TEXT`, spec table (Yıl, KM, Yakıt / Vites, Renk, Boyalı, Değişen, Hasar kaydı, Kimden, plus kasa tipi / motor gücü / çekiş when present; rows with null values omitted), description. Exported `FAKE_PRICE_TEXT`.
  - `<PhotoGallery photos={string[]} />` — swipe/arrow navigation, "1 / 14" counter; renders `<img>` only for the current index and the next one.
  - `<GuessBox onSubmit={(value: number) => void} disabled={boolean} />` — `inputMode="numeric"`, live thousands formatting, "TL" suffix, shows the Turkish error for each `parseTLInput` error, calls `onSubmit` once per valid submit and disables until the parent re-enables.
  - `<Histogram title bins dots youPos answerPos? leftLabel centerLabel? centerSubLabel? rightLabel />` — SVG in the green reference style; when `dots` is non-null draws dots instead of bars; "Sen" tag at `youPos`; dashed line at `answerPos` when given.

- [ ] **Step 1: Write the failing tests**
  - ListingView: renders title and "98.000" for km; shows `FAKE_PRICE_TEXT` in an element with `aria-hidden="true"` and a class containing `blur` (`PublicCar` has no price field, so the type is the guard against a real price); shows "Değişen: Yok" when `changedParts` is empty; omits rows whose value is null (e.g. `sellerType: null` → no "Kimden" row).
  - PhotoGallery with 14 photos: exactly 2 `<img>` in the DOM; after "next", images 2 and 3; counter text "2 / 14".
  - GuessBox: typing "1400000" shows "1.400.000"; submitting "500" shows the too-small message and doesn't call `onSubmit`; double-clicking submit with a valid value calls `onSubmit` once.
  - Histogram: 20 `rect.bar` for 20 bins; with `dots` of length 3, 3 `circle.dot` and no bars; the "Sen" label exists.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit "feat: game components".

### Task 7: Game flow, reveal, results, share

**Files:**
- Create: `src/components/game/Game.tsx`, `RevealView.tsx`, `ResultsView.tsx`, `src/lib/share.ts`, `src/app/page.tsx`, `playwright.config.ts`, `e2e/play.spec.ts`
- Test: `tests/lib/share.test.ts`, `tests/components/game.test.tsx`

**Interfaces:**
- Consumes: Task 4 `getTodayState`, Task 5 API, Task 6 components.
- Produces: `shareText(date: string, results: DayResults, siteUrl: string): string`; `<Game initial={TodayState} />`.

Flow: `page.tsx` (dynamic, no caching) reads `pid` and renders `<Game initial={await getTodayState(...)} />`. `not_live` → `strings.yakinda` screen. Otherwise show the first car without a reveal (guess screen), or `ResultsView` if `results` is set. After a guess: `RevealView` (price, your guess, multiplier, `Histogram` with `answerPos=0.5` and labels `formatShortTL(price/10)`, `formatShortTL(price)` + "CEVAP", `formatShortTL(price*10)`; "%N oyuncudan daha yakın" hidden when `closerThanPct` is null; running average = `dailyScore` of multipliers so far; "Sonraki araba →" or, after the last car, "Sonucu gör"). `ResultsView`: score, "Bugün oynayan N kişinin %X'inden iyisin" (hidden when null), daily `Histogram` (labels "×1,0"/"mükemmel" and "×6+"), per-car list, share button (`navigator.share` if available, else clipboard + "Kopyalandı"), countdown from `msUntilNextIstanbulMidnight`. On `409` from the API → `router.refresh()`.

Share format:
```
Arabayı Fiyatla · 7 Aralık
×1,31
🟩🟨🟩🟩🟧
https://<site>
```
Square per car in position order: ≤1.15 🟩, ≤1.5 🟨, ≤2 🟧, else 🟥.

- [ ] **Step 1: Write the failing tests**
  - `shareText` for multipliers [1.09, 1.18, 1.62, 1.25, 2.4] and score 1.41 equals the exact 4-line string with `🟩🟨🟧🟨🟥`.
  - Game (fetch mocked): guess on car 1 → reveal shows "1.650.000 TL" and "×1,18"; "Sonraki araba →" shows car 2's title; a mocked `409` triggers `router.refresh` (**Review Focus 3**).
  - Game with `results` set renders ResultsView directly.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Playwright `e2e/play.spec.ts` against `npm run dev` with the seeded day: open `/`, guess five times, see "Sonucu paylaş"; reload → still on results; viewport 360×740 has no horizontal scroll. Run `npx playwright test` → PASS. Commit "feat: game flow and results".

### Task 8: Admin login and schedule overview

**Files:**
- Create: `src/lib/supabase/auth.ts`, `src/app/admin/login/page.tsx`, `src/app/admin/page.tsx`, `src/server/admin/cars.ts` (first part); modify `src/middleware.ts`
- Test: `tests/server/admin-cars.test.ts`, `tests/lib/auth.test.ts`

**Interfaces:**
- Produces: `isAdminEmail(email: string | null | undefined): boolean` (case-insensitive match with `ADMIN_EMAIL`); `isExtensionToken(header: string | null): boolean` (`Bearer <EXTENSION_TOKEN>`, constant-time compare, false when the env var is unset or shorter than 32 chars); `requireAdmin(req: Request): Promise<void>` for route handlers — passes for an admin session **or** a valid extension token, otherwise throws a 401 response; `listUpcoming(db: Db, from: string, days: number): Promise<{ date: string; filled: number; live: boolean }[]>`; `listDrafts(db: Db): Promise<{ id: string; title: string; createdAt: string }[]>`.

- [ ] **Step 1:** Failing tests: `isAdminEmail` true/false/undefined cases; `isExtensionToken` with right token, wrong token, missing header, unset env; `listUpcoming(db, '2026-12-07', 3)` with 5 cars on the 7th, 2 on the 8th → `[{filled:5,live:true},{filled:2,live:false},{filled:0,live:false}]` (`pulled` counts toward `filled`, `draft` doesn't).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Login = Supabase magic link (`signInWithOtp`, `shouldCreateUser: false`; the owner's user is created once in the Supabase dashboard). Middleware redirects `/admin/*` (except `/admin/login`) to login unless the session email passes `isAdminEmail`; `/api/admin/*` handlers call `requireAdmin()`. Admin home shows the next 14 days (date, `filled/5`, green when live) and drafts, plus a "Yeni araba" link. **Step 4:** Run → PASS. Commit "feat: admin login and schedule".

### Task 9: AI extraction + text check

**Files:**
- Create: `src/server/admin/extract.ts`, `src/lib/textCheck.ts`, `tests/fixtures/listing.html`
- Test: `tests/server/extract.test.ts`, `tests/lib/textCheck.test.ts`

`tests/fixtures/listing.html` is synthetic markup with the same structure as the samples, invented data only: `#classifiedDetail` containing a spec list, "İlan No 1111111111", a `<script>`, and `#classifiedDescription` with a phone number; three `img.s-image` thumbnails for listing 1111111111 (one with `data-source` `big_…`, one `x16_…`, one with only `lazy-src` `thmb_…`) plus one "similar listing" thumbnail for 2222222222. Task 12 reuses it.

**Interfaces:**
- Consumes: the listing HTML snapshot the extension sends (outerHTML of `#classifiedDetail`).
- Produces:
  - `htmlToText(html: string): string` (cheerio; drop `script`, `style`, `noscript`; collapse whitespace; remove `İlan No \d+` deterministically).
  - `type ExtractResult = { title: string; city: string | null; district: string | null; listedOn: string | null; specs: CarSpecs; description: string; warnings: string[] }`
  - `extractListing(ai: Anthropic, text: string): Promise<ExtractResult>` — one `messages.create` call, model `claude-haiku-5-5`, a single forced tool `save_listing` whose JSON schema has `make, model, engine, trim, city, district, listedOn`, the `CarSpecs` fields and `description` (no price field anywhere). `title` is composed in code as `make model engine trim` (not the seller's ad headline). System prompt (Turkish-aware) instructs: extract specs; rewrite the description keeping only car facts; remove phone numbers, prices and price hints ("son fiyat", "pazarlık payı …"), names, dealer/store names, URLs, listing numbers, contact instructions.
  - `type TextFlag = { start: number; end: number; reason: 'phone' | 'amount' | 'near_price' | 'keyword'; match: string }`; `flagText(text: string, price: number | null): TextFlag[]`.

- [ ] **Step 1: Write the failing tests**
  - `flagText('Aracım temiz, tel 0532 123 45 67', null)` → one `phone` flag covering the number; also `0 (531) 438 73 48` (the format seen in the samples), `+90 532 1234567` and `05321234567`.
  - `flagText('son fiyat 1.250.000 TL', null)` → `keyword` (fiyat) and `amount`.
  - `flagText('pazarlık payı 50 bin var', null)` → `keyword` and `amount`.
  - `flagText('1M5 olur', 1_500_000)` → `near_price`; `flagText('motor 1.6 TDI, 98.000 km', 1_650_000)` → no `near_price` and no `amount` (numbers followed by "km" are not amounts).
  - `flagText("WhatsApp'tan yazın, arayın", null)` → 2 `keyword` flags. Keyword list: `fiyat, pazarlık, takas, whatsapp, ara, arayın, arayınız, tel, telefon, iletişim, numara, mesaj`, whole words, case-insensitive with Turkish locale.
  - `htmlToText` on `tests/fixtures/listing.html` (synthetic, modelled on the sample markup) drops scripts and the `İlan No` line.
  - `extractListing` with a mocked client returning a valid tool call → fields mapped, `title === 'Renault Megane 1.5 dCi Icon'`, `warnings` empty.
  - **(Review Focus 5)** mocked client returning: no tool call / invalid JSON / missing fields / `km: "98.000 km"` string / an extra `price` field → an `ExtractResult` with nulls/empties where invalid, numeric `km` parsed when possible, no `price` key, non-empty `warnings`; mocked client throwing → same, with warning `'ai_failed'`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (validate the tool input field by field; never trust its types). **Step 4:** Run → PASS. Commit "feat: AI extraction and text check".

### Task 10: Photo pipeline

**Files:**
- Create: `src/server/admin/photos.ts`
- Test: `tests/server/photos.test.ts` (generate test images with `sharp` in-test)

**Interfaces:**
- Produces:
  - `detectSensitiveRegions(ai: Anthropic, image: Buffer): Promise<{ boxes: Box[]; drop: boolean; warning?: string }>` — one `claude-haiku-5-5` call per image (send a ≤1024 px JPEG copy; the API doesn't take AVIF), forced tool `report_regions` returning license plates, phone numbers and contact text as normalized boxes, plus `drop` when the image is mostly text or a screenshot. Invalid output or API error → `{ boxes: [], drop: false, warning: 'detect_failed' }`.
  - `processPhoto(input: Buffer, boxes: Box[]): Promise<{ data: Buffer; width: number; height: number }>` — accepts JPEG, PNG, WebP **and AVIF**; rotate per EXIF, resize to ≤1280 px wide, blur each box (expanded by 10 %, Gaussian sigma 25, composited back), WebP quality 72.
  - `blurStoredPhoto(db: Db, carId: string, index: number, box: Box): Promise<void>` — downloads that photo, `processPhoto` with the one box, uploads under a new random name, replaces the entry in `cars.photos`, deletes the old file.

- [ ] **Step 1:** Failing tests: `processPhoto` on a 3000×2000 JPEG → width 1280, WebP magic bytes, size < 250 KB; on an AVIF made with `sharp(...).avif()` → works (if it fails, the installed `sharp` lacks AVIF decode: stop and report); a box over a checkerboard region lowers that region's pixel variance while a far corner is unchanged; `detectSensitiveRegions` with mocked clients for valid, out-of-range boxes (clamped to 0..1), garbage and throw.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit "feat: photo pipeline".

### Task 11: Draft creation API + manual fallback

**Files:**
- Create: `src/server/admin/drafts.ts`, `src/app/api/admin/uploads/sign/route.ts`, `src/app/api/admin/cars/route.ts`, `src/app/admin/new/page.tsx`, `src/components/admin/UploadForm.tsx`
- Test: `tests/server/drafts.test.ts`, `tests/api/admin-cars.test.ts`

**Interfaces:**
- Consumes: Task 8 `requireAdmin`, Tasks 9–10.
- Produces:
  - `POST /api/admin/uploads/sign` `{ files: { name: string; type: string }[] }` (max 25) → `{ uploads: { path: string; token: string; signedUrl: string }[] }` — signed upload URLs in bucket `uploads`, paths `YYYY-MM-DD/<uuid>-<safe name>`, so files never pass through the Vercel function body limit.
  - `createDraftFromUploads(db: Db, ai: Anthropic, input: { htmlPath: string | null; photoPaths: string[] }): Promise<{ carId: string }>` — if `htmlPath`: download → `htmlToText` → `extractListing`; else an empty draft. For each photo, in order, max 20, concurrency 4: `detectSensitiveRegions` → skip if `drop` → `processPhoto` → upload to `photos/<uuid>.webp`. Inserts a `draft` car with `source_paths` (html + photos), `ai_warnings` (including per-photo warnings), no price.
  - `POST /api/admin/cars` `{ htmlPath: string | null, photoPaths: string[] }` → `{ carId, reviewUrl }`; `export const maxDuration = 60`. Both routes accept an admin session or the extension token (`requireAdmin(req)`).
  - Manual fallback page `/admin/new`: one drop zone "Fotoğraflar", uploads via the sign route, calls `POST /api/admin/cars` with `htmlPath: null`, redirects to the review page where the owner types the fields.

- [ ] **Step 1:** Failing integration tests (local Supabase; AI mocked): a stored synthetic `listing.html` + two 1600 px photos (one AVIF) → a draft with the mocked title, `price` null, 2 WebP photos in `photos`, both originals listed in `source_paths`; a photo the mock marks `drop` is skipped and noted in `ai_warnings`; AI throwing still yields a draft with warnings; `htmlPath: null` → empty-field draft with photos; routes return 401 without session or token and 200 with the token.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit "feat: draft creation API".

### Task 12: Chrome extension "Oyuna ekle"

**Files:**
- Create: `extension/manifest.json`, `extension/src/collect.ts`, `extension/src/content.ts`, `extension/src/background.ts`, `extension/src/options.ts`, `extension/options.html`, `extension/build.mjs`, `extension/README.md` (uses `tests/fixtures/listing.html` from Task 9)
- Test: `tests/extension/collect.test.ts`

**Interfaces:**
- Consumes: Task 11 API (`/api/admin/uploads/sign`, `/api/admin/cars`).
- Produces:
  - `collectListing(doc: Document): { listingNo: string | null; html: string | null; photoUrls: string[] }` — `listingNo` from the `İlan No (\d+)` text; `html` = `#classifiedDetail` outerHTML; `photoUrls` = `data-source` of `img.s-image` (fallback `lazy-src`) whose filename contains `_<listingNo>`, upgraded to the largest size (`thmb_`/`x5_` → `x16_`), de-duplicated, page order.
  - Manifest V3: content script on `https://www.sahibinden.com/ilan/*` adds a fixed "Oyuna ekle" button; `host_permissions`: `https://*.shbdn.com/*` plus the game site from options; `permissions`: `storage`. Options page stores `siteUrl` and `token` in `chrome.storage.local`.
  - Click flow (background service worker): run `collectListing` → if `listingNo` or `html` is missing, or `photoUrls` is empty, show "Bu sayfada ilan bulunamadı" and stop. Otherwise fetch each photo (sequential, max 20); ask the sign route for `listing.html` + photo uploads; PUT each file to its signed URL; `POST /api/admin/cars`; open `reviewUrl` in a new tab. The button shows progress ("Fotoğraflar 3/14…") and a Turkish error message on any failure (401 → "Ayarlar: anahtar hatalı").

- [ ] **Step 2: Write the failing test** (Step 1 is the Task 9 fixture)

```ts
const r = collectListing(parse(fixture));
expect(r.listingNo).toBe('1111111111');
expect(r.html).toContain('id="classifiedDetail"');
expect(r.photoUrls).toHaveLength(3);
expect(r.photoUrls.every(u => u.includes('_1111111111'))).toBe(true);
expect(r.photoUrls.some(u => u.includes('thmb_'))).toBe(false);
expect(collectListing(parse('<html><body>başka sayfa</body></html>')))
  .toEqual({ listingNo: null, html: null, photoUrls: [] });
```

- [ ] **Step 3:** Run `npm test -- collect` → FAIL. **Step 4:** Implement `collect.ts`, then content/background/options; `node extension/build.mjs` bundles to `extension/dist`. **Step 5:** Run → PASS.
- [ ] **Step 6:** Manual check with the owner (needs the local app running and the extension loaded unpacked from `extension/dist` via `chrome://extensions` → Developer mode): on one real listing, click "Oyuna ekle" → a draft opens with the right title, all gallery photos (count matches the gallery), plates blurred, no "similar listings" photos. Write install + settings steps in `extension/README.md`. Commit "feat: Chrome extension intake".

### Task 13: Review, edit, schedule, approve, pull

**Files:**
- Create: rest of `src/server/admin/cars.ts`, `src/app/api/admin/cars/[id]/route.ts`, `.../approve/route.ts`, `.../pull/route.ts`, `.../photos/blur/route.ts`, `src/app/admin/cars/[id]/page.tsx`, `src/components/admin/CarEditor.tsx`, `PhotoManager.tsx`, `FlaggedText.tsx`
- Test: `tests/server/admin-cars.test.ts` (extend)

**Interfaces:**
- Consumes: Task 6 `ListingView`, Task 9 `flagText`, Task 10 `blurStoredPhoto`.
- Produces:
  - `type CarPatch = Partial<{ title: string; city: string | null; district: string | null; listedOn: string | null; specs: CarSpecs; description: string; price: number; photos: { path: string; width: number; height: number }[]; playDate: string | null; position: number | null }>` (`photos` may only reorder/remove existing entries).
  - `updateCar(db: Db, id: string, patch: CarPatch): Promise<{ ok: true } | { ok: false; error: 'price_locked' | 'slot_taken' | 'invalid_photos' | 'not_found' }>`
  - `approveCar(db: Db, id: string): Promise<{ ok: true } | { ok: false; errors: ('no_price' | 'no_title' | 'no_photos' | 'too_many_photos' | 'no_slot')[] }>` — on success deletes the car's `source_paths` from `uploads` and clears the column.
  - `pullCar(db: Db, id: string): Promise<void>` — sets `status = 'pulled'`.
  - Editor page: left = form (price input via `GuessBox`-style formatting, all fields, play date + position select), right = live `ListingView` preview; description shown through `FlaggedText` (yellow highlight per `flagText(description, price)`); `ai_warnings` listed at top; PhotoManager (reorder, remove, draw a rectangle → `POST .../photos/blur { index, box }`); buttons "Onayla" (shows `approveCar` errors in Turkish) and, for approved cars, "Yayından kaldır" (pull) with a confirm dialog.

- [ ] **Step 1: Write the failing tests**
  - `updateCar` price change succeeds while no guesses exist; after one guess → `price_locked`; changing description after guesses → ok.
  - Two cars to the same `(playDate, position)` → second `slot_taken`.
  - `approveCar` on a draft missing price, photos and slot → all three errors; with 13 photos → `too_many_photos`; valid → ok, status `approved`, `uploads` objects deleted.
  - `pullCar` then `getTodayState` (Task 4) no longer lists it.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit "feat: review, approve, pull".

### Task 14: Retention cron + deployment

**Files:**
- Create: `src/server/cleanup.ts`, `src/app/api/cron/cleanup/route.ts`, `vercel.json`, `docs/deploy.md`
- Test: `tests/server/cleanup.test.ts`

**Interfaces:**
- Produces: `purgeOldPhotos(db: Db, today: string): Promise<number>` — for cars with `play_date < today - 30 days` and non-empty `photos`, delete the files and set `photos = '[]'`; returns files deleted. `GET /api/cron/cleanup` requires `Authorization: Bearer ${CRON_SECRET}`; `vercel.json`: `{ "crons": [{ "path": "/api/cron/cleanup", "schedule": "0 1 * * *" }] }`.

- [ ] **Step 1:** Failing test: cars on today−31 and today−30 with photos → only the first is purged; route returns 401 without the secret.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit "feat: photo retention cron".
- [ ] **Step 5:** Write `docs/deploy.md` for the owner, then do it together: create the Supabase project (owner), `supabase link` + `supabase db push`; create the admin user in Supabase Auth; create the Vercel project from the repo (owner); set env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `ADMIN_EMAIL`, `CRON_SECRET`, `EXTENSION_TOKEN` (random, ≥32 chars), `NEXT_PUBLIC_SITE_URL` (all listed in `.env.example`); point the extension's options at the live site and token; set a monthly spend limit on the Anthropic key; add the site URL to Supabase Auth redirect URLs.
- [ ] **Step 6:** Verify on the deployed site: log in to `/admin`, send one real listing with the extension, approve it into tomorrow; on the phone, `/` shows "Bugünün arabaları yakında" or today's game; `curl` the cron route without the secret → 401. Commit "docs: deployment".
