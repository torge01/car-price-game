# Start-screen photomosaic, made once a day on the server — design

Date: 2026-12-11. Branch: `chat11-mosaic-start` (first version, not live). Status: waiting for the owner's approval.

## Why

The start screen of "Arabayı Fiyatla" opens on one sharp listing photo and zooms out until that photo is one small
tile in a big picture of a car made of the day's listing photos. The owner likes the idea, but the first version
looks forced:

1. the big picture is a flat cartoon car drawn with canvas paths, so it reads as pixel art;
2. tiles are tinted 58 % toward the picture's colour, so they look like coloured squares;
3. only ~10 grey-ish street photos are used, so matching by brightness does little;
4. every phone downloads ~10 full-size photos and builds the mosaic itself.

Success: on a phone, the screen opens on one sharp listing photo and pulls back to a convincing photomosaic of a
realistic yellow car that fills the background; it works for any day's cars with no hand-tuning; it loads fast;
the owner sees each day's mosaic in the admin before the day goes live.

## Goals, non-goals, anti-goals

- Goals: realistic big picture; hundreds of tile choices; true colour matching (average colour, not brightness);
  no photo next to itself; one pre-made image per screen shape, made on the server; admin preview; zoom kept.
- Non-goals: a separate project/repository (it fits here: one new server module, one admin block, one client
  component); a database change (none needed, see Storage); live re-building during the day.
- Anti-goals (a failure even if it works): a mosaic that shows a pulled car's photo; tiles from a day that hasn't
  been played yet (spoils tomorrow's cars); keeping photo-derived files longer than the 30-day photo rule; the
  game's server contacting the listing site; slowing down the start page for players.

## The big picture (decided by the owner)

- The owner made it with an AI image tool: `Metallic Yellow Retro Muscle Coupe.png`, 1254×1254, a made-up yellow
  retro coupe, front three-quarter view, on a deep indigo studio background with a reflective floor. The first
  attempt (a real Chevrolet Camaro with logos) was rejected for brand reasons.
- Our call: paint out the small emblem in the grille (it looks a bit like a running horse) before committing.
- Stored once in the repo as `public/mosaic/car.webp` (high quality, ~200 KB). It is both the server's source
  picture and the fallback background (see Fallback).
- The image's edges are not uniform (the car and its reflection reach the sides), so the server places the square
  on a dark indigo background sampled from the image's own border and feathers the square's edges into it. That
  lets one square picture fill any screen shape.

## Approaches considered

1. **Keep building on the phone (the first version), just with a better picture.** Cheapest change, but every
   phone still downloads many full photos and does heavy work, and there is nothing for the owner to check in the
   admin. Rejected.
2. **Make the mosaic once per day on the server (chosen).** The server already has the image tool `sharp` (it
   blurs plates). It builds finished images when the day's cars change and stores them next to the photos; phones
   download one image. The owner can look at exactly what players will see.
3. **Use one of the day's listing photos as the big picture.** Realistic, changes daily, but listing photos are
   cluttered and the car is often small; quality would vary by day. The owner chose an AI-made picture instead.

## How it works

### Tile pool

- For the day being built: every photo of the day's **approved** cars (never pulled ones), downloaded from our own
  `photos` bucket. Each photo gives several square crops (left, middle, right; plus a mirrored copy of the middle),
  so 60 photos give ~240 tile choices. Each crop is shrunk to a small square and its average colour is measured.
- The day's crops are saved as one small "tile sheet" image per day: `mosaic/tiles/<date>.webp`.
- History: the build also reads the tile sheets of up to 29 earlier days, but only days strictly before the real
  current date at build time (already played). A mosaic for a day several days ahead therefore never contains a
  not-yet-played car. Missing sheets (days before this feature) are simply skipped; the pool grows over time.

### Matching

- The target (the car picture on its background) is divided into a grid of square tiles. Each grid cell's average
  colour is compared with every tile's average colour in a colour space that matches how eyes see differences
  (Lab). Each cell gets the closest tile that is not the same source photo as any already-placed cell within two
  cells.
- Each placed tile is colour-shifted toward its cell's colour (keeps the photo's detail, moves its average), and
  the target picture is laid over it at roughly 25–35 % strength, with a thin dark line between tiles. Exact
  strengths are tuned by eye on real photos; that tuning is the builder's call.
- One cell on the car's side (fixed in code, because the car picture is fixed) is always the start photo: the first
  photo of the day's approved car in position 1 (the same for every player, even one who kept a replaced car).
  The zoom starts from there.

### Outputs per day

Stored in the public `photos` bucket (WebP only, under 2 MB each), under a name that includes a short fingerprint
of the day's approved cars and their photo files plus a format version:
`mosaic/<date>/<fingerprint>-tall.webp` (phones, about 1120×2240, ~28 tiles across),
`-wide.webp` (computers, about 1920×1080), and for each shape a sharper close-up of the tiles around the start
cell (`-tall-near.webp`, `-wide-near.webp`, about 11×11 tiles at ~96 px) so the first seconds of the zoom aren't
blurry. Files never change once written (cached for a year); a new fingerprint means new files, and the build then
deletes that day's older files.

No database change: the start page computes the fingerprint from the day's cars it already loads, so it knows the
file names without asking storage. If the cars changed since the build (a car pulled, a photo re-blurred), the
fingerprint no longer matches and the old mosaic is simply never shown.

### When it is built

- Automatically, in the background after the admin action finishes (Next.js `after`), whenever a day's cars
  change: approve, pull, a photo blurred, a car's photos edited. The build only runs when the day has all 5
  positions filled and the expected files don't exist yet.
- From the admin, a "Mozaiği yeniden oluştur" button per day, for retries.
- Expected build time: a few seconds (download ~60 photos, small image work).

### Admin

- In the schedule, each complete upcoming day (and today) shows a small preview of its phone mosaic, tappable to
  open it full size, with a status: ready, being made, or not up to date (with the rebuild button).

### Start screen

- Loads, in order: the start photo (the same file the game shows for car 1, so it is cached for the game), the
  close-up, then the full mosaic for the screen's shape. One mosaic image instead of ~10 full photos, and no heavy
  work on the phone.
- Zoom: holds the sharp photo briefly, then pulls back in about 2.5 s; during the first part the start photo and
  the close-up are drawn, later the full mosaic. The text card rises as the zoom ends.
- Plays fully only on the **first visit of the day** (remembered on the device). Later visits show the finished
  mosaic right away and the card appears at once. (Our proposal, made earlier; the owner can change it.)
- Reduced motion: no zoom, finished mosaic at once.
- Fallback when there is no mosaic for today (not built yet, out of date, or no game today): the car picture
  itself, without tiles, on the dark background. Never the old phone-built mosaic (its code is removed).

### Cleanup

- Day mosaics are deleted once their day is over (kept until the day after, for time-zone safety); tile sheets are
  deleted 30 days after their day, the same rule as the photos. So no photo-derived file outlives the 30-day rule.
- Runs in the existing daily cleanup job.

## Testing

- Unit tests: colour conversion and distance, grid matching (closest colour wins, no repeat within two cells,
  repeatable), fingerprint (changes when a car or photo changes, ignores pulled cars), history day selection (never
  a day on/after the build date except the day itself), cleanup date rules.
- Server test against the local database: approve the 5th car → files appear under the right names; pull → the
  start page no longer points to them; rebuild replaces old files.
- Existing e2e must still pass (start screen → Başla → game).
- Visual tuning: render mosaics locally from test photos and look at them before pushing.
- Then a preview branch for the owner; live only after the owner's yes.

## Left to the builder

Exact tile sizes, colour-shift and overlay strengths, crop variants, image qualities, the background colour
sampling and edge feathering, zoom timings, admin layout details, and file-tracing setup so the server can read
`public/mosaic/car.webp` on Vercel.
