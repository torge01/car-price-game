# Start screen as a poster (no white card) — short design

Date: 2026-12-11. Branch: `chat11-mosaic-start` (on preview, not live). Builds on `2026-12-11-start-mosaic-design.md`.

**Why:** the owner likes the mosaic background, but the white "Arabayı Fiyatla" card covers half of it, sticks out
and takes the glamour away. The text and buttons should feel part of the picture, like a game's title screen.

**Approaches** (owner picked A, checked on mockups with today's real mosaic):
- A. Poster — title at the top, car in the middle, how-to and button at the bottom, on soft dark fades. **Chosen.**
- B. Everything stacked at the bottom — calmer, but more "app" than "poster".
- C. Dark see-through panel instead of the white one — smallest change, but still a box.

**Decided by the owner:**
- Layout A, how-to as the three plain lines (A2), not chips.
- The car moves down "a bit" on phones (about 75 points) so its roof clears the date: tall layout car `y` from −164 to 56.

**Our calls (shown in the mockups, not objected to):**
- No card. A dark fade (into `BG`) at the top behind the title and a taller one at the bottom behind the text and
  buttons. Text white; "Fiyatla" and the main button yellow-400 with ink text; secondary button see-through white.
- Same poster on every screen: halfway (white/yellow/faint dots, "2 / 5 …", Devam et), finished ("Günün skoru",
  big yellow score, yellow rank pill, countdown in light text, Paylaş + Sonuçları gör), coming soon (title and
  "Bugünün arabaları yakında" only).
- Title and bottom block appear when the zoom ends (same rule as the card today: first visit of the day waits for
  the zoom, otherwise at once).
- Computers: the same poster; the wide layout's car moves down the same way so it clears the title (tuned by eye).
- The layout change gets `MOSAIC_VERSION` 2, so every day gets new images; the admin rebuilds missing ones on open.
- Keep Arial and the colour rules (ink, indigo-600, yellow-400; page #f4f5fb stays for the other screens).

**Goals / non-goals:** goal is the look above with the same texts and buttons. No new texts, features or game logic.
Anti-goal: text that is hard to read over the busy mosaic.
