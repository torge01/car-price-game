# Daily Car Price Guessing Game — Design

Date: 2026-12-07
Status: approved 2026-12-07; amended the same day (photo intake via Chrome extension)
Working name: **Arabayı Fiyatla** (placeholder)

## 1. Intent and why

Many people in Turkey browse used-car listings on sahibinden.com every day,
not to buy, but to keep a feel for the car market: what a 2019 Passat with
98.000 km and two painted panels goes for right now. This game turns that
habit into a daily puzzle, in the spirit of fermi.gg, krillion.io, Size It Up,
Farflung and Pyralinks.

Every day, every player sees the same 5 real car listings with the price
hidden, guesses each price, and is scored by how many *times* off they were.
After each car they see where their guess landed among everyone else's.
At the end of the day they see where their daily score sits among all players.

Success: people who already check car listings daily make this part of that
routine, and share their score with friends.

## 2. Goals, non-goals, anti-goals

**Goals**
- A daily game: same 5 cars for everyone, new set at 00:00 Europe/Istanbul.
- Fermi-style multiplier scoring; lower is better.
- After each guess, a histogram of everyone's guesses with a "Sen" (You) marker.
- At the end of the day, a histogram of everyone's daily scores with a "Sen" marker.
- Anonymous play, no sign-up, no nickname.
- A private admin flow where the owner uploads hand-picked listings and an AI
  step turns them into clean, privacy-safe game cards for review and approval.
- Turkish UI, mobile-first.

**Non-goals (v1)**
- Accounts, friends, private groups, named leaderboards.
- Archive / playing past days.
- Any automatic collection of listings from sahibinden.com.
- English UI (may come later; keep strings in one place so it's easy).
- Monetization.

**Anti-goals (a failure even if it technically works)**
- Any scraping of, or automated requests to, sahibinden.com.
- Leaking a seller's personal details: name, phone, listing number, link,
  or a readable license plate in a photo.
- Leaking the price before the player has guessed (e.g. in page source,
  network responses, image filenames, or the description text).
- Looking like sahibinden.com itself: no sahibinden logo, brand colours, or
  domain-like naming. "Listing style" means the familiar *shape* of a classified
  ad, in the game's own visual identity.

## 3. Constraints

- **Content source:** the owner picks listings by hand in their own browser and
  sends them with a private Chrome extension (5.5). The game's servers never
  contact sahibinden.com.
- **Cost:** must run on Vercel's Hobby plan and Supabase's free plan at launch.
  The only running cost is the AI cleanup. Corrected estimate (reviewer):
  ~70 photos/day plus text through a Sonnet-class model is roughly
  $0.30–1/day (~$10–30/month); a Haiku-class model is roughly a third of that.
  **Budget (owner's decision): the cheap option, ~$3–10/month.** Use a
  Haiku-class (small, cheap) Claude model for all extraction and cleanup, text
  and photos alike. The owner accepts more manual fixing in review.
  Note: Vercel Hobby is non-commercial; adding ads/sponsors later means upgrading.
- **Photo bandwidth is the first free-plan limit** (Supabase free: ~5 GB
  egress/month, 1 GB storage). See 5.8 and 5.9.
- **Supabase free projects pause after ~1 week of no activity.** A daily game
  keeps it alive; if the owner stops publishing for long, expect a pause.
- **Known risk (owner's call):** listing photos and descriptions are the sellers'
  content. Reusing them in a public game is a grey area, mitigated by removing
  all personal details and blurring plates. Not resolved by this design.
- **Cheating is accepted.** No time limit and full details shown, even though a
  determined player could find the listing on sahibinden. Explicitly chosen by
  the owner: it's a casual game.

## 4. Approaches considered

1. **Next.js on Vercel + Supabase (Postgres, Storage, Auth) — chosen.**
   Free to start, scales on its own if a day goes viral, no server to maintain,
   one ordinary codebase that can be tested properly (scoring maths, charts,
   cleanup). Costs: two accounts; Vercel Hobby is non-commercial.
2. **Build in Lovable.** Fastest to a live preview, and the owner could tweak it
   by chat. Rejected: paid credits for every change, and less precise control
   over the parts that must be exactly right (scoring, log-scale chart, plate
   blurring, scrubbing phone numbers/prices from descriptions).
3. **One small server (Fly.io/Hetzner) + SQLite.** Cheapest flat cost, fewest
   moving parts. Rejected: the owner would maintain the server (updates,
   backups, certs, crashes at midnight) and it doesn't scale on its own.
   A sensible migration target later if traffic is steady and large.

The owner picked approach 1 after comparing pros and cons.

## 5. The design, as decided

### 5.1 Daily structure
- 5 cars per day, played in a fixed order (car 1 → 5).
- A "day" runs 00:00–23:59 Europe/Istanbul. New cars at 00:00.
- If no approved set exists for today, the game shows a friendly
  "Bugünün arabaları yakında" screen instead of breaking. (Builder's call on
  exact copy.)

### 5.2 Player identity and one play per day
- On first visit the browser gets a random anonymous player id (stored in
  localStorage and a cookie). No sign-up, no nickname.
- One play per day per browser. Progress is saved server-side by player id, so
  closing the tab mid-game resumes at the same car.
- Private windows / clearing storage gets you another play. Accepted.

### 5.3 Scoring
- For a guess `g` and listed price `a` (both TL, positive):
  `multiplier = max(g / a, a / g)`, always ≥ 1. ×1.00 is perfect.
  Being 2× too high and 2× too low score the same.
- Daily score = geometric mean of the 5 multipliers:
  `exp( mean( ln(multiplier_i) ) )`, shown to two decimals (e.g. ×1.31).
  Lower is better.
- Display: multipliers as `×1.18` (Turkish UI may use `×1,18`; builder's call,
  be consistent).

### 5.4 Screens (see mockups: `.superpowers/brainstorm/*/content/game-screens.html`)

**Guess screen — layout A, "listing style" (chosen by owner).**
Looks like a classified ad, in the game's own branding:
- Top bar: "Araba N / 5" and progress dots.
- Photo gallery (swipeable, with "1 / 14" counter).
- Title (make, model, engine, trim), city / district and listing date.
- A blurred price where the price would be. **This must be a fake placeholder
  value**, never the real price.
- Spec table: Yıl, KM, Yakıt / Vites, Renk, Boyalı (which panels), Değişen,
  Hasar kaydı (tramer amount), Kimden (Sahibinden / Galeriden), plus any other
  standard fields extracted (e.g. kasa tipi, motor gücü, çekiş).
- Cleaned description text.
- Guess box at the bottom: a number input with Turkish thousands separators
  (1.400.000) and a "TL" suffix, plus a "Tahmin et" button. Numeric keyboard
  on mobile.

**Reveal screen (after each guess).**
- Real price, the player's guess, and their multiplier.
- "HERKES NASIL TAHMİN ETTİ" histogram, styled after the owner's reference
  screenshot (green panel, pale bars, dashed answer line, yellow "Sen" marker):
  - x-axis is log scale centred on the answer: left edge = answer ÷ 10,
    right edge = answer × 10, labelled with those TL values ("165B", "1,65M",
    "16,5M") and "CEVAP" under the centre.
  - 20 equal-width bins in log space. Guesses beyond the edges count in the
    outermost bin.
  - Data: all guesses for this car so far today, including the player's own.
  - When fewer than 20 guesses exist, show individual guesses as dots on the
    same axis instead of bars.
- "%71 oyuncudan daha yakın" (share of other guesses with a larger multiplier)
  and the running average multiplier so far.
- "Sonraki araba →" button.

**End-of-day screen.**
- Daily score (×1.31) and "Bugün oynayan 2.418 kişinin %78'inden iyisin".
- "BUGÜNÜN SIRALAMASI" histogram of all daily scores for today, same visual
  style, with the "Sen" marker. x-axis log scale from ×1.0 ("mükemmel") to ×6+,
  16 bins, overflow into the last bin. This *is* the public leaderboard:
  no names, no ranked list.
- Per-car multipliers (e.g. "3 · Clio 2016 ×1.62").
- "Sonucu paylaş" button: copies a short text result (date, daily score, one
  coloured square per car by how close it was) to the clipboard / native share
  sheet. Exact format is the builder's call.
- Countdown to the next set ("Yeni arabalar 00:00'da").
- Returning to the site after finishing today shows this screen again
  (with updated numbers as more people play).

### 5.5 Admin: getting cars in

Single admin (the owner), on a private `/admin` area protected by Supabase
Auth (one allowed email). Works on phone and laptop.

1. **Send — via a private Chrome extension (owner's decision, after the
   sample check).** Five real `.mhtml` saves showed that a saved page holds
   only one 528×396 photo plus 100×75 thumbnails (see
   `docs/samples-findings.md`), so saving pages doesn't work for photos.
   Instead, the owner installs a small, unlisted Chrome extension. On a
   sahibinden.com listing page it adds an "Oyuna ekle" button. One click
   sends the listing's text and its full-size gallery photos to the admin
   area and opens the new draft for review. One click = one car.
   - The photos are fetched by the owner's own browser, only for the listing
     the owner is viewing and only when they click: the same files the
     browser loads when the owner browses the gallery. The game's servers
     never contact sahibinden.com.
   - Only photos whose address contains this listing's number are taken
     (not "similar listings" photos).
   - Fallback if the extension ever breaks (e.g. the site changes its
     layout): the admin can create a car by uploading photo files and typing
     the fields by hand.
2. **Extract and clean (automatic, server-side).** Using the Claude API:
   - Pre-fill the structured fields listed in 5.4 and pull out the listing
     photos. The AI does **not** set the price: the owner types the price in
     by hand (owner's decision), and can overwrite any pre-filled field.
   - Remove: listing number, seller name, phone numbers, store/gallery name,
     URLs, and the listing link.
   - Rewrite the description to drop phone numbers, prices or price hints
     ("son fiyat…", "pazarlık payı 50 bin"), names, contact instructions and
     anything that identifies the seller, keeping the car facts.
   - Blur license plates in every photo. Drop any photo that is mainly a
     screenshot of text or contains contact details.
   *Safety net (Claude's call):* because the cheaper model misses more, a free
   rule-based check runs on the cleaned text after it and flags anything that
   looks like a phone number, a TL amount, a number near the real price, or
   words like "fiyat", "pazarlık", "WhatsApp", "ara". Flags are highlighted in
   review; they don't block approval.
3. **Review — the final gate (owner's decision).** The owner checks every
   car's final player screen personally before approving and takes
   responsibility for what goes live; the AI step and the text check only
   help. The owner sees the car exactly as players will (layout A, price
   blurred), with the price field they typed in. A car can't be approved
   without a price. Every field is editable; photos can be
   removed or reordered; the owner can draw a blur box over anything the
   automatic blur missed.
4. **Schedule.** The owner assigns approved cars to a date and position (1–5).
   The admin home shows the next days at a glance: which are full (5/5),
   partial, or empty, so the owner can fill days ahead. Only a day with 5
   approved cars goes live.

### 5.6 Data (conceptual)
- **cars:** id, scheduled date, position, status (draft/approved), cleaned
  fields, cleaned description, ordered photo list, price (secret), created/updated.
- **guesses:** player id, car id, guessed price, multiplier, timestamp.
  One per player per car.
- **daily results:** player id, date, daily score.
- Photo files: cleaned (plate-blurred) images only, in Supabase Storage, with
  random filenames. Original uploads are not publicly reachable and can be
  deleted after approval.

### 5.7 Security / leak rules
- The real price is never sent to the browser until that player's guess for
  that car is stored. The guess endpoint returns the price and the histogram
  data in its response.
- Players can't read other players' ids. Histogram data is aggregated (bins or
  bare guess values), never per-player records.
- Admin routes and the Claude API key are server-only.

### 5.8 Photos and bandwidth *(Claude's call)*
- Cleaned photos are stored as WebP, max ~1280 px wide, aiming at ~100 KB each.
- At most 12 photos per car (owner picks which in review).
- The gallery loads only the visible photo and prefetches the next one;
  most players won't open every photo.
- Long cache headers on photos. Revisit hosting (Supabase Pro ~$25/month, or
  a free-egress image host) only when usage approaches the free limit.

### 5.9 Retention *(Claude's call)*
- Car text, price, guesses and scores are kept indefinitely (tiny), which
  leaves room for an archive later.
- Cleaned photos are deleted 30 days after their day; original uploads are
  deleted once the car is approved. This keeps storage under the free 1 GB
  and limits how long sellers' photos are hosted.

### 5.10 Fixing a car after its day is live *(Claude's call)*
- Text and photos (incl. extra blurring) can be edited at any time.
- The price is locked once the first guess for that car exists.
- "Pull car" removes it from the day: players who haven't reached it skip it,
  and every daily score is computed over the cars that remain.

## 6. Left to the builder

- Exact Next.js structure, styling approach, chart implementation (SVG is fine).
- Which Haiku-class Claude model exactly, and how to structure the prompt /
  output schema (the class is fixed by the budget decision in section 3).
- How plate detection works (Claude vision bounding boxes, a dedicated plate
  detector, or both), as long as the admin can fix misses by hand.
- How the extension is built and how it authenticates to the admin API
  (installed unpacked in the owner's Chrome; no Web Store listing).
- Visual identity (colours, logo, name) within the anti-goal: not sahibinden's.
  The reveal panels follow the owner's green reference screenshot.
- Share-text format, empty/error states, loading states, copy text.
- Rate limiting / basic abuse protection on the guess endpoint.
- Tests: at minimum the scoring maths, histogram binning (incl. clamping),
  percentile calculation, day boundary in Europe/Istanbul, and "price not
  leaked before guess".
