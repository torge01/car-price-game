'use client';

import { useRef, useState } from "react";
import { strings } from "@/lib/strings";

export function PhotoGallery({ photos, className = "h-60 sm:h-80" }: { photos: string[]; className?: string }) {
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const n = photos.length;

  if (n === 0) {
    return <div className={`${className} w-full bg-gradient-to-br from-slate-200 to-slate-400`} />;
  }

  const go = (d: number) => setIndex((i) => Math.min(n - 1, Math.max(0, i + d)));
  const visible = [index, index + 1].filter((i) => i < n);

  return (
    <div
      className={`relative w-full overflow-hidden bg-slate-300 ${className}`}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
      tabIndex={0}
    >
      {/* Photos come in any shape (upright phone shots too): show each one whole, and fill the
          spare space with a soft blurred copy of the same photo instead of cropping it. */}
      <div
        data-backdrop
        aria-hidden="true"
        className="absolute inset-0 scale-110 bg-cover bg-center opacity-70 blur-xl"
        style={{ backgroundImage: `url("${photos[index]}")` }}
      />
      {visible.map((i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={photos[i]}
          alt={`${strings.photoAlt} ${i + 1} / ${n}`}
          className={i === index ? "relative h-full w-full object-contain" : "hidden"}
          draggable={false}
        />
      ))}
      {n > 1 && (
        <>
          <button
            type="button"
            aria-label={strings.prevPhoto}
            onClick={() => go(-1)}
            disabled={index === 0}
            className="absolute left-2 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full bg-black/50 text-lg text-white disabled:opacity-30"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label={strings.nextPhoto}
            onClick={() => go(1)}
            disabled={index === n - 1}
            className="absolute right-2 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full bg-black/50 text-lg text-white disabled:opacity-30"
          >
            ›
          </button>
        </>
      )}
      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">
        {index + 1} / {n}
      </span>
    </div>
  );
}
