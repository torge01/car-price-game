# Araba Fiyatı: daily car price guessing game

A small Turkish-language web game. Every day five used cars are shown with photos and listing details, and the player guesses each price. Each guess is scored by how close it is, and the player sees how they compare with everyone else who played that day. The owner prepares the cars through a private admin area (and a Chrome extension that sends listings in), reviews every photo and text by hand, sets the price and schedules the cars for a day.

Built with Next.js 16 (App Router) and Supabase (Postgres, Storage, Auth). This repository contains no real listing data: all fixtures are synthetic.

## Local development

Docker must be running. Start the reduced local Supabase stack, create the schema and seed a live day, then start the app:

```bash
npx supabase start -x studio,edge-runtime,logflare,postgres-meta,imgproxy,realtime,vector
npx supabase db reset      # applies migrations and seeds today's day (also wipes local data)
cp .env.example .env.local # fill in the values from `npx supabase status`
npm run dev
```

Tests (they need the local Supabase and refuse to run against anything else):

```bash
npm test                   # unit, component and database tests
npm run e2e                # Playwright end-to-end test; run `npx supabase db reset` first
```

The full test run deletes the seeded day, so run `npx supabase db reset` again afterwards.

## More

- [Deployment guide](docs/deploy.md): Supabase, Vercel, Anthropic and the Chrome extension, step by step
- [Chrome extension](extension/README.md)
- [Design spec](docs/superpowers/specs/2026-12-07-car-price-game-design.md)
