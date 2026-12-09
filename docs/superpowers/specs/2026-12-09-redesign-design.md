# Redesign from friends' feedback — design (Chat 5)

Project. Agreed with the owner on 2026-12-09. Mockups (fake data only) are in `2026-12-09-redesign-mockups/` next to this file. They are HTML fragments, so open them in a browser and ignore the missing page frame.

## Why

Friends played the live game and reported back:

- **Too crowded.** The amount of seller-written text was the worst part. People look at the details table and won't read the seller's description ("İlan Detayları" / "Açıklama"), especially in a game.
- **No way back.** The site opens straight onto car 1, and when you finish there's nowhere to go.
- **The chart after each guess was confusing.** People understood that left to right meant price, but not what the up-down direction meant, or why the dots (other players' guesses) sat at different heights. In today's code the heights are made-up offsets that stop dots overlapping, so they mean nothing. People wanted to see **where they landed compared with the other players**.
- **Nobody liked the green.**
- **The shared result's coloured squares (🟩🟨🟧🟥) meant nothing to the people receiving them.**
- **Phone width everywhere.** The whole game is held to `max-w-md` and looks like a thin strip on a computer or TV.

Separately, the owner found a leak. A seller put the licence plate inside the description, and the AI rewrite in the extension kept it. Removing the description from the game fixes this at the root.

## Goals

1. A **start screen** that everyone lands on, with a way back to it from every game screen.
2. A **calmer car screen**: photos, title, city and the details table, nothing else.
3. A result after each guess that **anyone reads in one look**: how far off you were, where your guess sits among everyone's guesses, and your rank.
4. **Fits the screen it's played on**: phone, tablet, computer, smart TV.
5. **New colours** (palette E below), with green gone.
6. A **shared result that strangers understand**.
7. **The seller's description never reaches players**, and the extension stops reading it.

## Non-goals

- **Changing the scoring.** The owner noticed that daily scores bunch together (most people land between ×1,0 and ×1,5). The score is a ratio, so adding expensive cars would not spread it. That's a separate decision, taken after the owner has looked at real guesses (the SQL queries for that are in the chat log, not part of this build). The score shown stays the same ×multiplier.
- Playing past days (an archive). This was already ruled out in the original design.
- Personal history, streaks or accounts.
- Dark mode. The game stays light, as it is today.
- Special controls for TV remotes. The layout fits a TV, but typing a price with a remote is as clumsy as the TV makes it.

## Anti-goals (would count as failure even if it works)

- Any chart with an up-down direction a player has to work out. The height of the hill must read as "more people guessed here", and that's all it means.
- Players having to know about or share more than one address.
- A screen on a computer or TV that is still a narrow phone strip in the middle.
- Any seller-written description text visible to players.

## Constraints

- Next.js 16 in this repo has breaking changes. Read `node_modules/next/dist/docs/` before touching routing or pages (see `AGENTS.md`). `middleware` is `proxy` here (`src/proxy.ts`).
- The price is never sent to the browser before the guess (`PUBLIC_COLUMNS` in `src/server/game.ts`). Other players' guesses only leave the database as counts (bins) or, under 20 guesses, as the raw list (`car_guess_stats`). Keep it that way.
- The game server never contacts the listing site. Never commit real listing data or secrets.
- Tests, lint, build and e2e must stay green. The owner's preferences on cost and models apply (NEXT-STEPS.md).
- All player-facing text is Turkish and lives in `src/lib/strings.ts`.

## Approaches considered

How the start screen relates to the game:

1. **Two addresses: `/` is the start screen, `/oyna` is the game.** Chosen. Players only ever see or share the main address. **Başla** takes them to `/oyna` and nobody needs to know it exists. The phone's back button works as expected (from a car, back goes to the start screen rather than out of the site), and the shared link always lands newcomers on the start screen with "how to play". Cost: both pages load today's state, and more tests change.
2. **One page, with the start screen as its first step.** Slightly less work, but pressing back mid-game leaves the site, which is the "no way back" problem the friends raised. Fixing that on one page needs fiddly history handling.

The owner worried that two addresses would confuse players. They won't see the second one: they share and type only the main address. That settles it.

For the hill chart, drawing it with our own SVG code was chosen over a charting library. A library adds weight and makes the band and the "Sen" marker harder to get exactly right.

Other choices the owner made from options (with mockups):

- **Main screen:** a start screen seen first every day (chosen), rather than an end-only screen or a screen with personal history.
- **After-guess chart:** a price line under a "hill" of everyone's guesses, with a darker "closer than you" band (chosen). The alternatives were a plain price line with dots, a ranking table, numbers only, or a hill without the band.
- **Colours:** palette E, indigo + yellow (chosen), from five palettes.
- **Share text:** keep the squares and add a one-line key (C, chosen). The alternatives were a rank plus one percent per car, or one line per car.

## The design

### 1. Start screen (`/`)

Mockup: `start-screen.html`. Centred, with large type. There are four states, depending on how far the player got today:

| State | Shows |
|---|---|
| Not played | Game name, today's date + "bugünün 5 arabası hazır", three how-to lines (📷 İlana bak · 💬 Fiyatını tahmin et · 🎯 Ne kadar yakınsan o kadar iyi), **Başla** → `/oyna` |
| Halfway | Name, date, 5 progress dots, "2 / 5 araba tahmin edildi", **Devam et** → `/oyna` |
| Finished | Name, date, "Günlük skorun" + score in big type, rank line ("142 kişiden 18. oldun", see §4), **Sonucu paylaş**, **Sonuçları gör** → `/oyna` (which shows results), countdown to 00:00 |
| No cars today | Name + "Bugünün arabaları yakında" (today's `not_live` screen) |

On a computer or TV it's the same screen, scaled up, with the how-to lines on one row.

### 2. Game (`/oyna`)

- Shows the car screen, the after-guess screen and the results screen, as the `Game` component does today.
- On every game screen, the game's name in the top bar is a link to `/`. The results screen also has an **Ana sayfa** button.
- If today isn't live, `/oyna` sends the player to `/`.
- The midnight refresh on the results screen keeps working. It may also send the player to `/`: builder's call.
- The top bar shows the game name, "Araba N / 5" where there's room, and the progress dots. On a phone it can drop the "Araba N / 5" text if it's crowded.

### 3. Car screen

Mockup: `car-screen.html` (drawn before the palette was chosen: its blue stands in for indigo; ignore the colour picker at the bottom).

- **Kept:** the photo gallery, title, city / district, the details table (exactly the rows and order agreed in Chat 4, with Ağır Hasar "Evet" in bold red) and the guess box.
- **Removed:** the seller's description, the blurred fake red price (`FAKE_PRICE_TEXT`) and the listing date.
- **Phone:** stacked. Photo on top, then title, city and table. **The guess box stays pinned to the bottom of the screen** while the table scrolls, so it's always one tap away.
- **Tablet landscape, computer, TV:** two columns. The photo is large on the left (about 60%). The right column holds the title, city, table and guess box. The page itself shouldn't need scrolling; if the table is too long for the height, only the right column scrolls. The gallery keeps swipe, arrows and keyboard arrows.
- On large screens text and controls scale up so they're readable from a sofa (TV). The builder picks the breakpoints and sizes.

### 4. After each guess

Mockup: `reveal-hill.html`, option B.

Top to bottom:

1. "İlan fiyatı" + price in big type.
2. "Senin tahminin: 620.000 TL · %9 az" (or "%21 fazla"). The percent is how far off the guess was compared with the price: `|guess − price| / price`, rounded. "az" means too low, "fazla" too high.
3. The multiplier chip (×1,10), unchanged.
4. **The hill chart** (below).
5. The rank line: "37 kişiden 9. oldun". Rank = 1 + the number of other players whose guess was at least as close (strictly worse players rank below you; ties rank ahead). The server already counts `others` and `others_worse` in `car_guess_stats`. Send what the client needs for the rank instead of, or as well as, `closerThanPct`.
6. **Sonraki araba →** / **Sonucu gör**.

**Hill chart:**

- A flat horizontal price line, cheap on the left and expensive on the right, labelled "ucuz" / "pahalı". **No up-down axis, no numbers on the side.**
- A smooth hill over the line, drawn from the real spread of guesses (not a textbook bell curve). If people guessed too low, the hill leans left. The hill is light indigo with an indigo outline.
- Other players' guesses are faint dots **on** the line, all at the same height, when the raw guesses are available (under 20 guesses).
- The answer is a dark indigo vertical mark labelled "Cevap". You are a yellow dot on the line with a "Sen" tag.
- **"Closer than you" band:** the part of the hill between your guess and its mirror on the other side of the answer is darker indigo. Everyone inside it guessed closer than you. Caption: "Koyu alandakiler senden daha yakın tahmin etti".
- **Quiet cars:** under about 10 guesses, there's no hill. Show the line, the dots, the answer, you and the band only. The exact cut-off is the builder's call.
- **You are the only player:** no hill, no dots, no rank line. Show the price, your guess, the percent and the chip.
- **Make it look like a hill with real data.** Today's axis runs from a tenth of the price to ten times the price, in 20 steps. Most guesses fall within ±50%, which would squash the hill into a thin spike in the middle. The builder picks a narrower axis and/or finer steps (in `src/lib/histogram.ts` **and** the matching SQL in `car_guess_stats`, which must agree) so the hill fills most of the line on realistic data. Guesses outside the axis sit at its ends. Check it against the seeded data and a spread like the mockup's.

### 5. Results (end of day)

Mockup: `results-screen.html`.

1. "Günlük skorun" + score in big type (indigo).
2. Rank line: "142 kişiden 18. oldun", from `day_score_stats` (`players`, `worse`).
3. A hill of everyone's daily scores on a line labelled "×1,0 mükemmel" (left) to "×6+" (right), with "Sen" marked. The part of the hill left of you (players who did better) is darker. Caption: "Koyu alandakiler senden iyi". The same quiet-day and only-player rules as §4 apply. The same squashing problem applies: the builder narrows the score axis / adds steps (`scorePosition` and `day_score_stats` must agree) so typical days don't become a spike at the left edge.
4. A table of the 5 cars: position, title, under it "%9 az" / "%32 fazla" in small grey, and the multiplier on the right. `perCar` needs the guess and price, or the percent and direction. Send only what's needed.
5. **Sonucu paylaş**, **Ana sayfa**, and "Yeni arabalar … sonra" with the countdown.

### 6. Colours (palette E)

Shown in `palettes.html`. These are Tailwind names, so the builder uses Tailwind classes, not raw hex codes.

| Use | Colour |
|---|---|
| Buttons, guess box border, score, links, progress dots, hill outline | indigo-600 `#4f46e5` (pressed: indigo-700) |
| Light backgrounds (chip, TL label, hill fill) | indigo-50 / indigo-100 |
| "Closer than you" band | indigo-300 |
| Answer mark | indigo-900 |
| "You" (dot, Sen tag) | yellow-400 `#facc15`, outline yellow-600 |
| Text / labels / lines | slate-900 / slate-500 / slate-100–200 |
| Ağır Hasar "Evet", errors | red-700 / red-600 (unchanged) |

All green is removed from the player screens. The admin pages can keep their colours.

### 7. Share text

Format C. The squares stay, and a key line is added:

```
Arabayı Fiyatla · 9 Aralık · ×1,50
🟨🟧🟧🟩🟧
🟩 %15'e kadar · 🟨 %50'ye kadar · 🟧 2 kata kadar · 🟥 daha fazla
https://car-price-game.vercel.app
```

The square thresholds are unchanged (≤ ×1,15 🟩, ≤ ×1,5 🟨, ≤ ×2 🟧, else 🟥). The key wording must match them: ×1,15 = "%15'e kadar", ×1,5 = "%50'ye kadar", ×2 = "2 kata kadar". The link stays the site's main address.

### 8. The seller's description

- Players never receive it. Drop `description` from `PUBLIC_COLUMNS` and `PublicCar`.
- The extension's AI extraction stops asking for and rewriting the description (`src/server/admin/extract.ts`). The prompt gets shorter and each car slightly cheaper.
- The review page (`CarEditor`) drops the description box and its text-flag preview. Text checks keep running on the title, city and district.
- Old cars keep their saved description in the database. It's simply never read for players. No database change is needed.

## Left to the builder

- Breakpoints, exact sizes and spacing for tablet, computer and TV.
- The hill's smoothing, the exact axis range and step count (subject to §4 "make it look like a hill"), and the quiet-car cut-off.
- Whether the midnight refresh sends players to `/` or reloads `/oyna`.
- Exact Turkish wording beyond what's quoted here (keep it short).
- Tidying code and tests that only served removed parts (fake price, description, old dot jitter, green styles). Updating the e2e test for the start screen → `/oyna` flow, and adding a desktop-size run that checks the two-column layout.
