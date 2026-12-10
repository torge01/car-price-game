'use client';

import { useEffect, useRef, useState } from "react";
import type { DayMosaic } from "@/lib/types";
import { BG, LAYOUTS, NEAR_SPAN, NEAR_TILE, TILE, nearWindow, startCell, variantFor, type Variant } from "@/lib/mosaic";

/** The first car photo is shown on its own for HOLD_MS, then the view pulls back over ZOOM_MS. */
const HOLD_MS = 600;
const ZOOM_MS = 2400;
/** The text card starts rising this far into the zoom. */
const DONE_AT = 0.85;
const LOAD_TIMEOUT_MS = 2500;
const SEEN_KEY = "mosaic-seen";
const CAR_PICTURE = "/mosaic/car.webp";

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Resolves with the images, or null if any fails or they take longer than LOAD_TIMEOUT_MS. */
function loadAll(srcs: string[]): Promise<HTMLImageElement[] | null> {
  return Promise.race([
    Promise.all(srcs.map(load)).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), LOAD_TIMEOUT_MS)),
  ]);
}

/** True the first time this device opens today's game (and remembers it); false if storage is unavailable. */
function firstVisitToday(date: string): boolean {
  try {
    if (localStorage.getItem(SEEN_KEY) === date) return false;
    localStorage.setItem(SEEN_KEY, date);
    return true;
  } catch {
    return false;
  }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

type Images = { full: HTMLImageElement; near: HTMLImageElement | null; start: HTMLImageElement | null } | { car: HTMLImageElement };

/**
 * Sizes the canvas to the screen and returns a function drawing the picture at zoom progress p: 0 = the start
 * cell's photo fills the screen, 1 = the whole picture, cover-fitted and anchored at the top.
 */
function setup(canvas: HTMLCanvasElement, images: Images) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(canvas.clientWidth * dpr);
  const H = Math.round(canvas.clientHeight * dpr);
  canvas.width = W;
  canvas.height = H;
  const v: Variant = variantFor(W, H);
  const { cols, rows, car } = LAYOUTS[v];
  const IW = cols * TILE;
  const IH = rows * TILE;
  const s = Math.max(W / IW, H / IH);
  const ox = (W - IW * s) / 2;
  ctx.imageSmoothingQuality = "high";

  if ("car" in images) {
    // No mosaic today (or it didn't load): the car picture alone, where the mosaic would show it.
    return () => {
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(images.car, ox + car.x * s, car.y * s, car.size * s, car.size * s);
    };
  }

  const { col: sc, row: sr } = startCell(v);
  const { col0, row0 } = nearWindow(v);
  const T0 = Math.max(W, H); // the start cell covers the screen
  const T1 = TILE * s; // the whole picture fits
  const endX = ox + (sc + 0.5) * T1;
  const endY = (sr + 0.5) * T1;

  return (p: number) => {
    const e = ease(clamp01(p));
    const T = Math.exp(Math.log(T0) + (Math.log(T1) - Math.log(T0)) * e);
    const f = (1 / T - 1 / T0) / (1 / T1 - 1 / T0);
    const cx = W / 2 + (endX - W / 2) * f;
    const cy = H / 2 + (endY - H / 2) * f;
    const k = T / TILE; // screen pixels per image pixel
    const x0 = cx - (sc + 0.5) * T;
    const y0 = cy - (sr + 0.5) * T;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(images.full, x0, y0, IW * k, IH * k);
    if (images.near && T > T1 * 1.05) ctx.drawImage(images.near, x0 + col0 * T, y0 + row0 * T, NEAR_SPAN * T, NEAR_SPAN * T);
    // The sharp listing photo on the start cell, fading into its mosaic tile as the view pulls back.
    const a = clamp01(Math.log(T / NEAR_TILE) / Math.log(T0 / NEAR_TILE));
    if (images.start && a > 0) {
      const { naturalWidth: w, naturalHeight: h } = images.start;
      const side = Math.min(w, h);
      ctx.globalAlpha = a;
      ctx.drawImage(images.start, (w - side) / 2, (h - side) / 2, side, side, x0 + sc * T, y0 + sr * T, T, T);
      ctx.globalAlpha = 1;
    }
  };
}

/**
 * The start screen's background: the day's photomosaic, made once on the server. On the first visit of the day it
 * opens on one sharp listing photo and pulls back until the whole car shows; later visits, reduced motion and a
 * missing mosaic show the finished picture at once. Calls `onDone` when the text card may appear.
 */
export function CarMosaic({ mosaic, date, onDone }: { mosaic: DayMosaic | null; date: string; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const done = useRef(onDone);
  // Decided once per screen (development runs effects twice, which would otherwise mark the day seen first).
  const firstVisit = useRef<boolean | null>(null);
  useEffect(() => {
    done.current = onDone;
  });
  const base = mosaic?.base ?? "";
  const start = mosaic?.start ?? "";

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let animating = false;
    let draw: ((p: number) => void) | null = null;
    let images: Images | null = null;
    let size = { w: 0, h: 0 };
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    firstVisit.current ??= firstVisitToday(date);
    const animate = Boolean(base) && firstVisit.current && !reduce;
    if (!animate) done.current();

    const redraw = () => {
      const el = canvas.current;
      if (!el || !images || animating) return;
      const w = el.clientWidth, h = el.clientHeight;
      // Small height changes (the phone's address bar hiding) just stretch the picture a little.
      if (w === size.w && Math.abs(h - size.h) < size.h * 0.15) return;
      size = { w, h };
      draw = setup(el, images);
      draw?.(1);
    };

    (async () => {
      const el = canvas.current;
      if (!el) return;
      const v = variantFor(el.clientWidth, el.clientHeight);
      let got: HTMLImageElement[] | null = null;
      if (base) {
        got = await loadAll(animate ? [`${base}-${v}.webp`, `${base}-${v}-near.webp`, start] : [`${base}-${v}.webp`]);
      }
      if (cancelled) return;
      if (got) images = { full: got[0], near: got[1] ?? null, start: got[2] ?? null };
      else {
        const car = await loadAll([CAR_PICTURE]);
        if (cancelled) return;
        if (car) images = { car: car[0] };
      }
      if (!images) {
        done.current();
        return;
      }
      size = { w: el.clientWidth, h: el.clientHeight };
      draw = setup(el, images);
      if (!draw) {
        done.current();
        return;
      }
      const zoom = animate && got !== null;
      draw(zoom ? 0 : 1);
      setReady(true);
      if (!zoom) {
        done.current();
        return;
      }
      animating = true;
      let told = false;
      const t0 = performance.now() + HOLD_MS;
      const frame = (now: number) => {
        if (cancelled) return;
        const p = (now - t0) / ZOOM_MS;
        draw?.(p);
        if (!told && p >= DONE_AT) {
          told = true;
          done.current();
        }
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
  }, [base, start, date]);

  return (
    <canvas ref={canvas} aria-hidden="true"
      className={`fixed inset-0 h-dvh w-full transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`} />
  );
}
