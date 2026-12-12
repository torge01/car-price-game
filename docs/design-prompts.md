# v0 prompts: polish the answer card and results screen

Goal: the game screens get a **dark, polished** look that matches the dark start screen (the car mosaic poster).
Same identity (Arial, indigo and yellow), not a new style. Players said the start screen is cool, but the white
screens after it don't match.

Screens covered: the guess screen (with a new gearbox progress counter), the answer card (with a mini speedometer
instead of the signal bars), both charts, and the results screen.

## How to use

1. Open **v0** (v0.app). Start a **new chat**: the old project is fine for reference, but a fresh chat keeps the prompts clean.
2. Attach screenshots from `~/Downloads/yeni_preview_screenshots`:
   - with Prompt 0: `start_page.PNG` (the look to match), `guess_screen.PNG`, `answer_screen.PNG`, `result_screen.PNG`
   - with Prompt 1: `guess_screen.PNG`, `second_guess_screen_contd.PNG`, `guess_screen_progress_counter.heic`
     (convert to JPG first if v0 won't take HEIC: open it in Preview → File → Export → JPEG)
   - with Prompt 2: `answer_screen.PNG`, `answer_screen_scoring_progress.jpg`, `second_answer_screen.PNG`
   - with Prompt 4: `result_screen.PNG`, `result_reveal_screen.PNG`
3. Paste **Prompt 0** with the screenshots attached. Then paste **one screen prompt at a time** (1 → 2 → 3 → 4 → 5).
   Don't paste them all at once: v0 does better on one screen per message.
4. After each screen, run the **polish pass** (Prompt 6), then iterate with the short templates at the end.
   **One problem per message**, with a screenshot of v0's version and what's wrong in plain words.
5. When you're happy: **Download ZIP** to `~/Downloads/project` and tell Claude. Claude reads only the design files and
   puts them on the real data. Don't connect v0 to the game's GitHub repository.

---

## Prompt 0: the brief (paste first, with screenshots)

```
I'm polishing the game screens of a daily Turkish car-price guessing game called "¿Kaça Gider?". Every day players
see 5 real used-car listings (photos + details) and guess each price. Flow: START screen → GUESS screen (car photos,
details, price box) → ANSWER CARD after each guess → after the 5th car, the RESULTS screen. Attached are screenshots.

The START screen (first screenshot) is already done and players love it: a dark deep-indigo background made of a
photomosaic of a yellow retro car, white title with "Gider?" in yellow, yellow pill button. The other screens are
still white and plain, and they don't match it. Move them to a DARK theme that feels like the same game as the
start screen, and polish them: clear hierarchy, consistent spacing, thoughtful details, small delightful
animations. It should feel like a polished mobile game (think a classy car dashboard at night), not a form.
Keep the identity (Arial, indigo, yellow); this is a dark, polished version of it, not a new style.

Hard rules (do not break):
- Stack: Next.js App Router, React, TypeScript, Tailwind CSS v4. No extra libraries (no framer-motion, no chart
  library, no icon library). Charts are hand-made SVG. Animations are CSS or small React hooks.
- Font: Arial only (font-family: Arial, Helvetica, sans-serif). No web fonts.
- Colours (dark theme): page background #0e0838 (same as the start screen), cards a slightly lighter indigo
  (e.g. #1e1b4b or #221d5c, subtle border rgba(255,255,255,.08)), main text white, secondary text indigo-100/200,
  accents indigo-500/600 #4f46e5 and yellow-400 #facc15 (the main highlight and primary buttons, with #1e1b4b
  text on yellow). You may use tints of indigo and yellow. No other hues, with ONE exception: the gearbox
  "heating up" animation (prompt 1) may use warm orange/red glows.
- Mobile first: design at 375×812. The answer card and results screens must fit one phone screen without
  scrolling; the guess screen scrolls (long details table) with the price box and button fixed at the bottom. Also give a computer
  layout at 1440×900 (results: two columns).
- All visible text is Turkish and must be used exactly as I give it, including capitals and punctuation.
- Respect prefers-reduced-motion: no movement, values appear at their final state.
- Make each screen a component that takes its data as typed props, with sample data in a separate file, so a
  developer can connect real data easily. Don't invent extra data fields.
- Don't use Tailwind utility names like "outline" or "grid" as SVG class names.

Design system to apply everywhere:
- Spacing on a 4px grid (4, 8, 12, 16, 24, 32). Same padding inside every card.
- One corner radius for cards (e.g. 24px), one for pills (full), one for small chips (8px).
- A clear type scale (e.g. 12 / 14 / 16 / 20 / 28 / 40) with tabular numbers for all prices and scores.
- One card style (soft inner highlight on top edge, soft shadow). Thin hairline dividers (rgba(255,255,255,.1)).
- Each screen has exactly one hero element; everything else supports it.

Don't do anything yet. Reply with a short plan for the design system, then I'll send the screens one by one.
```

## Prompt 1: the guess screen and the gearbox progress counter

```
Screen 1: the GUESS screen. Today (screenshots): top bar with the title "¿Kaça Gider?" (left), "Araba 2 / 5"
(centre) and 5 small dots (right) for progress; a photo gallery (swipe, arrows, "1 / 11" counter); the car title
("Anadol A1") and place ("Konya / Karatay"); a details table (label left, value right: "Marka Anadol", "Model A1",
"Yıl 1973", "Yakıt Benzin + LPG", "Vites Manuel", "Araç Durumu İkinci El", … up to ~20 rows); and at the bottom,
always visible, a price box with "TL" and the button "Kaça Gider". Move it to the dark theme and polish it.

The big new piece: replace the 5 progress dots with a GEARBOX: a small car gear-shift knob in an H-pattern gate
with 5 gears (1–5), one per car. The stick sits in the gear of the current car (car 2 → gear 2). It's small, about
44–56 px tall, in the top bar's right corner, and must stay readable.

Animation (CSS only, small and fun):
- After each guess, when the next car loads, the stick shifts into the next gear with a quick "clunk"
  (small overshoot), and the whole gearbox shakes briefly.
- It "heats up" a little more with each gear: gear 1 cool (indigo), then warmer and warmer (yellow, then orange
  glow), gear 5 hot (orange-red glow).
- On the 5th car (5 / 5): a constant gentle shake and little steam puffs rising from it, looping, until the guess.
- With prefers-reduced-motion: no shake, no steam; just the colour change.

Props: carNumber (1–5), carCount (5). Show the gearbox in all 5 states side by side, plus the full guess screen at
car 2 and car 5. The details table: label in secondary text, value in white, thin dividers (today the dividers are
too thick and dark).
```

## Prompt 2: the answer card

```
Screen 2: the ANSWER CARD, shown right after the player guesses a car's price.

Problem today: the real price is huge and grabs all the attention, while the player's own guess and how far off
they were are tiny grey text at the bottom. But the moment players care about is "my guess vs the real price".
Make that comparison the hero.

Data (props):
- carNumber 2, carCount 5 → top bar text "Araba 2 / 5" (top bar already exists, just show it for context)
- price: 749000 (real listing price, TL)
- guess: 500000 (player's guess, TL)
- multiplier: 1.50 (how many times off; 1.00 = perfect, bigger = worse; shown as "×1,50")
- missText: "%33 az" (guessed too low) or "%40 fazla" (too high); when spot on: "İlanı sen mi verdin yoksa? 😱"
- the multiplier chip (top right of the card) today shows 1–3 signal bars + "×1,08". Replace the signal bars with
  a tiny SPEEDOMETER (needle on a ×1…×3+ dial, ×1 left = perfect) so it matches the big gauge on the results
  screen. Needle sweeps in when the card appears.
- rank: 3, players: 8 → line "8 kişiden 3. oldun" (only when players > 1)
- isLast: false → button "Sonraki İlan →"; on the 5th car: "Piyasa Bilgini Gör"

Labels, exactly: "İlan fiyatı" (real price), "Senin tahminin" (your guess), "TL".
Prices are written Turkish style: "749.000 TL".

What I want:
- Real price and guess shown as two related values of comparable weight (e.g. side by side or stacked with a
  visual link between them), with the difference ("%33 az" and "×1,50") as a clear, readable badge, not
  small grey text. Too low / too high should be readable at a glance (e.g. an arrow ▼ / ▲, still within the palette).
- The mini speedometer + multiplier chip should feel part of the design, not stuck in a corner.
- Keep this nice detail: the real price counts up from the guess to the real price in about 0.8 s when the card
  appears.
- Spot-on state: make it special (the text "İlanı sen mi verdin yoksa? 😱" with a small celebration).
- Below the card comes the chart (next prompt) and the rank line and the button; leave room for them and make
  the whole screen fit 375×812.

Show 3 states side by side: too low (749.000 vs 500.000, %33 az, ×1,50), too high (612.000 vs 690.000,
%13 fazla, ×1,13), spot on (850.000 vs 852.000, ×1,00).
```

## Prompt 3: the per-car chart ("Kim ne kadar yaklaştı?")

```
Screen 2, part 2: the chart under the answer card. Today it is a plain line on white; it works but looks bleak.
Make it look crafted, in the dark theme.

What it shows: how all players guessed this car's price.
- X axis: price on a log scale, centred on the real price. Normally from price÷2 (left) to price×2 (right);
  if the player's guess is outside that, the range widens to keep it in view.
  Under the axis: left end short price ("375 bin"), centre "Cevap" (bold, the real price), right end ("1,5 mn").
  Below that, small: "← ucuz" (left) and "pahalı →" (right).
- The curve: smoothed count of guesses at each price (data = 40 numbers, any heights). With one player it is a soft
  single bell. With few players, each other guess is also shown as a small dot on the baseline.
- A vertical line at the real price (centre) and a marker for the player's guess with a yellow pill label
  "Sen · 500 bin".
- The "closer than you" zone: the band from the player's guess to its mirror on the other side of the answer
  (same distance in log scale). Players inside it guessed better. It is shaded darker.
- A small pill on the baseline in the middle: "3 kişi seni solladı!" (number of players closer), or
  "Zirve tektir..." when nobody was closer.
- Title: "Kim ne kadar yaklaştı?". Caption with a small swatch: "Seni gölgede bırakanlar⛐🥶"
  (hide the caption when nobody was closer). The "darker" zone needs a new look on a dark background (e.g. a
  brighter indigo glow), since "darker" no longer reads on dark.

Ideas welcome: gradient fill under the curve, the shaded band as a soft tinted area, a gentle draw-in animation
(curve draws from left to right, then the band fades in, then the pills pop), nicer markers (the guess as a yellow
dot with a white ring), light grid lines, rounded line joins. Keep it readable at 375 px wide, chart about
160–200 px tall. Show it with the data from the 3 states of the previous prompt.
```

## Prompt 4: the results screen

```
Screen 3: the RESULTS screen after the 5th car. Today the big score number is far too big and the screen feels
bland and flat. Polish it in the dark theme: better balance, more personality.

Data (props):
- score: 1.44 → "×1,44" (the day's average multiplier; 1.00 perfect, lower is better, ×3+ very bad)
- players: 8, rank: 3 → pill "8 kişiden 3. oldun"
- date: "11 Aralık"
- banter: a fun one-liner based on rank:
    top 10% of players (rank ≤ ceil(players × 0.1), so with 8 players only 1st place):
      "İlanları senin koymadığına emin miyiz?"
    everyone else: "Motor Boğuldu!"
  This is the emotional headline of the screen: make it prominent and fun (e.g. a tilted badge or banner),
  each with its own small icon or illustration in the palette.
- Score gauge: a speedometer from ×1 (left) to ×3+ (right), log scale, ticks at ×1, ×1,5, ×2, ×3+. The needle
  sweeps to the score while the number counts up (about 1 s).
- Label above/below the score: "Piyasa Hakimiyetin".
- Countdown to the next cars: title "Yeni arabalara kalan süre", time "08:12:45" (digits in small dark tiles today),
  note "Yeni arabalar gece yarısı garajda!".
- Score chart (next prompt).
- The 5 cars, one row each: number 1–5, car title (e.g. "2019 Renault Clio 1.0 TCe Joy", can be long, truncate),
  miss text ("%9 az", "%21 fazla", "tam isabet"), a tiny accuracy bar (centre line = real price, dot = guess,
  left = too low, right = too high), and the car's multiplier chip ("×1,09"); the best car's chip is yellow.
- Buttons: "Eğlenceyi Yay" (share, primary) and "Ana sayfa" (secondary, with a house icon).
- Confetti burst when the player has just finished (keep it, make it tasteful).

Hierarchy I want: banter + score together as the hero (score clearly important but not shouting), rank pill next
to it, then the chart and the cars as supporting content, the countdown as a quiet footer, buttons always visible.
Phone: everything fits 375×812 without scrolling. Computer (1440×900): two columns (left: hero, countdown, score
chart; right: cars, buttons).

Show two versions of the hero: the "Motor Boğuldu!" case (×1,44, 3rd of 8) and the top-10% case (×1,08, 1st of 8).
```

## Prompt 5: the score chart on the results screen

```
Screen 3, part 2: the score chart ("how you did vs everyone today"). Same polish ideas as the per-car chart, so
the two charts clearly belong to the same family.

- X axis: score on a log scale from ×1 (left, perfect) to ×3+ (right). Labels: "×1", "×1,5", "×2", "×3+".
  Top right small label: "daha uzak →" (further from the right price).
- Curve: smoothed distribution of everyone's score (40 numbers).
- The player's position: a vertical line with a yellow pill "Sen ×1,44" and a yellow dot on the baseline.
- The area left of the player (players who did better) is highlighted (brighter indigo glow on the dark theme); a thicker line along the baseline
  marks the same part.
- Caption with swatch: "Koyu alandakiler seni solladı" (hidden when nobody did better).
- Same draw-in animation family as the per-car chart.
```

## Prompt 6: polish pass (send after each screen)

```
Now do a polish pass on this screen, without changing the layout idea:
1. Check every spacing value is on the 4px grid and paddings match between cards.
2. Check text sizes only use the type scale; numbers use tabular figures.
3. Check alignment: left edges line up, centred things are truly centred, icons align with text baselines.
4. Check contrast: secondary text still readable (WCAG AA) on the dark background; yellow text only for short
   highlights.
5. Long text: try the longest Turkish strings ("İlanları senin koymadığına emin miyiz?", a 40-character car
   title, "1.234 kişi seni solladı!") and make sure nothing overflows or wraps badly at 375 px.
6. Motion: one entrance sequence with small staggered delays (cards rise in, then numbers count, then
   badges pop). Nothing loops. With prefers-reduced-motion everything is static.
7. Touch targets at least 44 px tall.
Tell me what you changed.
```

---

## Short templates for iterating (one per message)

- **Too much / too little:** "The [badge / score / chart] is too [big / loud / small / faint] compared to [X]. Make
  [X] the hero and tone down [Y]." (attach screenshot)
- **Feels bland:** "This part feels flat. Add depth with [a subtle gradient / a tinted background / an inner
  highlight], staying within the palette."
- **Spacing:** "The gap between [A] and [B] feels [cramped / loose]. Use the same spacing as between [C] and [D]."
- **Doesn't fit:** "At 375×812 the screen scrolls. Make it fit by tightening [X], not by shrinking the text below
  12 px."
- **Compare:** "Give me 3 variations of only the [score hero / answer badge], side by side, and keep everything
  else the same."
- **Undo:** "Go back to version [N] for the [part], keep the rest of the current version."
- **Check computer size:** "Show the 1440×900 layout now and fix anything that looks stretched or empty."

---

# Hard mode ("Zor mod", Chat 13)

Two prompts for the new pieces of step 1. Same v0 chat setup as before: v0 saves to the design repo
`torge01/car-price-game-design`; put this work on its own branch (e.g. `v0/zor-mode`) and tell Claude the branch name.
Attach a screenshot of today's start screen and the guess screen.

The Turkish texts below are **placeholders**: change them in the prompt before sending if you want different words
(they are also listed in `docs/text-review.md`, section "Zor mod").

## Prompt 7: the start screen with the Zor door

```
New feature for the "¿Kaça Gider?" game: besides the daily 5 cars there is now a second daily mini-game, "Zor mod"
(hard mode): 5 different cars every day, guessed from the PHOTOS ONLY (no title, no details). There is also
a past-days archive. Redesign the bottom part of the START screen (attached) so it offers the main game plus
smaller "doors" to the extra modes. Keep everything else on the start screen exactly as it is (the photomosaic
poster, the title, the date line "12.12.2026 · Yarış #03", the how-to lines, the soft dark fades).

Hierarchy (like a game menu): the main button "Günün Galerisini Gez" stays the big yellow hero. Under it, two smaller
doors side by side, clearly secondary but inviting:
- Zor mod: title "Zor mod", subtitle "sadece foto", a small camera icon. States (show all):
  1. open, not started (tappable)
  2. in progress: "3 / 5"
  3. finished: shows the player's zor score, e.g. "×1,62"
  4. no zor cars today: "Bugün zor mod yok", dimmed, not tappable
- Arşiv: title "Arşiv" alone (no subtitle), Loki green (#357d3a), a calendar sign on its top-left corner. It is now built (Prompt 9
  designs its page): with archiveEnabled false it is not shown at all and the Zor door takes the full width. Design both.

The main game also has states today: before playing ("Günün Galerisini Gez"), in progress (dots + "Devam et"),
finished (score "×1,44", rank pill, countdown, "Eğlenceyi Yay" + "Sonuçları gör"). The doors sit under each of
these. On the finished state the screen is already full: keep it fitting 375×812 without scrolling.

Props: zor: { status: "none" } | { status: "open" } | { status: "progress", done: number, total: number }
| { status: "finished", score: number }; archiveEnabled: boolean.
```

## Prompt 8: the "Zor" look on the game screens

```
The Zor mod screens reuse the existing dark game screens (guess screen with the gearbox top bar, answer card,
results screen). Give them a clear "Zor" identity without a new style:

1. Top bar: a small "Zor" tag next to "Araba 2 / 5" (yellow-400 outline or a tinted chip; maybe a tiny flame or
   camera). Show it on all three screens.
2. Guess screen: PHOTOS ONLY. No title, no place, no details table. The photo gallery becomes the hero and can use
   the freed space (bigger photo, thumbnails strip or dots, still swipe + arrows + "1 / 11"). The price box and
   "Kaça Gider" button stay fixed at the bottom. Add one short hint line above the price box: "Sadece fotoğraflara
   bak, fiyatı tahmin et".
3. Answer card: same card, plus the car's title revealed at the top, e.g. "2019 Renault Clio 1.0 TCe Joy" (long
   titles truncate), as a small "so that's what it was" moment.
4. Results screen: same screen, the "Zor" tag next to the score label, and the date line on the top bar.

Show: guess screen at car 2 (phone 375×812 and computer 1440×900), answer card with a long title, results hero.
Props: same as the existing screens plus mode: "regular" | "zor" and, for the answer card, title: string.
```

## Prompt 9: the archive page and the past-day marks

```
New screens for the "¿Kaça Gider?" game: the past-days archive ("Geçmiş günler"): players can play any of the last
30 days they missed, both the Normal set and the Hard Mode set. The home door for it ("Arşiv", Loki green with a calendar sign,
calendar icon) was already designed in Prompt 7: do not redesign it. Keep the dark look (page #0e0838, cards
#1e1b4b / #221d5c, indigo-600 and yellow-400 accents, Arial only).

1. The shelf page "Geçmiş günler" (phone 375×812 and computer 1440×900). Top bar with the title "Geçmiş günler", then a
   vertical list of day cards, newest first. Each card: a heading "11.12.2026 · Yarış #02", then up to two rows:
   - a "Normal" row,
   - a Hard Mode row (use the same caution-sign tag as the Zor screens instead of the word).
   A day may have no Hard Mode row (that set was not live). Each row is tappable and shows on its right side one of
   three states (show all):
   1. not started: "Oyna"
   2. in progress: "Devam · 3 / 5"
   3. finished: the score, e.g. "×1,44" (yellow)
   Under the list a small "Ana sayfa" link. Empty state: a calm centred line "Henüz geçmiş gün yok".

2. The top bar on a past day's guess screen: under "Araba 2 / 5" a small second line with the day's date and race
   number, "11.12.2026 · Yarış #02" (about 10px, indigo-300, centred). It must not push the gearbox counter around;
   works together with the Hard Mode tag.

3. The results screen of a past day: same screen as today's, with these differences. The rank pill says "O gün
   oynasaydın 1.204 kişiden 37. olurdun" (it is a "what if", not a real rank). The chart's caption says "O günün
   oyuncularına göre". No countdown and no "Daha zoruna var mısın?" link. The button that was "Ana sayfa" is now
   "Geçmiş günler" and goes back to the shelf. The shared text gets a last tag on its first line: "Geçmiş gün".

Show: the shelf with 3 days (one with all states, one without Hard Mode), the empty state, the guess screen top bar
on a past day, the past results hero.
Props: days: ShelfDay[] where ShelfDay = { date: string (yyyy-mm-dd); regular: ShelfSet | null; zor: ShelfSet | null };
ShelfSet = { status: "open" } | { status: "progress", done: number, total: number }
| { status: "finished", score: number }; for the top bar note?: string; for the results past?: boolean.
```
