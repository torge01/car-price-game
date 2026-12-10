'use client';

import { useEffect, useRef, useState } from "react";
import { MOSAIC_COLS, MOSAIC_ROWS, assignPhotos, drawCar, luminance, tileColors, type Rgb } from "@/lib/mosaic";

/** Canvas pixels per tile: big enough that the photos are still clear while the view is zoomed in. */
const TILE = 64;
/** How strongly each photo is tinted toward the big picture's colour at its spot. */
const TINT = 0.58;
const MAX_PHOTOS = 12;
const LOAD_TIMEOUT_MS = 1500;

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

function drawMosaic(canvas: HTMLCanvasElement, photos: Loaded[], seed: number): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  // The big picture, sampled once per tile.
  const S = 6;
  const board = document.createElement("canvas");
  board.width = MOSAIC_COLS * S;
  board.height = MOSAIC_ROWS * S;
  const bctx = board.getContext("2d", { willReadFrequently: true });
  if (!bctx) return false;
  drawCar(bctx, board.width, board.height);
  const colors = tileColors(bctx.getImageData(0, 0, board.width, board.height).data, MOSAIC_COLS, MOSAIC_ROWS, S);
  const pick = assignPhotos(colors.map(luminance), photos.map((p) => p.lum), seed);

  canvas.width = MOSAIC_COLS * TILE;
  canvas.height = MOSAIC_ROWS * TILE;
  ctx.fillStyle = "#1e1b4b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  colors.forEach((rgb: Rgb, i) => {
    const x = (i % MOSAIC_COLS) * TILE + 1;
    const y = Math.floor(i / MOSAIC_COLS) * TILE + 1;
    const size = TILE - 2;
    const photo = photos[pick[i]];
    if (photo) {
      // Square crop from the middle of the photo.
      const { naturalWidth: w, naturalHeight: h } = photo.img;
      const side = Math.min(w, h);
      ctx.drawImage(photo.img, (w - side) / 2, (h - side) / 2, side, side, x, y, size, size);
    }
    ctx.fillStyle = `rgba(${rgb.map(Math.round).join(",")},${photo ? TINT : 1})`;
    ctx.fillRect(x, y, size, size);
  });
  return true;
}

/**
 * The start screen's picture: today's listing photos as small tiles that together form one big car. It opens
 * zoomed in on a few tiles and pulls back until the whole car shows (no zoom when the player prefers reduced motion).
 */
export function CarMosaic({ photos, className = "" }: { photos: string[]; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const key = photos.slice(0, MAX_PHOTOS).join("|");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const srcs = key ? key.split("|") : [];
      const loaded = await loadPhotos(srcs);
      if (cancelled || !canvas.current) return;
      if (drawMosaic(canvas.current, loaded, seedOf(srcs))) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  return (
    <div className={`relative aspect-[3/2] w-full overflow-hidden rounded-3xl bg-indigo-950/10 shadow-soft ${className}`} aria-hidden="true">
      <canvas ref={canvas} className={`block h-full w-full ${ready ? "mosaic-zoom" : "opacity-0"}`} />
    </div>
  );
}
