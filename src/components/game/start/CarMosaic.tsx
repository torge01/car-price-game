'use client';

import { useEffect, useRef, useState } from "react";
import { DOOR, assignPhotos, carBox, drawScene, luminance, tileColors } from "@/lib/mosaic";

/** How strongly each photo is tinted toward the big picture's colour at its spot. */
const TINT = 0.58;
const MAX_PHOTOS = 12;
const LOAD_TIMEOUT_MS = 1500;
/** The first car photo is shown on its own for this long, then the view pulls back over ZOOM_MS. */
const HOLD_MS = 700;
const ZOOM_MS = 2600;

type Loaded = { img: HTMLImageElement; lum: number | null };

function load(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Loads a photo and measures its brightness. If the host doesn't allow measuring, it's still used, unmeasured. */
async function loadPhoto(src: string): Promise<Loaded | null> {
  try {
    const img = await load(src, true);
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 8;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return { img, lum: null };
      ctx.drawImage(img, 0, 0, 8, 8);
      const [avg] = tileColors(ctx.getImageData(0, 0, 8, 8).data, 1, 1, 8);
      return { img, lum: luminance(avg) };
    } catch {
      return { img, lum: null };
    }
  } catch {
    try {
      return { img: await load(src, false), lum: null };
    } catch {
      return null;
    }
  }
}

/** Waits for the photos, but never longer than LOAD_TIMEOUT_MS: whatever has loaded by then is used. */
async function loadPhotos(srcs: string[]): Promise<Loaded[]> {
  const got: (Loaded | null)[] = srcs.map(() => null);
  const all = Promise.all(srcs.map((s, i) => loadPhoto(s).then((p) => { got[i] = p; })));
  await Promise.race([all, new Promise((r) => setTimeout(r, LOAD_TIMEOUT_MS))]);
  return got.filter((p): p is Loaded => p !== null);
}

function seedOf(srcs: string[]): number {
  let h = 2166136261;
  for (const ch of srcs.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Draws a photo's middle square into a square on the canvas. */
function drawPhoto(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, size: number) {
  const { naturalWidth: w, naturalHeight: h } = img;
  const side = Math.min(w, h);
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, x, y, size, size);
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Lays the mosaic out for a cssW×cssH screen and returns a function that draws it at zoom progress p (0 = the
 * door tile's photo fills the screen, 1 = the whole car). Zoomed in, tiles are drawn straight from the full photos,
 * so the first photo is sharp; once tiles are small, a pre-drawn copy of the finished mosaic is scaled instead.
 */
function layout(canvas: HTMLCanvasElement, photos: Loaded[], seed: number, cssW: number, cssH: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(cssW * dpr);
  const H = Math.round(cssH * dpr);
  canvas.width = W;
  canvas.height = H;

  // Grid: square tiles about 1/28 of the short side; the grid is centred and may run past the edges.
  const tile = Math.min(22, Math.max(12, Math.min(cssW, cssH) / 28)) * dpr;
  const cols = Math.ceil(W / tile);
  const rows = Math.ceil(H / tile);
  const offX = (cols * tile - W) / 2;
  const offY = (rows * tile - H) / 2;

  // The big picture, sampled once per tile.
  const S = 6;
  const board = document.createElement("canvas");
  board.width = cols * S;
  board.height = rows * S;
  const bctx = board.getContext("2d", { willReadFrequently: true });
  if (!bctx) return null;
  drawScene(bctx, board.width, board.height);
  const colors = tileColors(bctx.getImageData(0, 0, board.width, board.height).data, cols, rows, S);
  const pick = assignPhotos(colors.map(luminance), photos.map((p) => p.lum), seed);

  // The zoom starts from the tile on the car's door, showing the first photo (the first car's), untinted.
  const box = carBox(board.width, board.height);
  const sc = Math.min(cols - 1, Math.floor((box.x + (DOOR.x / 360) * box.w) / S));
  const sr = Math.min(rows - 1, Math.floor((box.y + (DOOR.y / 240) * box.h) / S));
  if (photos.length > 0) pick[sr * cols + sc] = 0;
  const fill = colors.map((c) => c.map(Math.round).join(","));

  // Pre-drawn finished mosaic, P pixels per tile (kept under ~8 million pixels).
  const P = Math.max(16, Math.min(64, Math.floor(Math.sqrt(8e6 / (cols * rows)))));
  const pre = document.createElement("canvas");
  pre.width = cols * P;
  pre.height = rows * P;
  const pctx = pre.getContext("2d");
  if (!pctx) return null;
  const drawTiles = (c: CanvasRenderingContext2D, size: number, at: (col: number, row: number) => [number, number],
    range: [number, number, number, number], tint: number) => {
    const gap = Math.max(1, size / 48);
    const [c0, c1, r0, r1] = range;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const i = row * cols + col;
        const [x, y] = at(col, row);
        const photo = photos[pick[i]];
        if (photo) drawPhoto(c, photo.img, x + gap / 2, y + gap / 2, size - gap);
        const a = photo ? tint : 1;
        if (a > 0) {
          c.fillStyle = `rgba(${fill[i]},${a})`;
          c.fillRect(x + gap / 2, y + gap / 2, size - gap, size - gap);
        }
      }
    }
  };
  pctx.fillStyle = "#1e1b4b";
  pctx.fillRect(0, 0, pre.width, pre.height);
  drawTiles(pctx, P, (c, r) => [c * P, r * P], [0, cols - 1, 0, rows - 1], TINT);

  const T0 = Math.max(W, H); // the door tile covers the screen
  const T1 = tile; // the whole grid fits the screen
  const SWITCH = 2 * P; // below this tile size, scale the pre-drawn copy
  // Door tile centre: screen centre at the start, its own place in the grid at the end.
  const endX = (sc + 0.5) * tile - offX;
  const endY = (sr + 0.5) * tile - offY;

  return (p: number) => {
    const e = ease(clamp01(p));
    const T = Math.exp(Math.log(T0) + (Math.log(T1) - Math.log(T0)) * e);
    const f = (1 / T - 1 / T0) / (1 / T1 - 1 / T0);
    const cx = W / 2 + (endX - W / 2) * f;
    const cy = H / 2 + (endY - H / 2) * f;
    ctx.fillStyle = "#1e1b4b";
    ctx.fillRect(0, 0, W, H);
    if (T > SWITCH) {
      // Zoomed in: only the few visible tiles, straight from the photos. The tint fades in on the way out.
      const tint = TINT * clamp01(Math.log(T0 / T) / Math.log(T0 / SWITCH));
      const at = (col: number, row: number): [number, number] => [cx + (col - sc - 0.5) * T, cy + (row - sr - 0.5) * T];
      const c0 = Math.max(0, Math.floor(sc + (0 - cx) / T));
      const c1 = Math.min(cols - 1, Math.ceil(sc + (W - cx) / T));
      const r0 = Math.max(0, Math.floor(sr + (0 - cy) / T));
      const r1 = Math.min(rows - 1, Math.ceil(sr + (H - cy) / T));
      drawTiles(ctx, T, at, [c0, c1, r0, r1], tint);
    } else {
      const k = T / P;
      ctx.drawImage(pre, (sc + 0.5) * P - cx / k, (sr + 0.5) * P - cy / k, W / k, H / k, 0, 0, W, H);
    }
  };
}

/**
 * The start screen's background: today's listing photos as small tiles that together form one big car. It opens
 * on a single car photo filling the screen and pulls back until the whole car shows (straight to the car when the
 * player prefers reduced motion).
 */
export function CarMosaic({ photos }: { photos: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const key = photos.slice(0, MAX_PHOTOS).join("|");

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let loaded: Loaded[] = [];
    let size = { w: 0, h: 0 };
    let animating = false;
    const srcs = key ? key.split("|") : [];

    const redraw = () => {
      const el = canvas.current;
      if (!el || animating) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      // Small height changes (the phone's address bar hiding) just stretch the picture a little.
      if (w === size.w && Math.abs(h - size.h) < size.h * 0.15) return;
      size = { w, h };
      layout(el, loaded, seedOf(srcs), w, h)?.(1);
    };

    (async () => {
      loaded = await loadPhotos(srcs);
      const el = canvas.current;
      if (cancelled || !el) return;
      size = { w: el.clientWidth, h: el.clientHeight };
      const draw = layout(el, loaded, seedOf(srcs), size.w, size.h);
      if (!draw) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || loaded.length === 0;
      draw(still ? 1 : 0);
      setReady(true);
      if (still) return;
      animating = true;
      const start = performance.now() + HOLD_MS;
      const frame = (now: number) => {
        if (cancelled) return;
        const p = (now - start) / ZOOM_MS;
        draw(p);
        if (p < 1) raf = requestAnimationFrame(frame);
        else animating = false;
      };
      raf = requestAnimationFrame(frame);
    })();

    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(redraw, 200);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [key]);

  return (
    <canvas ref={canvas} aria-hidden="true"
      className={`fixed inset-0 h-dvh w-full transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`} />
  );
}
