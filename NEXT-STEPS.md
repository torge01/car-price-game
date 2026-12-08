# Next steps — daily car-price game

Handoff for new chats. Read this first, then the files it points to. Don't re-read the whole history.

## Where things stand (2026-12-08)

- Everything is on `main` (one squash commit; the build branch was deleted). All 14 plan tasks built and reviewed; final Opus whole-branch review done, its one fix wave applied and re-reviewed clean. 337 tests green, lint and build clean.
- Design: `docs/superpowers/specs/2026-12-07-car-price-game-design.md`
- Plan: `docs/superpowers/plans/2026-12-07-car-price-game.md`
- Build ledger (every ruling, every deferred minor): `docs/superpowers/build-log.md`
- Deploy guide for the owner: `docs/deploy.md`. Extension guide: `extension/README.md`. Project overview: `README.md`.
- Local dev: Docker must be running. The disk is nearly full, so use the reduced Supabase stack:
  `npx supabase start -x studio,edge-runtime,logflare,postgres-meta,imgproxy,realtime,vector`
  `npm test` wipes the seeded day, so run `npx supabase db reset` before `npm run dev` / `npm run e2e`.
- Known, accepted: no rate limit on `/api/guess` in code (optional Vercel Firewall rule in deploy.md step 7.1).
- Not on GitHub yet. When everything is set, create a PRIVATE GitHub repo and push `main`.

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

## Chat 3 — Deploy (owner creates the accounts)

- Follow `docs/deploy.md`.
- The owner creates the Supabase, Vercel and Anthropic accounts, keys and the spend limit. Claude guides, verifies, and never enters passwords or keys itself.
- Finish with the checklist at the end of `docs/deploy.md`, including `curl` on the cron route → 401.
