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

## Chat 2 — Extension check on a real listing (owner + Claude)

- Run the app locally, build the extension (`node extension/build.mjs`) and load `extension/dist` unpacked in Chrome 116+.
- The owner clicks "Oyuna ekle" on one real listing: a long one with 15+ photos, so the create takes over 30 s.
- Check:
  - the draft title,
  - the photo count matches the gallery (no "similar listings" photos),
  - plates are blurred,
  - "not scanned" photos are flagged,
  - approve into tomorrow works.

## Chat 3 — Deploy (owner creates the accounts)

- Follow `docs/deploy.md`.
- The owner creates the Supabase, Vercel and Anthropic accounts, keys and the spend limit. Claude guides, verifies, and never enters passwords or keys itself.
- Finish with the checklist at the end of `docs/deploy.md`, including `curl` on the cron route → 401.
