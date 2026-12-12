# SDD ledger — plan: docs/superpowers/plans/2026-12-07-car-price-game.md

Spec: docs/superpowers/specs/2026-12-07-car-price-game-design.md (reachable)
Branch: feat/car-price-game (from main @ ce405ce, docs only)
Env: node v26.11.0, npm 11.20.0, Docker 29.9.3 (Docker Desktop started by controller), Supabase CLI not installed → use `npx supabase`.

## Pre-flight scan

| Tasks | Shared file / interface | Finding |
|---|---|---|
| 1 (self) | scaffold + git init | Repo already exists (controller ran git init, branch feat/car-price-game). Dir is non-empty (docs/, .gitignore) → create-next-app may refuse. RULING below. |
| 1 → all | types.ts, strings.ts | Produced in 1, consumed by 4,6,7,9,10,13. Consistent. |
| 1 → 4,7 | scoring fns | Signatures match uses in 4 (closerThanPct via betterThanPct), 7 (running avg via dailyScore). OK |
| 2 → 6,7,13 | format.ts | parseTLInput used in 6 GuessBox and 13 price input; formatShortTL in 7. OK |
| 3 → 4 | histogram fns | buildGuessHistogram/scorePosition/binCounts consumed by 4. binCounts test arithmetic checked: 20 entries. OK |
| 4 (self) | tests vs code | closerThanPct example (2/3 → 67) and 1650000/1400000 ≈1.1786 checked. OK |
| 4 → 5,7,13 | getTodayState/submitGuess | 5 wraps submitGuess; 13 test calls getTodayState after pull. OK |
| 4 (self) | seed photos | Seed cars need photos; storage files may not exist locally → broken images in dev. RULING below. |
| 5 ↔ 7 | middleware pid cookie vs page.tsx | On a first visit the cookie is set on the response, so page.tsx `cookies()` won't see it. RULING below. |
| 5 ↔ 8 | src/middleware.ts | 8 extends 5's middleware (/admin guard). Sequential, OK |
| 6 → 7,13 | ListingView, GuessBox, Histogram | 13 reuses ListingView for preview and GuessBox-style price formatting. OK |
| 7 (self) | shareText example | [1.09,1.18,1.62,1.25,2.4] → 🟩🟨🟧🟨🟥 matches thresholds. OK |
| 8 → 11,13 | requireAdmin(req) | Signature with req used by 11 and 13 routes. OK |
| 8 → 13 | src/server/admin/cars.ts | 8 creates listUpcoming/listDrafts; 13 adds update/approve/pull. OK |
| 9 → 12 | tests/fixtures/listing.html | Created in 9, reused in 12. OK |
| 9,10 → 11 | extractListing(ai, text), detect/processPhoto | 11 consumes exact signatures. OK |
| 10 → 13 | blurStoredPhoto | OK |
| 11 → 12 | sign + cars API | 12 uses signedUrl from sign route (11 returns path, token, signedUrl). OK |
| spec ↔ plan | 5.6 daily results table vs computed day_scores() | Plan documents deliberate deviation. RULING below. |
| spec ↔ plan | 5.2 localStorage + cookie vs cookie only | RULING below. |

## Rulings

- Ruling: Task 1 skips `git init` (already done) and scaffolds create-next-app into a temp dir, then moves files in, merging .gitignore — avoids the non-empty-dir refusal — cost if wrong: minor rework of scaffold.
- Ruling: Seed photos in Task 4 may point at files uploaded by the seed/test helper, or be missing; dev images being broken is acceptable until Task 11 — cost: cosmetic in local dev only.
- Ruling: Task 5 middleware must also forward a newly minted pid to the current request (NextResponse.next({ request: { headers } }) with the cookie header updated) so page.tsx sees it on the first visit — otherwise first-time visitors get no pid — cost if wrong: first visit breaks.
- Ruling: computed day_scores() replaces a stored daily-results table (plan's documented choice; spec 5.6 is "conceptual") — pulling a car needs no recalculation — cost: heavier read query at very high traffic.
- Ruling: httpOnly cookie alone is the anonymous player id (spec 5.2 mentions localStorage too); the server is the only reader, so the cookie satisfies the intent — cost: none known.

## Progress
Task 1: dispatched (base ce405ce, implementer a886990831eac2784, sonnet)
Task 1: implementer DONE_WITH_CONCERNS (observations only: Next 16.5 scaffold, @types/node ^22) — proceeding to review
Task 1: review → Needs fixes (1 Important: .gitignore `.env*` swallows planned .env.example)
Task 1: minor (deferred): layout.tsx lang="en" + "Create Next App" title and demo page.tsx — Task 7 replaces page.tsx; must set lang="tr" + strings.appName title
Task 1: minor (deferred): unused public/*.svg boilerplate
Task 1: minor (deferred): dailyScore doesn't validate inputs ≥1/finite (inputs come from multiplier())
Task 1: fix round 1/5 (1 addressed, 0 open — .gitignore .env*; commits 75260a3..6fc2336)
Task 1: minor (deferred): .gitignore `.env` no longer ignores .env.production/.development/.test — prefer `.env*` + `!.env.example`
Task 1: complete (commits ce405ce..6fc2336, review clean)
Task 2: dispatched (base 6fc2336, sonnet)
Task 2: implementer DONE (d944a29) — review dispatched
Task 2: review → Needs fixes (1 Important, partly plan-mandated: "1.250m"/"1.250 milyon" → 1.25 billion)
Task 2: Ruling: with an m/milyon suffix, "." and "," are always decimal ("1.250 milyon" → 1.250.000); with b/bin the dot-thousands rule stays ("1.500 bin" → 1.500.000, since 1,5 bin TL is never a car price) — a milyon-scale value with 3 decimals is far likelier than >1 billion TL — cost if wrong: an unusual input parses differently than the brief's literal rule.
Task 2: minor (deferred): "250,000"/"1,000" (US commas) parse as 250/1 → misleading "En az 1.000 TL" error
Task 2: minor (deferred): "0.500" read as 500; "MİLYON" (dotted İ) → invalid; formatShortTL 1e11 → "100000M"; formatTurkishDate no validation; error-code→string mapping not yet wired (Task 6)
Task 2: controller correction — '1,5 bin' = 1500 ≥ MIN_GUESS is ok (my ruling's too_small example was wrong); implementer tested 0,5 bin → too_small instead
Task 2: fix round 1/5 (1 addressed, 0 open — milyon decimals; commits d944a29..14df3ff)
Task 2: minor (deferred): fix report lacked pasted vitest output; duplicate '850 bin' assertion
Task 2: complete (commits 6fc2336..14df3ff, review clean)
Task 3: dispatched (base 14df3ff, sonnet)
Task 3: implementer DONE (864f657) — review dispatched
Task 3: review → Needs fixes (2 Important: scorePosition(negative) → NaN; binCounts silently drops NaN positions)
Task 3: minor (deferred): NaN guess maps to centre (0.5) — counts corrupt guess as perfect; no 19/20 boundary tests for DOTS_THRESHOLD; dots test checks length only
Task 3: fix round 1/5 (2 addressed, 0 open — scorePosition NaN, binCounts NaN; commits 864f657..a3bb29e)
Task 3: complete (commits 14df3ff..a3bb29e, review clean)
Task 4: dispatched (base a3bb29e, sonnet)
Task 4: implementer DONE (87cd542); env note: host disk ~97% full, reduced Supabase stack — review dispatched
Task 4: implementer agent stopped by controller (kept re-sending its report while a background watcher ran); fix rounds will use a fresh implementer with the report file
Task 4: review (opus) → Needs fixes (1 Critical: 1,000-row API cap breaks reveals/results; 2 Important: O(N²) load — results on every guess; no guesses(car_id) index [plan-mandated])
Task 4: Ruling: index finding is plan-mandated but the spec (free plan, a few thousand players) wins — add the index.
Task 4: Ruling: aggregate in SQL via two RPCs (per-car stats incl. 20 bins/total/others-worse/raw guesses when <20; per-day stats incl. my score/players/worse count/16 bins). Bin formula in SQL must equal TS guessPosition/binCounts & scorePosition — enforced by a consistency test against the TS functions — cost: binning logic exists in two languages.
Task 4: minor (deferred): submitGuess doesn't check day is live (car moved back to draft); approved car with null price → untyped throw in multiplier(); perCar `?? 1` fallback hides inconsistency; tests ignore setup results (submitGuess w/o expectOk, update errors unchecked); resetDb wipes local seed + parallel DB test files would race; no 20:59:59Z acceptance test; game.ts lacks its own `import 'server-only'`
Task 4: fix round 1 dispatched (fresh implementer, opus — original stopped)
Task 4: fix round 1/5 (3 addressed, 0 open — row cap, O(N²), car_id index; commits 87cd542..e9c2707)
Task 4: minor (deferred): hasFinishedDay costs 2 small queries per guess; dots sorted by value; libm vs V8 log10 ulp at bin edges (tested)
Task 4: complete (commits a3bb29e..e9c2707, review clean)
Task 5: dispatched (base e9c2707, sonnet)
Task 5: implementer DONE (87eb138, 280cd28; Next 16 → src/proxy.ts; matcher excludes all /api; vitest fileParallelism false) — review dispatched
Task 5: review → Approved (no Critical/Important)
Task 5: minor (deferred): secure cookie flag untested; matcher excludes all /api (broader than brief); uncaught submitGuess errors → bare 500 in route.ts
Task 5: complete (commits e9c2707..280cd28, review clean)
Task 6: dispatched (base 280cd28, sonnet)
Task 6: implementer DONE (04bdef5; not viewed in browser — Task 7 e2e covers 360px) — review dispatched
Task 6: review → Needs fixes (1 Important: GuessBox unlock depends on a rendered disabled true→false edge — can lock forever)
Task 6: Ruling: GuessBox `onSubmit: (value: number) => void | Promise<unknown>`; it locks from submit until the returned promise settles (sync return → unlocks immediately), and is additionally locked while `disabled` is true. No edge detection. Task 7 awaits its fetch inside onSubmit — cost: tiny interface widening.
Task 6: minor (deferred): gallery index not clamped when photos shrink (parent should key by car id); gallery focusable div lacks role/label, swipe ignores vertical delta; Histogram h5 skips heading levels; GuessBox error not linked via aria-describedby; GuessBox tests lack invalid/too_large cases
Task 6: fix round 1/5 (1 addressed, 0 open — GuessBox lock; commits 04bdef5..92b26be)
Task 6: minor (deferred): unmount test may not prove mountedRef guard on React 19; report Concerns line stale; parent must set disabled after a sync onSubmit
Task 6: complete (commits 280cd28..92b26be, review clean)
Task 7: dispatched (base 92b26be, sonnet) — carries Task 1 minor (layout lang/title, demo page) and Task 6 minor (key gallery by car id)
Task 7: implementer DONE (7ff27cd) — review dispatched
Task 7: review → Approved (no Critical/Important)
Task 7: minor (deferred): ResultsView "Bugün oynayan N kişinin %X'inden iyisin" inline, not in strings.ts; clipboard failure swallowed silently; all-guessed-but-results-null renders bare TopBar; Game seeds state from `initial` once — a non-day-change 409 would refresh without reset (none today); daily histogram left label single string
Task 7: complete (commits 92b26be..7ff27cd, review clean)
Task 8: Ruling: magic link needs a code-exchange route → allow extra file src/app/admin/auth/callback/route.ts (exempt from the /admin guard with /admin/login); guard lives in src/proxy.ts (Next 16) — cost: one unplanned file.
Task 8: dispatched (base 7ff27cd, sonnet)
Task 8: implementer DONE (49eaaa5; proxy now async; guard tests written after impl) — review dispatched
Task 8: review (opus) → Needs fixes (2 Important: enable_signup true + confirmations off lets anyone self-register as ADMIN_EMAIL when the owner user doesn't exist; requireAdmin setAll(){} drops refreshed tokens under rotation + decodeURIComponent outside try → 500)
Task 8: minor (deferred): proxy matcher skips dotted paths & server actions bypass proxy — every later admin page/action (Tasks 11, 13) must call getAdminEmail()/requireAdmin itself; positive guard paths untested, unstubAllEnvs in test body; 3 copies of supabase client/env setup, proxy imports next/headers via auth.ts; /admin/* no longer gets pid (harmless); listUpcoming days<=0 breaks; ISO dates on admin home; Supabase API 422 reveals non-registered emails (built-in)
Task 8: fix round 1 dispatched (resume implementer)
Task 8: fix round 1/5 (2 addressed, 0 open — sign-up hole (enable_signup false + email_confirmed_at gate), requireAdmin refresh/500; commits 49eaaa5..b177d39)
Task 8: minor (deferred): no positive test for an admin session passing requireAdmin; email_confirmed_at gate unit-tested only; fix report quoted no raw test output; requireAdmin now needs a request context (fails closed to 401)
Task 8: complete (commits 7ff27cd..b177d39, review clean)
Task 14: carry — deploy docs must say: hosted Supabase sign-ups disabled, owner user created in dashboard, callback URL in redirect allow-list
Task 9: dispatched (base b177d39, sonnet) — fixture tests/fixtures/listing.html created here per Task 12 Step 1 description
Task 9: implementer DONE_WITH_CONCERNS (23ec612; observations: unitless 'm' = million false positive, whole-word keywords miss suffixed forms like 'fiyatı', htmlToText scoped to #classifiedDetail) — review dispatched
Task 9: review → Needs fixes (3 Important: suffixed Turkish keywords slip (fiyatı, telefonum, aramayın…) [partly plan-mandated: "whole words"]; phone groupings 05 32 123 45 67 / 532 12 34 567 missed; space-grouped thousands "1 250 000" and "850K" invisible)
Task 9: Ruling: keyword rule becomes stem-prefix matching (word must START with a stem: fiyat, pazarlık, takas, whatsapp, telefon, tel (whole word only — "tel" prefix would hit "telaş"), numara, mesaj, iletişim/iletisim, ara- forms via explicit list incl. aramayın/arayabilirsiniz) — the spec's intent is catching leaks in Turkish, an agglutinative language; plan's "whole words" defeats it — cost if wrong: more false positives for the owner to dismiss.
Task 9: Ruling: Review Focus 5 ("AI-proposed text is flagged if it contains amounts") is pinned in Task 9 too: extractListing runs flagText on the composed title, city/district and description and adds a `text_flagged:<field>` warning; Task 13's review page still highlights flags live — cost: one extra warning code.
Task 9: minor (deferred): yearLike branch untested; KM 98.000 / 98 bin km false positives; malformed-input tests assert only warnings.length>0; listedOn accepts 2026-99-99, negative km/damage; catch{} discards AI error reason; htmlToText falls back to whole body w/o #classifiedDetail; inline a/span/b padding splits words
Task 9: fix round 1 dispatched (resume implementer)
Task 9: fix round 1/5 (4 addressed, 0 open — Turkish suffix stems, phone groupings, spaced amounts/K, text_flagged warnings; commits 23ec612..61a5e27)
Task 9: minor (deferred): inPhone scan O(numbers×phones) — ~6 s on 360k-char adversarial input (cap text length or use sorted ranges); number starting before a phone span not suppressed; 10-digit listing number flagged as amount; fix round had no RED evidence
Task 9: complete (commits b177d39..61a5e27, review clean)
Task 10: dispatched (base 61a5e27, sonnet)
Task 10: implementer DONE (63d57f8; sharp ^0.35.6 direct dep, AVIF ok) — review dispatched
Task 10: review → Needs fixes (2 Important: lossy input-format intermediates (AVIF re-encode per blur box — slow/memory-heavy on Hobby); concurrent blurStoredPhoto can restore a deleted path (read-modify-write + delete))
Task 10: minor (deferred): old-file delete failure throws after success; invalid box silently skipped in blurStoredPhoto; misleading "0..-1" message when photos not array; PNG alpha → black bg in detection JPEG (flatten white); edge-clamp test asserts dims only; blurStoredPhoto failure paths untested, redundant resetDb; vitest CJS config warning (pre-existing)
Task 10: fix round 1 dispatched (resume implementer)
Task 10: fix round 1/5 (2 addressed, 0 open — single raw-buffer encode, CAS on blurStoredPhoto; commits 63d57f8..2beab5e)
Task 10: minor (deferred): empty-box check runs after processPhoto work; CAS failure surfaces as error — Task 13 caller should show "retry"
Task 10: complete (commits 61a5e27..2beab5e, review clean)
Task 12: carry — the extension PUTs to Supabase signed upload URLs: host_permissions must cover the Supabase project host (from options or derived from signedUrl), not only the game site
Task 11: dispatched (base 2beab5e, sonnet)
Task 11: implementer DONE (213adff) — review dispatched
Task 11: review (opus) → Needs fixes (1 Important: 60 s limit unmanaged — SDK default 10-min timeout + 2 retries, extraction before photos; overrun loses draft, orphans WebPs, double AI spend on retry)
Task 11: minor (deferred): duplicate photoPaths shift warning indexes; htmlPath also in photoPaths duplicated in source_paths; orphaned originals in uploads after failed/retried create (needs sweep or client cleanup); sign route catch doesn't log; confusing 'MEG' assertion in drafts.test
Task 11: fix round 1 dispatched (resume implementer; also folding minors: bucket size/mime limits, shared type allowlist, empty_draft 400, AI-throw route test)
Task 11: fix round 1/5 (1 addressed + 4 folded minors, 1 new open — in-flight photos at the 50 s deadline can still overrun 60 s on a hanging API (15 s × retry ≈ 31 s per vision call); commits 213adff..f5a425a)
Task 11: minor (deferred): `started` excludes cold start; 2 MB photos limit untested on noisy 1280 px WebP (failure → photo_failed, non-fatal)
Task 11: fix round 2 dispatched (resume implementer)
Task 11: Ruling: a photo whose detect call times out is kept with a detect_failed:<i> warning (not dropped) — the owner reviews every photo before approval and Task 13's review page must surface per-photo warnings — cost if wrong: an unscanned photo relies on the owner's eye.
Task 11: fix round 2/5 (1 addressed, 0 open — in-flight detect bounded by remaining budget, maxRetries 0; commits f5a425a..dc2e485)
Task 11: minor (deferred): skip-photo test has ~200 ms timing margin (flake risk under load); round-2 fix report lacked full-suite output — controller verified: 21 files / 220 tests passed
Task 11: complete (commits 2beab5e..dc2e485, review clean)
Task 13: carry — review page must show per-photo ai_warnings (detect_failed:<i>, photo_dropped, photo_skipped_timeout) so the owner checks unscanned photos; CAS "retry" error from blurStoredPhoto shown as retry message; admin pages/actions call getAdminEmail()/requireAdmin themselves
Task 12: Ruling: game site + Supabase host are configured in options, so the manifest uses fixed host_permissions https://*.shbdn.com/* and optional_host_permissions for https://*/* + http://localhost/*, requested via chrome.permissions.request when the owner saves options — cost: one extra permission prompt.
Task 12: Ruling: extension keeps its own Turkish strings in extension/src/strings.ts (separate bundle; src/lib/strings.ts is the app's) — cost: two string files.
Task 12: Ruling: Step 6 (manual check on a real listing) is the owner's, done after Task 12 review with the owner; implementer never visits sahibinden.com.
Task 12: dispatched (base dc2e485, sonnet)
Task 12: implementer DONE_WITH_CONCERNS (369b80c; Supabase origin requested on options Save, not at click — no permissions API/gesture there, documented; nothing run in real Chrome) — review dispatched
Task 12: review (opus) → Needs fixes (2 Important: MV3 worker killed during the up-to-60 s create POST (30 s idle + fetch-response >30 s rule) → no review tab, retry duplicates draft; options Save rejects http://127.0.0.1 (not in optional_host_permissions) unhandled, taking the site permission down with it)
Task 12: Ruling: network work runs in an offscreen document (chrome.offscreen, "offscreen" permission; private unpacked extension, so reason choice isn't store-reviewed); the worker keeps itself alive with a 20 s getPlatformInfo heartbeat while awaiting the offscreen result, then opens the tab; minimum_chrome_version 116 — a heartbeat alone can't beat Chrome's fetch-response >30 s termination — cost: one extra extension page.
Task 12: minor (deferred): misleading "Taslak oluşturulamadı" on origin mismatch after the draft exists; thin intake tests (mixed skipped batch, FormData fields/token param unasserted); photoType could use ALLOWED_IMAGE_TYPES directly
Task 12: fix round 1 dispatched (resume implementer; folding minors: https-only remote site, storage setAccessLevel TRUSTED_CONTEXTS, permissions.request before storage await, context-invalidated try/catch, shbdn-only photo URL check in worker, show skipped/truncated counts)
Task 12: fix round 1/5 (1 addressed + 4 minors, 1 open — offscreen used chrome.offscreen.hasDocument (Chrome 150+) while minimum_chrome_version is 116; commits 369b80c..5ed6fb4)
Task 12: fix round 2 dispatched (resume implementer; also folding: set busy flag before first await (two-tab race), overall ~150 s timeout on the offscreen result)
Task 12: fix round 2/5 (1 addressed + 2 minors, 0 open — getContexts for Chrome 116+, sync busy flag, 150 s timeout; commits 5ed6fb4..149e9e8)
Task 12: minor (deferred): offscreen messages carry no run id — a stale result could reach the next run if closeDocument failed silently
Task 12: complete (commits dc2e485..149e9e8, review clean) — Step 6 owner manual check on a real listing PENDING (after Task 13, needs review page)
Task 13: Ruling: Task 13 mutation routes (edit/approve/pull/blur) require an admin SESSION, not the extension token — least privilege; the extension only needs sign + create — cost: a small session-only guard variant.
Task 13: Ruling: photos removed via updateCar are deleted from the photos bucket after the DB update succeeds — otherwise they are orphaned forever (retention only sweeps by play date of referenced photos) — cost: removal is irreversible.
Task 13: Ruling: approveCar only from 'draft'; editing an approved car keeps it approved; clearing the slot of an approved car is rejected (error 'no_slot') — keeps "live day = 5 approved/pulled" intact — cost: owner must pull, not unschedule, a live car.
Task 13: dispatched (base 149e9e8, sonnet)
Task 13: implementer DONE_WITH_CONCERNS (1334072; price lock as DB trigger migration 0004; warnings re-keyed on reorder; not exercised in a real browser) — review dispatched
Task 14: carry — retention cron also sweeps uploads: source_paths of approved cars (left when approve-time delete failed) and orphaned uploads older than ~7 days not referenced by any draft
Task 13: review (opus) → Needs fixes (2 Important: updateCar can move/clear slots of approved/pulled cars → breaks live day, moves guesses to another day; PhotoManager blur rectangle keeps tracking the mouse after pointerup → plate partly unblurred)
Task 13: Ruling: slot (playDate/position) is frozen for pulled cars always, and for approved cars once play_date <= today (Istanbul) or any guess exists (error 'slot_locked'); an approved future car with no guesses may move to another free slot (never cleared — no_slot) — protects live days and guess→day mapping — cost: owner must pull, not move, a car that is live or has been played.
Task 13: minor (deferred): READ COMMITTED window between trigger exists-check and a concurrent guess commit; abandoned drafts hold slots silently (listUpcoming shows free); no test for updateCar's own photos CAS conflict; FlaggedText test asserts >=2 marks only; detect_failed badge persists after manual blur
Task 13: fix round 1 dispatched (resume implementer; folding minors: trigger search_path, status guard on update, Yakıt/Vites to strings.ts, numOrNull NaN + cleared price feedback, pull route malformed id → 404, fix "drafts have no slot" comment)
Task 11: flaky test found by controller (1 of 3 full runs): tests/server/drafts.test.ts 'passes detect a timeout within the remaining budget' — fix dispatched to Task 11 implementer (test-only)
Task 13: fix round 1/5 (2 addressed + 7 minors, 0 open — slot lock for pulled/live/guessed cars, blur drag ends on release; commits 1334072..5f6fe28)
Task 13: minor (deferred): approved future car can be moved onto today/a past date (target date unrestricted — could make a day live mid-day or orphan it); guess-count check vs update not atomic; err.conflict text mentions photos for a status conflict too; 0004 edited in place (fine — never applied outside this branch)
Task 13: complete (commits 149e9e8..5f6fe28, review clean)
Controller: cost policy from owner request — scoped re-reviews on haiku; no more folding minors into fix rounds (they go to the final sweep); Task 14 implementer on haiku/sonnet; final review model to be asked.
Task 11: flake fix (test-only, d452e15): Date.now frozen / fake clock; 5/5 focused + 2x full 294/294 — no re-review (test-only, controller-found); deferred: 'stops starting photos after the deadline' still uses real 150/300 ms timers
Task 14: Ruling: implementer does Steps 1–4 + writes docs/deploy.md (Step 5 doc only); the actual deploy and Step 6 verification happen with the owner after the final review — account creation and publishing are the owner's — cost: deploy not verified inside the task.
Task 14: dispatched (base d452e15, haiku — cost policy)
Controller: owner ruling — final whole-branch review on Opus 5.5 (model: opus). Owner wants the project moved to a durable folder and later phases run in separate chats; move after Task 14 finishes (no agent writing).
Task 14: implementer DONE_WITH_CONCERNS (ccf6062, 9855a3a; NEXT_PUBLIC_SITE_URL unused; console paths in deploy.md unverified) — review dispatched (sonnet)
Task 14: review → Approved (no Critical/Important)
Task 14: minor (deferred, FIX IN FINAL SWEEP — owner-facing): deploy.md:69 says "three random secrets" — extension key IS EXTENSION_TOKEN (two secrets); cron route lacks maxDuration 60; cleanup cars selects lack .range (1000-row cap, theoretical); deleted count overstated when column clear fails; no 7-day boundary test, loose >=1 assertions, pagination untested; NEXT_PUBLIC_SITE_URL unused but listed required; Site URL ↔ Vercel address ordering in deploy.md
Task 14: complete (commits d452e15..9855a3a, review clean)
ALL TASKS 1–14 COMPLETE. Next: final whole-branch review on Opus 5.5 per references/final-review.md (owner ruling), in a new chat after the project moves to a durable folder.
Final review: dispatched (range ce405ce..9855a3a, opus — owner ruling), project moved to the project folder (.git + node_modules copied from the original)
Final review (opus) → With fixes. 0 Critical; 7 Important: (1) approved/pulled cars unreachable from admin UI; (2) client stalls on 404 when a car is pulled mid-game; (3) GuessBox/CarEditor live formatter strips "." and spaces → "1.4m" becomes 14M; (4) photos uploaded with default 3600 s cache; (5) no draft delete → storage never reclaimed, abandoned drafts hold slots; (6) no guess rate limiting / unsigned pid; (7) deploy.md omits Supabase default SMTP restriction
Final review: Ruling: #6 deferred past launch — an HMAC-signed pid alone doesn't stop a curl loop (it can mint fresh cookies), spec accepts cheating; deploy.md gets an optional Vercel Firewall rate-limit step instead — cost if wrong: a bad actor can skew the public histograms until a limit is added.
Final review: Ruling: one fix wave covers Important 1–5, 7 plus fix-before-live/cheap minors (.gitignore .env*, deploy.md two secrets + SITE_URL, listedOn calendar check, ResultsView string/grammar to strings.ts, countdown refresh at 0, resetDb/playwright localhost guard, cron maxDuration, README, wrong proxy comment, redact real listing number in plan doc); photos-bucket orphan sweep stays deferred — cost: small orphan growth.
Final review: fix wave dispatched (base 9855a3a, sonnet)
Final fix wave: commits 9855a3a..a9a64c1 (6 commits), implementer reports 336/336, DONE_WITH_CONCERNS (user-event not installed → fireEvent keystroke tests; Game merges reveals after refresh; countdown fixed deadline; DELETE requires json {}). Scoped re-review dispatched (Sonnet) on review-9855a3a..a9a64c1.diff.
Ruling: real listing number remains in git history before 9855a3a — history rewrite is destructive and the branch is unpushed; owner decides at integration (squash-merge removes it from main) — cost if wrong: the number is visible in branch history if the branch is ever pushed as-is.
Final re-review (Sonnet): all findings ADDRESSED, no Critical/Important. One Minor: formatGuessInput regrouped hand-typed "1.500.0" → "15.000", contrary to the brief ("leave non-grouped input as typed").
Ruling: controller fixed that Minor directly (one function + tests, 337/337) instead of a second fix wave — it contradicts the brief and Turkish users commonly type dotted thousands — cost if wrong: an unreviewed 10-line change in format.ts; covered by unit + component tests.
Final review: complete. Out-of-scope notes (stale NEXT-STEPS.md line, historical NEXT_PUBLIC_SITE_URL in plan doc) parked as harmless.

## Chat 13 — step 0 regular-only safety (plan docs/superpowers/plans/2026-12-12-step0-regular-only-safety.md)
Task 1: Ruling: plan said 'day_score_stats is 0002's body'; the live body is 0005's (30 bins, ln 3) — copied 0005's, caught by the existing bins test — none if wrong (test pins it).
Task 4: Ruling: test 'a zor car in the same slot does not block a regular draft' passed before Task 4's code — the per-mode cars_slot index from Task 1 already guarantees it; kept as a regression guard — none.
Task 5: Ruling: listScheduledCars (admin list) still lists every mode, unlabeled — only the owner sees it, and the mode label belongs to step 1's admin work — cost: during the step-1 preview the live admin list shows zor cars without a 'zor' tag.
  Final: Ruling: re-graded Minor 1 (execute rights rest on default privileges) to Important by effect (live results would fail if defaults were off) — added explicit grant to service_role; no RED test possible locally because local defaults already grant it (verified has_function_privilege service_role=t, anon=f) — cost if wrong: none, grant is additive.
  Final: minor (deferred): 0008 relies on the CLI's one-transaction apply — comment added, no begin/commit.
  Final: minor (deferred): NEXT-STEPS could say outright that pushing zor-step0 before 0008 is live breaks only its preview.
  Final: minor (deferred): no test that two zor cars in one slot clash (per-mode index half-pinned).

## Chat 13 — step 1 zor mod (plan docs/superpowers/plans/2026-12-12-step1-zor-mod.md)
  | T1 self | tsc step may break Game/StartScreen on the union cars type | Ruling: T1 may add minimal narrowing in components (e.g. treat cars as PublicCar when mode regular); T5 does the real zor UI — cost: small churn |
  | T5 self | results link shown whenever zorOpen, even if zor already finished | Ruling: accept — the link then opens the zor results; spec only requires hiding it when zor is not live — cost: none |
  Task 1: Ruling: implementer deleted step-0 test 'refuses a guess on a zor car' — the spec now allows zor guesses; zor guessing is covered by 'a zor guess reveals the price and the title' — cost: none.
  Task 1: minor (deferred): dead `reg`/void in a test; ZOR_PRICES shadowed; `as Mode` casts on untyped rows in game.ts.
  Task 2: minor (deferred): long JSDoc at admin/cars.ts:64; no test for a pulled car's mode change → slot_locked.
  Task 3: minor (deferred): "Zor 0/5" shown on empty days and zorLive unused in Schedule; `uppercase` on Turkish headings; a regression-only test never red.
  Task 4: minor (deferred): duplicate `import type` from @/lib/types in ShareButton.tsx.
  Task 5: minor (deferred): `car as PublicCar` cast in Game.tsx; /oyna second client + sequential isSetLive call; no test that zorOpen reaches Game; link and share row share `order-5` in ResultsView.
  Task 6: Ruling: zorDoor unit test was never seen red (file created first) — the function is 4 branches, each pinned by a test, and the StartScreen door tests were red first — cost: low.
  Task 6: minor (deferred): home page Promise.all — a zor query failure also fails the start screen; no zorDoor test for reveals of unknown cars.
  Task 7: minor (deferred): results "Zor" tag check uses .first(); door score regex hard-codes the format.
  Final: Ruling: re-graded Minor 1 (a zor query failure breaks the home page and /oyna) to Important by effect on the live site — fix wave.
  Final: Ruling: re-graded Minor 2 (home page reads the clock twice; regular and zor can disagree at Istanbul midnight) to Important by effect — fix wave (one `now`).
  Final: minor (deferred): results TopBar shows no Zor tag (the tag is on the score card).
  Final: minor (deferred): admin CarEditor preview shows the full listing for zor cars, not the photo-only view.
  Final: Ruling: spec 5.2 said 'conflict' for a held target; plan and code say 'slot_taken' (the existing admin error with the blocker's name) — slot_taken is what the owner already sees for slot clashes — cost: none.
  Final: Ruling: spec 5.4 mentioned the new-car form; the Normal/Zor choice lives on the car page next to day and slot (the upload form has no slot fields) — cost: owner picks Zor after upload, one extra step.

## Chat 13 — step 2 archive (plan docs/superpowers/plans/2026-12-12-step2-archive.md)
  Pre-flight: Ruling: T2 makes holdsFivePositions generic over `{ position: number }[]` so T3's lean rows fit — the plan's intent (same rule) with a looser type — cost: none.
  Pre-flight: Ruling: T8 Step 4 (push 0009 to the live DB, push the branch) waits for the owner's yes, per the plan; everything before it runs without stopping — cost: none.
  Task 1: minor (deferred): archive_day_score_stats returns players 1 with null score when a set has no approved cars (unreachable behind Task 2's live check); archive-sql test ignores the car_guess_stats rpc error.
  Task 2: Ruling: race between two late guesses on different cars of one slot is not reachable — only one car per slot is approved at a time and submitLateGuess refuses non-approved cars — cost: none.
  Task 2: minor (deferred): repeated slot/candidate work and ~6 extra DB reads on the final late guess; test setup writes ignore errors; lib archive test never seen red.
  Task 3: minor (deferred): shelf re-implements the geometric mean instead of dailyScore; no shelf test for boundary dates / pulled-car guess in a finished set / on-day vs late precedence; privacy test relies on the seed title prefix.
  Task 4: minor (deferred): 200 test doesn't assert guesses stays empty (covered by Task 2 server test).
  Task 5: minor (deferred): the two past-day page files are near-duplicates; no Game-level zor past test; page tests don't assert Game gets `past`.
  Task 6: minor (deferred): NO_PLAYER sentinel repeated per page; brittle row regex in the shelf test.
  Task 7: minor (deferred): `main span` locator works around the hidden Activity copy's duplicate heading; unneeded reload before the shelf click; seeded rank not asserted.
  Final: minor (deferred): M1 admin editor counts only on-day guesses, so a car with only late guesses looks price-editable and save fails with price_locked (clear error; affects main's admin once 0009 + any late guess exist).
  Final: fixed I1 (shelf page bg-ink → bg-night) and I2 (a day finished on time, opened from the archive, uses the normal rank line, chart label and share text) — b562b26, suite 565, e2e 4.
