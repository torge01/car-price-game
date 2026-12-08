# Sample findings: 5 Chrome single-file saves (.mhtml)

Checked 2026-12-07: Mini Cooper, Renault Clio, Renault Megane, Toyota Corolla
and VW Scirocco listings, saved by the owner with Chrome "Webpage, Single File".

## Photos: the saves do not contain the gallery
- Each save holds **one** listing photo at 528×396 (AVIF, `x5_` size) plus
  100×75 thumbnails (`thmb_`) of the rest. That's below the 600 px minimum,
  and far below the 1280 px target.
- The full-size photo URLs (`big_`, `x16_`) are referenced in the HTML but
  not embedded. Downloading them would mean the game requesting files from
  sahibinden's image servers, which the spec forbids.
- Other embedded images are site assets (icons, the 929×763 painted/changed
  panel diagrams). The photo filter must ignore anything not on the listing
  photo host.
- **Conclusion:** per the Task 9 decision rule, the photos have to come from
  somewhere other than the .mhtml. The owner decides how (see the plan).

## Text: complete, but noisy
- Every save has the full listing text (~17–19k chars after stripping tags):
  title, specs, damage info, description, "İlan No".
- The page also contains **other listings' prices** (e.g. "Benzer ilanlar"):
  up to 6 TL amounts per page. Since the owner types the price, this only
  matters for the description cleanup and the text check.
- Gallery/dealer listings include a **phone number** in the page text
  (2 of 5 samples) and the dealer's name in the title (e.g. "B&İ MOTORS'DAN").
  Both must be removed by the AI step and caught by the text check.
- Titles are seller-written ads ("BOYASIZ TRAMERSİZ ALLSTAR-R LİNE…"). The
  game title should be built from the make/model/engine/trim fields instead.
- The listing number appears as "İlan No 13…". It must not reach players.
