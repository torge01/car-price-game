# Results screen: one line per car (Chat 13, 2026-12-13)

**Why (owner):** the results screen is too crowded. The car rows take too much space, tire the eye, and leave no room
for the score curve. On a 360×740 phone the curve got about 80 px and looked empty.

**Approaches shown as a clickable mockup (.superpowers/brainstorm/results-options.html):**
- A. One line per car: number, name (cut with "…"), "%79 az", ×chip. The accuracy bars go. The curve gets ~235 px. **Picked by the owner.**
- B. Keep the bars and tighten the rows. The curve gets ~171 px, and the screen stays busy.
- C. A big curve, with the cars folded behind "Arabaları gör". The calmest screen, but the cars need a tap.

**Design (A):**
- Each car row is a single line: position, title (truncated), how far off (`formatMiss`), multiplier chip. About 36 px on a phone.
- The best car keeps its yellow chip, shine and chime. Its "EN İYİ" tag sits inline after the title (as in the mockup),
  no longer hanging above the row.
- The per-car accuracy bar (AccuracyBar, guessOffset and its animations) is removed.
- The curve's box takes the freed height (it already grows to fill the space).
- The yellow rank pill may wrap onto two lines, so the long archive line ("O gün oynasaydın 16 kişiden 16. olurdun")
  no longer runs off the card.
- Desktop keeps the same one-line rows, with its larger text.

**Non-goals:** no change to the score card, the curve's drawing, the buttons or the row animations' timing.
