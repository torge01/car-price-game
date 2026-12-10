// One-off: turns the owner's AI-made car picture into public/mosaic/car.webp (the big picture of the start-screen
// mosaic). Paints out the small grille emblem, pads the picture on every side and fades the padding into BG, so the
// square can sit on a plain background of any shape. Usage: node scripts/prepare-mosaic-car.mjs <source.png>
import sharp from "sharp";

const BG = [14, 8, 56]; // keep in step with BG in src/lib/mosaic.ts
const OUT = 1024;
const PAD = 0.15; // padding on each side, as a share of the source side
const src = process.argv[2];
if (!src) throw new Error("usage: node scripts/prepare-mosaic-car.mjs <source.png>");

const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const px = Buffer.from(data);

// Emblem in the grille, at about (0.885, 0.548) of the source: cover it with grille slats from just to its left.
const ex = Math.round(0.877 * w), ey = Math.round(0.528 * h), ew = Math.round(0.022 * w), eh = Math.round(0.04 * h);
const shift = Math.round(0.03 * w);
for (let y = ey; y < ey + eh; y++) {
  for (let x = ex; x < ex + ew; x++) {
    const to = (y * w + x) * 3, from = (y * w + x - shift) * 3;
    for (let c = 0; c < 3; c++) px[to + c] = px[from + c];
  }
}

// Pad by copying the edge pixels outward, blur the padding a lot, then fade it into BG.
const pad = Math.round(PAD * w);
const size = w + 2 * pad;
const padded = await sharp(px, { raw: { width: w, height: h, channels: 3 } })
  .extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: "copy" })
  .raw().toBuffer();
const blurred = await sharp(padded, { raw: { width: size, height: size, channels: 3 } }).blur(40).raw().toBuffer();
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const out = Buffer.alloc(size * size * 3);
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 3;
    // Distance (in source-side units) from the source picture's edge: negative inside the padding.
    const inside = Math.min(x - pad, y - pad, pad + w - 1 - x, pad + h - 1 - y) / w;
    const keep = smooth(-0.02, 0.06, inside); // original picture vs blurred copy, a soft seam just inside its edge
    const fade = smooth(-PAD, -0.01, inside); // blurred padding vs BG
    for (let c = 0; c < 3; c++) {
      const outer = BG[c] + (blurred[i + c] - BG[c]) * fade;
      out[i + c] = Math.round(outer + (padded[i + c] - outer) * keep);
    }
  }
}
await sharp(out, { raw: { width: size, height: size, channels: 3 } }).resize(OUT, OUT).webp({ quality: 90 }).toFile("public/mosaic/car.webp");
console.log(`wrote public/mosaic/car.webp (${OUT}×${OUT}) from ${w}×${h}`);
