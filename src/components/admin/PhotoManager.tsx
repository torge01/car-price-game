'use client';

import { useRef, useState } from "react";
import type { Box } from "@/lib/types";
import type { PhotoWarningKind } from "@/lib/photoWarnings";
import { strings } from "@/lib/strings";

export type EditorPhoto = { path: string; width: number; height: number; url: string };
const a = strings.admin;

type Props = {
  photos: EditorPhoto[];
  onChange: (photos: EditorPhoto[]) => void;
  /** photo index -> warning kinds (already mapped to the current order) */
  warnings: Map<number, PhotoWarningKind[]>;
  /** true while the local list differs from what is saved (blur works on saved indexes only) */
  dirty: boolean;
  onBlur: (index: number, box: Box) => Promise<string | null>;
};

type Drag = { x0: number; y0: number; x1: number; y1: number };

export function PhotoManager({ photos, onChange, warnings, dirty, onBlur }: Props) {
  const [drawing, setDrawing] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  // Only the pointer that started the drag may move or finish it; releasing ends it for good.
  const activePointer = useRef<number | null>(null);

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    const next = [...photos];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const point = (e: React.PointerEvent) => {
    const r = frame.current!.getBoundingClientRect();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointer.current = e.pointerId;
    const p = point(e);
    setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag || activePointer.current === null || activePointer.current !== e.pointerId) return;
    const p = point(e);
    setDrag({ ...drag, x1: p.x, y1: p.y });
  };
  const up = (e: React.PointerEvent) => {
    if (activePointer.current !== e.pointerId) return;
    moveDrag(e);
    activePointer.current = null;
  };
  const cancel = (e: React.PointerEvent) => {
    if (activePointer.current === e.pointerId) activePointer.current = null;
  };
  const box = (d: Drag | null): Box | null => {
    if (!d) return null;
    const b = { x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) };
    return b.w > 0.01 && b.h > 0.01 ? b : null;
  };

  const stop = () => { setDrawing(null); setDrag(null); activePointer.current = null; };
  const apply = async () => {
    const b = box(drag);
    if (drawing === null || !b) return;
    setBusy(true);
    setError(null);
    const err = await onBlur(drawing, b);
    setBusy(false);
    if (err) setError(err);
    else stop();
  };

  if (photos.length === 0) return <p className="text-sm text-neutral-500">{a.photoNone}</p>;

  const selected = box(drag);
  return (
    <ul className="flex flex-col gap-3">
      {error && <li role="alert" className="text-sm text-red-600">{error}</li>}
      {photos.map((p, i) => {
        const kinds = warnings.get(i) ?? [];
        const isDrawing = drawing === i;
        return (
          <li key={p.path} className="rounded-lg border border-neutral-200 bg-white p-2">
            {kinds.includes("detect_failed") && (
              <p data-testid="photo-badge" className="mb-2 rounded bg-red-100 px-2 py-1 text-sm font-bold text-red-800">
                {a.badgeDetectFailed}
              </p>
            )}
            <div
              ref={isDrawing ? frame : undefined}
              data-testid={isDrawing ? "draw-surface" : undefined}
              className="relative mx-auto w-full max-w-sm overflow-hidden rounded bg-neutral-200"
              style={{ aspectRatio: `${p.width} / ${p.height}` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={a.photoLabel.replace("{n}", String(i + 1))} className="absolute inset-0 h-full w-full select-none object-cover" draggable={false} />
              {isDrawing && (
                <div
                  className="absolute inset-0 cursor-crosshair"
                  style={{ touchAction: "none" }}
                  onPointerDown={down}
                  onPointerMove={moveDrag}
                  onPointerUp={up}
                  onPointerCancel={cancel}
                >
                  {selected && (
                    <div
                      data-testid="draw-box"
                      className="absolute border-2 border-red-500 bg-red-500/20"
                      style={{ left: `${selected.x * 100}%`, top: `${selected.y * 100}%`, width: `${selected.w * 100}%`, height: `${selected.h * 100}%` }}
                    />
                  )}
                </div>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold tabular-nums">{i + 1}.</span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0 || busy} aria-label={`${a.photoMoveUp} ${i + 1}`} className="rounded border px-3 py-1.5 disabled:opacity-40">↑</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1 || busy} aria-label={`${a.photoMoveDown} ${i + 1}`} className="rounded border px-3 py-1.5 disabled:opacity-40">↓</button>
              <button type="button" onClick={() => onChange(photos.filter((_, k) => k !== i))} disabled={busy} aria-label={`${a.photoRemove} ${i + 1}`} className="rounded border border-red-300 px-3 py-1.5 text-red-700">{a.photoRemove}</button>
              {!isDrawing && (
                <button type="button" onClick={() => { setDrawing(i); setDrag(null); setError(null); }} disabled={dirty || busy} aria-label={`${a.photoBlur} ${i + 1}`} className="rounded border px-3 py-1.5 disabled:opacity-40">{a.photoBlur}</button>
              )}
            </div>
            {dirty && !isDrawing && <p className="mt-1 text-xs text-neutral-500">{a.photoBlurSaveFirst}</p>}
            {isDrawing && (
              <div className="mt-2 flex flex-col gap-2 text-sm">
                <p className="text-neutral-600">{busy ? a.photoBlurWorking : a.photoBlurHint}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={apply} disabled={!selected || busy} className="rounded bg-red-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40">{a.photoBlurApply}</button>
                  <button type="button" onClick={stop} disabled={busy} className="rounded border px-3 py-1.5">{a.photoBlurCancel}</button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
